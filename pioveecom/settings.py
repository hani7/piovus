"""
Django settings for pioveecom project — Piové Cosmetics E-Commerce
"""

from pathlib import Path
from datetime import timedelta

BASE_DIR = Path(__file__).resolve().parent.parent

import os
try:
    from dotenv import dotenv_values
    # Charge le .env variable par variable — ignore les valeurs non-ASCII (ex: caractères accentués)
    _env_path = BASE_DIR / '.env'
    if _env_path.exists():
        for _k, _v in dotenv_values(_env_path).items():
            if _v is None:
                continue
            try:
                os.environ.setdefault(_k, _v)
            except (UnicodeEncodeError, ValueError):
                # Valeur contient des caractères non-ASCII (ex: é, à...) — ignorée
                pass
except ImportError:
    pass

SECRET_KEY = os.environ.get('SECRET_KEY') or os.environ.get('DJANGO_SECRET_KEY') or 'django-insecure-fallback-key-123456'
DEBUG = os.environ.get('DJANGO_DEBUG', 'False') == 'True'
ALLOWED_HOSTS = [
    'api.piovecosmetics.dz',
    'piovecosmetics.dz',
    'www.piovecosmetics.dz',
    'app.piovecosmetics.dz',
    'api.piovecosmetics.com',
    'piovecosmetics.com',
    'www.piovecosmetics.com',
    'app.piovecosmetics.com',
    'localhost',
    '127.0.0.1',
] + [h for h in os.environ.get('DJANGO_ALLOWED_HOSTS', '').split(',') if h]


# Frontend URL (used in SATIM callback redirect)
FRONTEND_URL = os.environ.get('FRONTEND_URL', 'https://piovecosmetics.dz')
API_URL = os.environ.get('API_URL', 'https://api.piovecosmetics.dz')

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Third-party
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'django_filters',
    # 'axes',  # désactivé — non installé sur cPanel
    # Local
    'pioveapp',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.middleware.gzip.GZipMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    # 'axes.middleware.AxesMiddleware',  # désactivé — non installé sur cPanel
]

X_FRAME_OPTIONS = 'DENY'

# Security settings for production
if not DEBUG:
    SECURE_SSL_REDIRECT = False  # cPanel handles SSL at proxy level
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    USE_X_FORWARDED_HOST = True
    USE_X_FORWARDED_PORT = True
    
    # Secure Cookies
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SESSION_COOKIE_HTTPONLY = True
    CSRF_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    
    # HSTS & XSS
    SECURE_BROWSER_XSS_FILTER = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_HSTS_SECONDS = 31536000  # 1 Year
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# ─── AXES (Anti-Brute Force) ─────────────────────────────────────────────────
AUTHENTICATION_BACKENDS = [
    # 'axes.backends.AxesStandaloneBackend',  # désactivé — non installé sur cPanel
    'django.contrib.auth.backends.ModelBackend',
]
# AXES_FAILURE_LIMIT = 5
# AXES_COOLOFF_TIME = 1
# AXES_RESET_ON_SUCCESS = True

ROOT_URLCONF = 'pioveecom.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'pioveecom.wsgi.application'

# ─── DATABASE ────────────────────────────────────────────────────────────────
# Production: set DATABASE_URL env var to mysql://user:pass@localhost/dbname
# Local dev: uses SQLite automatically
try:
    import dj_database_url
    DATABASES = {
        'default': dj_database_url.config(
            default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
            conn_max_age=600,
        )
    }
except ImportError:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]


LANGUAGE_CODE = 'fr-dz'
TIME_ZONE = 'Africa/Algiers'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'



# ─── CORS & CSRF ────────────────────────────────────────────────────────────
# We restrict to allowed domains for max security. 
# (If API requests are blocked in prod, uncomment CORS_ALLOW_ALL_ORIGINS = True)
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://piovecosmetics.dz',
    'https://www.piovecosmetics.dz',
    'https://app.piovecosmetics.dz',
    'https://piovecosmetics.com',
    'https://www.piovecosmetics.com',
    'https://app.piovecosmetics.com',
]
CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://piovecosmetics.dz',
    'https://www.piovecosmetics.dz',
    'https://app.piovecosmetics.dz',
    'https://api.piovecosmetics.dz',
    'https://piovecosmetics.com',
    'https://www.piovecosmetics.com',
    'https://app.piovecosmetics.com',
    'https://api.piovecosmetics.com',
]

# ─── REST FRAMEWORK ──────────────────────────────────────────────────────────
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'pioveapp.authentication.ApprovedAccountJWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.AllowAny',
    ),
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    'DEFAULT_PAGINATION_CLASS': 'pioveecom.pagination.FlexiblePagination',
    'PAGE_SIZE': 20,
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '200/minute',
        'user': '1000/minute',
        'auth': '10/minute',
        'track': '20/minute',
    }
}

# ─── JWT ─────────────────────────────────────────────────────────────────────
SIMPLE_JWT = {
    'TOKEN_REFRESH_SERIALIZER': 'pioveapp.authentication.ApprovedAccountTokenRefreshSerializer',
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=2),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=30),
    'ROTATE_REFRESH_TOKENS': True,
}

