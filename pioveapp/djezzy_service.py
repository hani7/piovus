"""
Djezzy Campus Partner API Service — Piové Cosmetics
====================================================
Implements the Djezzy Student Campuce Partner API:
  1. Authentication API : POST {base}oauth2/token (password & refresh_token grants)
  2. Check-profile API  : GET  {base}djezzy-partner-api/v1/student-campuce/check-profile/{msisdn}
  3. Subscription API   : POST {base}djezzy-partner-api/v1/student-campuce/subscription/{msisdn}
"""

import base64
import logging
import re
import socket
import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

_CACHE_ACCESS_KEY = 'djezzy_campus_access_token'
_CACHE_REFRESH_KEY = 'djezzy_campus_refresh_token'


class DjezzyError(Exception):
    """Base exception for Djezzy Partner API errors."""
    def __init__(self, message: str, http_status: int | None = None, detail: str = ''):
        super().__init__(message)
        self.http_status = http_status
        self.detail = detail


class DjezzyConfigError(DjezzyError):
    """Raised when Djezzy API credentials are not configured."""
    pass


def _load_site_settings():
    try:
        from .models import SiteSettings
        return SiteSettings.load()
    except Exception:
        return None


def _cfg() -> dict:
    """Read Djezzy API configuration dynamically from SiteSettings with env/settings fallback."""
    site = _load_site_settings()
    has_db_creds = bool(
        site and (site.djezzy_client_id or site.djezzy_client_secret or site.djezzy_username or site.djezzy_password)
    )
    if has_db_creds:
        env = site.djezzy_env or getattr(settings, 'DJEZZY_ENV', 'production') or 'production'
        mock_mode = site.djezzy_mock_mode
        proxy_url = (site.djezzy_proxy_url or '').strip()
    else:
        env = getattr(settings, 'DJEZZY_ENV', None) or (site.djezzy_env if site else None) or 'production'
        mock_mode = getattr(settings, 'DJEZZY_MOCK_MODE', site.djezzy_mock_mode if site is not None else False)
        if hasattr(settings, 'DJEZZY_PROXY_URL'):
            proxy_url = (getattr(settings, 'DJEZZY_PROXY_URL') or '').strip()
        else:
            proxy_url = ((site.djezzy_proxy_url if site else '') or '').strip()
    default_base = 'https://apim.djezzy.dz/uat/' if env == 'uat' else 'https://apim.djezzy.dz/'
    raw_base = (site.djezzy_base_url if site and site.djezzy_base_url else '') or getattr(settings, 'DJEZZY_BASE_URL', '') or default_base
    base_url = raw_base.rstrip('/') + '/'
    if env == 'uat' and base_url.lower() == 'https://apim.djezzy.dz/':
        base_url = 'https://apim.djezzy.dz/uat/'
    elif env == 'production' and base_url.lower() == 'https://apim.djezzy.dz/uat/':
        base_url = 'https://apim.djezzy.dz/'

    client_id = (site.djezzy_client_id if site and site.djezzy_client_id else '') or getattr(settings, 'DJEZZY_CLIENT_ID', '') or ''
    client_secret = (site.djezzy_client_secret if site and site.djezzy_client_secret else '') or getattr(settings, 'DJEZZY_CLIENT_SECRET', '') or ''
    username = (site.djezzy_username if site and site.djezzy_username else '') or getattr(settings, 'DJEZZY_USERNAME', '') or ''
    password = (site.djezzy_password if site and site.djezzy_password else '') or getattr(settings, 'DJEZZY_PASSWORD', '') or ''
    program_name = (site.djezzy_program_name if site and site.djezzy_program_name else '') or getattr(settings, 'DJEZZY_PROGRAM_NAME', 'Piove') or 'Piove'
    verify_ssl = site.djezzy_verify_ssl if has_db_creds and site is not None else bool(getattr(settings, 'DJEZZY_VERIFY_SSL', True))
    mock_eligible_numbers = (
        site.djezzy_mock_eligible_numbers
        if site is not None and site.djezzy_mock_eligible_numbers
        else (getattr(settings, 'DJEZZY_MOCK_ELIGIBLE_NUMBERS', '') or '')
    )

    source_ip = (
        (site.djezzy_source_ip if site and site.djezzy_source_ip else '')
        or getattr(settings, 'DJEZZY_SOURCE_IP', '')
        or ''
    ).strip()
    return {
        'env': env,
        'base_url': base_url,
        'client_id': client_id,
        'client_secret': client_secret,
        'username': username,
        'password': password,
        'scope': getattr(settings, 'DJEZZY_SCOPE', '') or '',
        'program_name': program_name,
        'proxy_url': proxy_url,
        'source_ip': source_ip,
        'verify_ssl': bool(verify_ssl),
        'mock_mode': bool(mock_mode),
        'mock_eligible_numbers': mock_eligible_numbers,
    }


def _get_proxies(cfg: dict):
    """Build a requests proxies dict when a proxy URL is configured."""
    proxy_url = (cfg.get('proxy_url') or '').strip()
    if not proxy_url:
        return None
    return {
        'http': proxy_url,
        'https': proxy_url,
    }


def _can_bind_source_ip(source_ip: str) -> bool:
    """Return True if this host can bind outbound sockets to source_ip."""
    if not source_ip:
        return False
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.bind((source_ip, 0))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def _http_session(cfg: dict) -> requests.Session:
    """Create a requests Session optionally bound to DJEZZY_SOURCE_IP when available on this host."""
    session = requests.Session()
    source_ip = (cfg.get('source_ip') or '').strip()
    if source_ip and _can_bind_source_ip(source_ip):
        from .satim_service import _SourceAddressAdapter
        adapter = _SourceAddressAdapter(source_ip)
        session.mount('https://', adapter)
        session.mount('http://', adapter)
    return session


def _http_client(cfg: dict):
    """Return a source-IP-bound Session when bindable, otherwise the requests module."""
    source_ip = (cfg.get('source_ip') or '').strip()
    if source_ip and _can_bind_source_ip(source_ip):
        return _http_session(cfg)
    return requests


def get_discount_percent():
    from decimal import Decimal
    site = _load_site_settings()
    val = site.djezzy_discount_percent if site and site.djezzy_discount_percent is not None else getattr(settings, 'DJEZZY_DISCOUNT_PERCENT', '10')
    return Decimal(str(val or '10'))


def normalize_msisdn(phone: str) -> str:
    """
    Normalize an Algerian phone number to Djezzy MSISDN format: 213XXXXXXXXX (12 digits).
    Examples:
        '0770123456'     -> '213770123456'
        '+213 770 123456' -> '213770123456'
        '213770123456'   -> '213770123456'
        '00213770123456' -> '213770123456'
        '770123456'      -> '213770123456'
    """
    if not phone:
        raise DjezzyError('Numéro de téléphone requis.')

    digits = re.sub(r'\D', '', str(phone))
    if digits.startswith('00213'):
        digits = digits[2:]
    elif digits.startswith('0') and len(digits) == 10:
        digits = f'213{digits[1:]}'
    elif len(digits) == 9 and digits[0] in ('5', '6', '7'):
        digits = f'213{digits}'

    if not re.fullmatch(r'213[567]\d{8}', digits):
        raise DjezzyError('Numéro de téléphone algérien invalide (ex: 07XXXXXXXX ou 2137XXXXXXXX).')

    return digits


def _basic_auth_header(client_id: str, client_secret: str) -> str:
    raw = f'{client_id}:{client_secret}'.encode('utf-8')
    return 'Basic ' + base64.b64encode(raw).decode('ascii')


def _ensure_configured(cfg: dict) -> None:
    if not (cfg['client_id'] and cfg['client_secret'] and cfg['username'] and cfg['password']):
        raise DjezzyConfigError(
            "Les identifiants de l'API STUDENT CAMPUCE ne sont pas encore configurés."
        )