# ─── EMAIL CONFIGURATION ─────────────────────────────────────────────────────
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'Piove Cosmetics <contact@piovecosmetics.dz>')
SERVER_EMAIL       = DEFAULT_FROM_EMAIL

_email_host = os.environ.get('EMAIL_HOST', '')
if _email_host:
    # Production : SMTP reel
    EMAIL_BACKEND       = 'django.core.mail.backends.smtp.EmailBackend'
    EMAIL_HOST          = _email_host
    EMAIL_PORT          = int(os.environ.get('EMAIL_PORT') or 465)
    EMAIL_USE_SSL       = os.environ.get('EMAIL_USE_SSL', 'True').strip().lower() in ('true', '1', 'yes')
    EMAIL_USE_TLS       = os.environ.get('EMAIL_USE_TLS', 'False').strip().lower() in ('true', '1', 'yes')
    EMAIL_HOST_USER     = os.environ.get('EMAIL_HOST_USER', '')
    EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', '')
else:
    # Dev local : console
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'

# ─── SATIM (CIB/EDAHABIA) PAYMENT API ────────────────────────────────────────
SATIM_USER_NAME  = os.environ.get('SATIM_USER_NAME', '')
SATIM_PASSWORD   = os.environ.get('SATIM_PASSWORD', '')
SATIM_TERMINAL_ID = os.environ.get('SATIM_TERMINAL_ID', '')
SATIM_BASE_URL   = os.environ.get('SATIM_BASE_URL', 'https://cib.satim.dz/payment/rest')
SATIM_SOURCE_IP  = os.environ.get('SATIM_SOURCE_IP', '')

# ─── YASSIR CASH PAYMENT API ──────────────────────────────────────────────────
# Obtenir les credentials lors de l'onboarding Yassir (contact: payment@yassir.io)
# Déclarer la Return URL auprès de Yassir : https://api.piovecosmetics.dz/api/yassir/callback/
YASSIR_CLIENT_ID      = os.environ.get('YASSIR_CLIENT_ID', '')
YASSIR_CLIENT_SECRET  = os.environ.get('YASSIR_CLIENT_SECRET', '')
YASSIR_SERVICE_CODE   = os.environ.get('YASSIR_SERVICE_CODE', 'PIOVE')
YASSIR_PUBLISHABLE_KEY = os.environ.get('YASSIR_PUBLISHABLE_KEY', '')
# 'staging' ou 'production'
YASSIR_ENV            = os.environ.get('YASSIR_ENV', 'staging')

# ─── DJEZZY CAMPUS PARTNER API ───────────────────────────────────────────────
# 'uat' (https://apim.djezzy.dz/uat/) ou 'production' (https://apim.djezzy.dz/)
DJEZZY_ENV              = os.environ.get('DJEZZY_ENV', 'production')
DJEZZY_BASE_URL         = os.environ.get(
    'DJEZZY_BASE_URL',
    'https://apim.djezzy.dz/uat/' if DJEZZY_ENV == 'uat' else 'https://apim.djezzy.dz/'
)
DJEZZY_CLIENT_ID        = os.environ.get('DJEZZY_CLIENT_ID', '')
DJEZZY_CLIENT_SECRET    = os.environ.get('DJEZZY_CLIENT_SECRET', '')
DJEZZY_USERNAME         = os.environ.get('DJEZZY_USERNAME', '')
DJEZZY_PASSWORD         = os.environ.get('DJEZZY_PASSWORD', '')
DJEZZY_SCOPE            = os.environ.get('DJEZZY_SCOPE', '')
DJEZZY_PROGRAM_NAME     = os.environ.get('DJEZZY_PROGRAM_NAME', 'Piove')
DJEZZY_DISCOUNT_PERCENT = os.environ.get('DJEZZY_DISCOUNT_PERCENT', '10')
DJEZZY_PROXY_URL        = os.environ.get('DJEZZY_PROXY_URL', '')
DJEZZY_SOURCE_IP        = os.environ.get('DJEZZY_SOURCE_IP', '')
DJEZZY_VERIFY_SSL       = os.environ.get('DJEZZY_VERIFY_SSL', 'True').strip().lower() in ('true', '1', 'yes')
DJEZZY_MOCK_MODE        = os.environ.get('DJEZZY_MOCK_MODE', 'False').strip().lower() in ('true', '1', 'yes')
DJEZZY_MOCK_ELIGIBLE_NUMBERS = os.environ.get('DJEZZY_MOCK_ELIGIBLE_NUMBERS', '')



# ─── UPLOAD SIZE LIMITS (video support) ──────────────────────────────────────
DATA_UPLOAD_MAX_MEMORY_SIZE = 209715200   # 200MB
FILE_UPLOAD_MAX_MEMORY_SIZE = 209715200   # 200MB
DATA_UPLOAD_MAX_NUMBER_FIELDS = 10240