def _request_token(cfg: dict, payload: dict) -> dict:
    url = f"{cfg['base_url']}oauth2/token"
    headers = {
        'Authorization': _basic_auth_header(cfg['client_id'], cfg['client_secret']),
        'Content-Type': 'application/x-www-form-urlencoded',
    }
    proxies = _get_proxies(cfg)
    req_kwargs = {
        'data': payload,
        'headers': headers,
        'timeout': 15,
        'verify': cfg['verify_ssl'],
    }
    if proxies:
        req_kwargs['proxies'] = proxies
    try:
        resp = _http_client(cfg).post(url, **req_kwargs)
        resp.raise_for_status()
        data = resp.json()
    except requests.exceptions.RequestException as exc:
        resp_obj = getattr(exc, 'response', None)
        body = getattr(resp_obj, 'text', '') or ''
        status_code = getattr(resp_obj, 'status_code', None)
        logger.error('[Djezzy] OAuth2 token error: %s — %s', exc, body)
        detail_text = re.sub(r'<[^>]+>', ' ', body)
        detail_text = re.sub(r'\s+', ' ', detail_text).strip()[:300]
        raise DjezzyError(
            "Impossible de s'authentifier auprès de l'API STUDENT CAMPUCE.",
            http_status=status_code,
            detail=detail_text,
        ) from exc
    except ValueError as exc:
        raise DjezzyError("Réponse OAuth2 invalide de l'API STUDENT CAMPUCE.") from exc

    access_token = data.get('access_token')
    if not access_token:
        raise DjezzyError("Token d'accès absent de la réponse STUDENT CAMPUCE.")

    expires_in = int(data.get('expires_in') or 300)
    ttl = max(30, expires_in - 30)
    cache_suffix = cfg['env']
    cache.set(f'{_CACHE_ACCESS_KEY}_{cache_suffix}', access_token, timeout=ttl)
    if data.get('refresh_token'):
        cache.set(f'{_CACHE_REFRESH_KEY}_{cache_suffix}', data['refresh_token'], timeout=max(ttl, 86400))

    return data


def get_access_token(force_refresh: bool = False) -> str:
    """Return a valid Djezzy OAuth2 Bearer access token (cached with refresh support)."""
    cfg = _cfg()
    _ensure_configured(cfg)
    cache_suffix = cfg['env']
    access_key = f'{_CACHE_ACCESS_KEY}_{cache_suffix}'
    refresh_key = f'{_CACHE_REFRESH_KEY}_{cache_suffix}'

    if not force_refresh:
        cached = cache.get(access_key)
        if cached:
            return cached

        cached_refresh = cache.get(refresh_key)
        if cached_refresh:
            try:
                data = _request_token(cfg, {
                    'grant_type': 'refresh_token',
                    'refresh_token': cached_refresh,
                })
                return data['access_token']
            except DjezzyError:
                cache.delete(refresh_key)

    cache.delete(access_key)
    payload = {
        'grant_type': 'password',
        'username': cfg['username'],
        'password': cfg['password'],
    }
    if cfg['scope']:
        payload['scope'] = cfg['scope']

    data = _request_token(cfg, payload)
    return data['access_token']


def _parse_eligibility(data: dict) -> bool:
    """
    Djezzy's response schema has both `"is-illegible "` (trailing space) and `"is-illegible"`,
    and values can be boolean or string ("true"/"false"). Also accept standard `"is-eligible"`
    / `"eligible"` variants and 1-level nested payloads (`data`/`result`/`response`).
    """
    if not isinstance(data, dict):
        return False

    candidates = [data]
    for wrapper_key in ('data', 'result', 'response', 'payload'):
        nested = data.get(wrapper_key)
        if isinstance(nested, dict):
            candidates.append(nested)

    accepted_keys = {
        'is-illegible', 'is_illegible', 'isillegible',
        'is-eligible', 'is_eligible', 'iseligible',
        'eligible',
    }
    for obj in candidates:
        normalized = {str(k).strip().lower(): v for k, v in obj.items()}
        for key in accepted_keys:
            if key in normalized:
                val = normalized[key]
                if isinstance(val, bool):
                    return val
                if isinstance(val, (int, float)):
                    return val == 1
                if isinstance(val, str):
                    return val.strip().lower() in ('true', '1', 'yes')
    return False


def check_profile(phone: str) -> dict:
    """
    Check if a phone number is eligible for Djezzy Student Campuce.
    Returns: {'msisdn': '213...', 'eligible': bool, 'raw': dict}
    """
    msisdn = normalize_msisdn(phone)
    cfg = _cfg()

    if cfg['mock_mode']:
        raw_list = [x.strip() for x in cfg['mock_eligible_numbers'].split(',') if x.strip()]
        if raw_list:
            whitelisted = set()
            for num in raw_list:
                try:
                    whitelisted.add(normalize_msisdn(num))
                except DjezzyError:
                    pass
            eligible = msisdn in whitelisted
        else:
            eligible = msisdn.startswith('2137')
        logger.info('[Djezzy MOCK] check_profile(%s) -> eligible=%s', msisdn, eligible)
        return {'msisdn': msisdn, 'eligible': eligible, 'raw': {'is-illegible': eligible, 'mock': True}}

    url = f"{cfg['base_url']}djezzy-partner-api/v1/student-campuce/check-profile/{msisdn}"
    token = get_access_token()

    for attempt in range(2):
        headers = {
            'Accept': 'application/json',
            'Authorization': f'Bearer {token}',
        }
        try:
            # check-profile always calls apim.djezzy.dz directly (proxy excluded by design)
            resp = _http_client(cfg).get(url, headers=headers, timeout=15, verify=cfg['verify_ssl'])
        except requests.exceptions.RequestException as exc:
            logger.error('[Djezzy] check_profile network error for %s: %s', msisdn, exc)
            raise DjezzyError('Erreur de communication avec STUDENT CAMPUCE.') from exc

        if resp.status_code == 401 and attempt == 0:
            token = get_access_token(force_refresh=True)
            continue

        if resp.status_code == 404:
            data = _safe_json(resp)
            logger.info('[Djezzy] check_profile 404 for %s: %s', msisdn, data)
            return {'msisdn': msisdn, 'eligible': False, 'http_status': 404, 'raw': data}

        if resp.status_code == 200:
            data = _safe_json(resp)
            logger.info('[Djezzy] check_profile 200 for %s: %s', msisdn, data)
            return {'msisdn': msisdn, 'eligible': _parse_eligibility(data), 'http_status': 200, 'raw': data}

        if resp.status_code == 400:
            data = _safe_json(resp)
            logger.warning('[Djezzy] check_profile 400 for %s: %s', msisdn, data)
            return {'msisdn': msisdn, 'eligible': False, 'http_status': 400, 'raw': data}

        logger.error('[Djezzy] check_profile HTTP %s for %s: %s', resp.status_code, msisdn, resp.text[:300])
        detail_text = re.sub(r'<[^>]+>', ' ', resp.text or '')
        detail_text = re.sub(r'\s+', ' ', detail_text).strip()[:300]
        raise DjezzyError(
            f'Service STUDENT CAMPUCE indisponible (HTTP {resp.status_code}).',
            http_status=resp.status_code,
            detail=detail_text,
        )

    raise DjezzyError("Authentification STUDENT CAMPUCE refusée.")


def subscribe_msisdn(phone: str, first_name: str = '', last_name: str = '', email: str = '') -> dict:
    """
    Subscribe an eligible MSISDN to Piove's Student Campuce partner program.
    Returns: {'msisdn': '213...', 'subscribed': bool, 'message': str, 'raw': dict}
    """
    msisdn = normalize_msisdn(phone)
    cfg = _cfg()

    if cfg['mock_mode']:
        logger.info('[Djezzy MOCK] subscribe_msisdn(%s) program=%s', msisdn, cfg['program_name'])
        return {
            'msisdn': msisdn,
            'subscribed': True,
            'message': 'Subscription successfully done',
            'raw': {'message': 'Subscription successfully done', 'mock': True},
        }

    url = f"{cfg['base_url']}djezzy-partner-api/v1/student-campuce/subscription/{msisdn}"
    token = get_access_token()

    body = {'program-name': cfg['program_name']}
    if first_name:
        body['first-name'] = first_name
    if last_name:
        body['last-name'] = last_name
    if email:
        body['email'] = email

    proxies = _get_proxies(cfg)
    for attempt in range(2):
        headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': f'Bearer {token}',
        }
        req_kwargs = {
            'json': body,
            'headers': headers,
            'timeout': 15,
            'verify': cfg['verify_ssl'],
        }
        if proxies:
            req_kwargs['proxies'] = proxies
        try:
            resp = _http_client(cfg).post(url, **req_kwargs)
        except requests.exceptions.RequestException as exc:
            logger.error('[Djezzy] subscribe_msisdn network error for %s: %s', msisdn, exc)
            raise DjezzyError('Erreur de communication avec STUDENT CAMPUCE.') from exc

        if resp.status_code == 401 and attempt == 0:
            token = get_access_token(force_refresh=True)
            continue

        if resp.status_code == 200:
            data = _safe_json(resp)
            return {
                'msisdn': msisdn,
                'subscribed': True,
                'message': data.get('message', 'Subscription successfully done'),
                'raw': data,
            }

        logger.error('[Djezzy] subscribe_msisdn HTTP %s for %s: %s', resp.status_code, msisdn, resp.text[:300])
        detail_text = re.sub(r'<[^>]+>', ' ', resp.text or '')
        detail_text = re.sub(r'\s+', ' ', detail_text).strip()[:300]
        raise DjezzyError(
            f"Échec de l'inscription au programme STUDENT CAMPUCE (HTTP {resp.status_code}).",
            http_status=resp.status_code,
            detail=detail_text,
        )

    raise DjezzyError("Authentification STUDENT CAMPUCE refusée.")


def _safe_json(resp) -> dict:
    try:
        return resp.json()
    except ValueError:
        return {'text': resp.text}


def test_djezzy_connection(test_phone: str = '') -> dict:
    """Diagnostic helper for Admin Settings: checks outbound IP, mock mode, and live OAuth2 + check-profile."""
    cfg = _cfg()
    source_ip = cfg.get('source_ip', '')
    source_ip_active = bool(source_ip and _can_bind_source_ip(source_ip))
    outbound_ip = 'unknown'
    try:
        session = _http_session(cfg) if source_ip_active else requests
        outbound_ip = session.get('https://api.ipify.org', timeout=5).text.strip()
    except Exception:
        pass

    outbound_ip_64 = ''
    try:
        outbound_ip_64 = requests.get('https://api64.ipify.org', timeout=5).text.strip()
    except Exception:
        pass

    proxies = _get_proxies(cfg)
    proxy_outbound_ip = ''
    if proxies:
        try:
            proxy_outbound_ip = requests.get('https://api.ipify.org', proxies=proxies, timeout=5).text.strip()
        except Exception:
            proxy_outbound_ip = 'unreachable'

    result = {
        'env': cfg['env'],
        'base_url': cfg['base_url'],
        'mock_mode': cfg['mock_mode'],
        'outbound_ip': outbound_ip,
        'outbound_ip_v6_or_default': outbound_ip_64,
        'source_ip': source_ip,
        'source_ip_active': source_ip_active,
        'proxy_url': cfg['proxy_url'],
        'proxy_outbound_ip': proxy_outbound_ip,
        'credentials_configured': bool(cfg['client_id'] and cfg['client_secret'] and cfg['username'] and cfg['password']),
    }

    if cfg['mock_mode']:
        result['success'] = True
        result['message'] = f"Mode test actif (numéros éligibles : {cfg['mock_eligible_numbers'] or 'tous les 07...'})."
        if test_phone:
            result['check_profile'] = check_profile(test_phone)
        return result

    try:
        get_access_token(force_refresh=True)
        result['oauth_ok'] = True
    except DjezzyError as exc:
        result['success'] = False
        result['oauth_ok'] = False
        result['message'] = str(exc)
        if exc.http_status:
            result['error_status'] = exc.http_status
        if exc.detail:
            result['error_detail'] = exc.detail
        return result

    try:
        if test_phone:
            result['check_profile_url'] = f"{cfg['base_url']}djezzy-partner-api/v1/student-campuce/check-profile/{normalize_msisdn(test_phone)}"
            result['check_profile'] = check_profile(test_phone)
        result['success'] = True
        result['message'] = 'Connexion OAuth2 Djezzy réussie.'
    except DjezzyError as exc:
        result['success'] = False
        result['message'] = str(exc)
        if exc.http_status:
            result['error_status'] = exc.http_status
        if exc.detail:
            result['error_detail'] = exc.detail

    return result
