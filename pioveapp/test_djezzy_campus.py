import json
from decimal import Decimal
from unittest.mock import Mock, patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from .djezzy_service import (
    DjezzyConfigError,
    check_profile,
    normalize_msisdn,
    subscribe_msisdn,
)
from .models import (
    Coupon,
    Customer,
    DeliveryCompany,
    DeliveryRate,
    Order,
    Product,
    SiteSettings,
    UserProfile,
)


def _mock_response(status_code=200, json_data=None, text=''):
    resp = Mock()
    resp.status_code = status_code
    resp.text = text or (json.dumps(json_data) if json_data is not None else '')
    resp.json.return_value = json_data if json_data is not None else {}
    if status_code >= 400:
        import requests
        err = requests.exceptions.HTTPError(response=resp)
        resp.raise_for_status.side_effect = err
    else:
        resp.raise_for_status.return_value = None
    return resp


@override_settings(
    DJEZZY_ENV='uat',
    DJEZZY_BASE_URL='https://apim.djezzy.dz/uat/',
    DJEZZY_CLIENT_ID='cid',
    DJEZZY_CLIENT_SECRET='csec',
    DJEZZY_USERNAME='duser',
    DJEZZY_PASSWORD='dpass',
    DJEZZY_PROGRAM_NAME='Piove',
    DJEZZY_DISCOUNT_PERCENT='10',
    DJEZZY_MOCK_MODE=False,
)
class DjezzyServiceTests(APITestCase):
    def setUp(self):
        cache.clear()
        site = SiteSettings.load()
        site.djezzy_mock_mode = False
        site.djezzy_mock_eligible_numbers = ''
        site.djezzy_env = 'uat'
        site.djezzy_base_url = 'https://apim.djezzy.dz/uat/'
        site.djezzy_client_id = 'cid'
        site.djezzy_client_secret = 'csec'
        site.djezzy_username = 'duser'
        site.djezzy_password = 'dpass'
        site.djezzy_program_name = 'Piove'
        site.save()

    def test_normalize_msisdn_variants(self):
        self.assertEqual(normalize_msisdn('0770123456'), '213770123456')
        self.assertEqual(normalize_msisdn('+213 770 12 34 56'), '213770123456')
        self.assertEqual(normalize_msisdn('213770123456'), '213770123456')
        self.assertEqual(normalize_msisdn('00213770123456'), '213770123456')
        self.assertEqual(normalize_msisdn('770123456'), '213770123456')

    @override_settings(DJEZZY_CLIENT_ID='', DJEZZY_CLIENT_SECRET='', DJEZZY_USERNAME='', DJEZZY_PASSWORD='')
    def test_missing_credentials_raises_config_error(self):
        site = SiteSettings.load()
        site.djezzy_client_id = ''
        site.djezzy_client_secret = ''
        site.djezzy_username = ''
        site.djezzy_password = ''
        site.save()
        with self.assertRaises(DjezzyConfigError):
            check_profile('0770123456')

    @patch('pioveapp.djezzy_service.requests.get')
    @patch('pioveapp.djezzy_service.requests.post')
    def test_check_profile_handles_trailing_space_and_string_boolean(self, mock_post, mock_get):
        mock_post.return_value = _mock_response(200, {
            'access_token': 'tok-1',
            'refresh_token': 'ref-1',
            'expires_in': 3600,
        })
        mock_get.return_value = _mock_response(200, {'is-illegible ': 'true'})

        res = check_profile('0770123456')
        self.assertTrue(res['eligible'])
        self.assertEqual(res['msisdn'], '213770123456')
        mock_get.assert_called_once()
        self.assertIn('/student-campuce/check-profile/213770123456', mock_get.call_args[0][0])

    def test_parse_eligibility_variants(self):
        from .djezzy_service import _parse_eligibility
        self.assertTrue(_parse_eligibility({'is-illegible ': 'true'}))
        self.assertTrue(_parse_eligibility({'is-eligible': True}))
        self.assertTrue(_parse_eligibility({'isEligible': 'true'}))
        self.assertTrue(_parse_eligibility({'data': {'eligible': True}}))
        self.assertFalse(_parse_eligibility({'is-illegible': 'false'}))
        self.assertFalse(_parse_eligibility({'is-eligible': False}))

    @patch('pioveapp.djezzy_service.requests.get')
    @patch('pioveapp.djezzy_service.requests.post')
    def test_check_profile_404_returns_ineligible(self, mock_post, mock_get):
        mock_post.return_value = _mock_response(200, {'access_token': 'tok-1', 'expires_in': 3600})
        mock_get.return_value = _mock_response(404, {'message': 'Not Found', 'is-illegible ': 'false'})

        res = check_profile('0770123456')
        self.assertFalse(res['eligible'])

    @patch('pioveapp.djezzy_service.requests.post')
    def test_subscribe_msisdn_sends_program_name(self, mock_post):
        mock_post.side_effect = [
            _mock_response(200, {'access_token': 'tok-1', 'expires_in': 3600}),
            _mock_response(200, {'message': 'Subscription successfully done'}),
        ]
        res = subscribe_msisdn('0770123456', first_name='Sara', last_name='Ali', email='sara@example.com')
        self.assertTrue(res['subscribed'])
        sub_call = mock_post.call_args_list[1]
        self.assertIn('/student-campuce/subscription/213770123456', sub_call[0][0])
        self.assertEqual(sub_call[1]['json']['program-name'], 'Piove')
        self.assertEqual(sub_call[1]['json']['first-name'], 'Sara')

    @patch('pioveapp.djezzy_service.requests.get')
    @patch('pioveapp.djezzy_service.requests.post')
    def test_proxy_used_for_oauth_and_subscription_except_check_profile(self, mock_post, mock_get):
        site = SiteSettings.load()
        site.djezzy_proxy_url = 'http://157.90.66.76:3128'
        site.save()

        mock_post.side_effect = [
            _mock_response(200, {'access_token': 'tok-1', 'expires_in': 3600}),
            _mock_response(200, {'message': 'Subscription successfully done'}),
        ]
        mock_get.return_value = _mock_response(200, {'is-illegible ': 'true'})

        expected_proxies = {
            'http': 'http://157.90.66.76:3128',
            'https': 'http://157.90.66.76:3128',
        }

        res = check_profile('0770123456')
        self.assertTrue(res['eligible'])
        # OAuth2 token call uses proxy
        self.assertEqual(mock_post.call_args_list[0][1].get('proxies'), expected_proxies)
        # check-profile call does NOT use proxy
        self.assertNotIn('proxies', mock_get.call_args[1])

        sub = subscribe_msisdn('0770123456')
        self.assertTrue(sub['subscribed'])
        # Subscription call uses proxy
        self.assertEqual(mock_post.call_args_list[1][1].get('proxies'), expected_proxies)

    @patch('pioveapp.djezzy_service.requests.get')
    @patch('pioveapp.djezzy_service.requests.post')
    def test_proxy_disabled_when_empty(self, mock_post, mock_get):
        site = SiteSettings.load()
        site.djezzy_proxy_url = ''
        site.save()

        mock_post.return_value = _mock_response(200, {'access_token': 'tok-1', 'expires_in': 3600})
        mock_get.return_value = _mock_response(200, {'is-illegible ': 'true'})

        check_profile('0770123456')
        self.assertNotIn('proxies', mock_post.call_args[1])
        self.assertNotIn('proxies', mock_get.call_args[1])

    def test_uat_root_base_url_normalizes_to_uat_path(self):
        from .djezzy_service import _cfg
        site = SiteSettings.load()
        site.djezzy_env = 'uat'
        site.djezzy_base_url = 'https://apim.djezzy.dz'
        site.save()
        self.assertEqual(_cfg()['base_url'], 'https://apim.djezzy.dz/uat/')

    def test_production_uat_base_url_normalizes_to_root(self):
        from .djezzy_service import _cfg
        site = SiteSettings.load()
        site.djezzy_env = 'production'
        site.djezzy_base_url = 'https://apim.djezzy.dz/uat/'
        site.save()
        self.assertEqual(_cfg()['base_url'], 'https://apim.djezzy.dz/')

    def test_source_ip_mounts_source_address_adapter_when_bindable(self):
        from .djezzy_service import _cfg, _http_session
        from .satim_service import _SourceAddressAdapter
        site = SiteSettings.load()
        site.djezzy_source_ip = '157.90.66.76'
        site.save()
        cfg = _cfg()
        self.assertEqual(cfg['source_ip'], '157.90.66.76')

        with patch('pioveapp.djezzy_service._can_bind_source_ip', return_value=True):
            session = _http_session(cfg)
            adapter = session.get_adapter('https://apim.djezzy.dz/uat/')
            self.assertIsInstance(adapter, _SourceAddressAdapter)
            self.assertEqual(adapter.source_ip, '157.90.66.76')

        with patch('pioveapp.djezzy_service._can_bind_source_ip', return_value=False):
            session = _http_session(cfg)
            adapter = session.get_adapter('https://apim.djezzy.dz/uat/')
            self.assertNotIsInstance(adapter, _SourceAddressAdapter)

    def test_mock_mode_respects_eligible_whitelist(self):
        site = SiteSettings.load()
        site.djezzy_mock_mode = True
        site.djezzy_mock_eligible_numbers = '0784617942,0780226568'
        site.save()
        self.assertTrue(check_profile('0784617942')['eligible'])
        self.assertTrue(check_profile('0780 22 65 68')['eligible'])
        self.assertFalse(check_profile('0770000000')['eligible'])


@override_settings(
    DJEZZY_DISCOUNT_PERCENT='10',
    DJEZZY_MOCK_MODE=True,
    DJEZZY_MOCK_ELIGIBLE_NUMBERS='',
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
)
class DjezzyCampusIntegrationTests(APITestCase):
    def setUp(self):
        cache.clear()
        site = SiteSettings.load()
        site.djezzy_mock_mode = True
        site.djezzy_mock_eligible_numbers = ''
        site.djezzy_discount_percent = Decimal('10')
        site.save()
        self.product = Product.objects.create(name='Serum Eclat', price=Decimal('2000.00'), stock=50)
        self.company = DeliveryCompany.objects.create(name='Yalidine', is_active=True)
        self.rate = DeliveryRate.objects.create(
            company=self.company,
            wilaya_name='Alger',
            price_home=Decimal('500.00'),
            price_desk=Decimal('300.00'),
        )
        email_templates = patch('pioveapp.views.render_to_string', return_value='Email body')
        email_templates.start()
        self.addCleanup(email_templates.stop)

    def test_check_endpoint_and_register_with_eligible_phone(self):
        check_res = self.client.post('/api/djezzy-campus/check/', {'phone': '0770123456'}, format='json')
        self.assertEqual(check_res.status_code, 200)
        self.assertTrue(check_res.data['eligible'])
        self.assertEqual(check_res.data['msisdn'], '213770123456')

        reg_res = self.client.post('/api/auth/register/', {
            'username': 'djezzy_student',
            'email': 'student@example.com',
            'first_name': 'Amira',
            'last_name': 'Benali',
            'phone': '0770123456',
            'password': 'password123',
            'password2': 'password123',
            'is_djezzy_campus': True,
        }, format='json')
        self.assertEqual(reg_res.status_code, 201, reg_res.data)
        profile = reg_res.data['user']['profile']
        self.assertTrue(profile['is_djezzy_campus'])
        self.assertEqual(profile['djezzy_msisdn'], '213770123456')
        self.assertTrue(profile['djezzy_subscribed'])

        # Duplicate Djezzy Campus registration with same number is blocked
        dup_res = self.client.post('/api/auth/register/', {
            'username': 'djezzy_student_2',
            'email': 'student2@example.com',
            'phone': '+213770123456',
            'password': 'password123',
            'password2': 'password123',
            'is_djezzy_campus': True,
        }, format='json')
        self.assertEqual(dup_res.status_code, 400)

        # Login with phone number works
        login_res = self.client.post('/api/auth/login/', {
            'username': '0770123456',
            'password': 'password123',
        }, format='json')
        self.assertEqual(login_res.status_code, 200, login_res.data)
        self.assertIn('access', login_res.data)

    def test_register_rejects_ineligible_phone_when_djezzy_checked(self):
        reg_res = self.client.post('/api/auth/register/', {
            'username': 'non_djezzy',
            'email': 'nondjezzy@example.com',
            'phone': '0550123456',
            'password': 'password123',
            'password2': 'password123',
            'is_djezzy_campus': True,
        }, format='json')
        self.assertEqual(reg_res.status_code, 400)
        self.assertFalse(User.objects.filter(username='non_djezzy').exists())

    def test_existing_user_can_verify_djezzy_campus_and_b2b_cannot(self):
        user = User.objects.create_user('retail_user', email='retail@example.com', password='password123')
        UserProfile.objects.create(user=user, phone='0771112233')
        self.client.force_authenticate(user)

        res = self.client.post('/api/djezzy-campus/verify/', {'phone': '0771112233'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['user']['profile']['is_djezzy_campus'])

        b2b = User.objects.create_user('b2b_user', password='password123')
        UserProfile.objects.create(user=b2b, phone='0772223344', is_b2b=True)
        self.client.force_authenticate(b2b)
        b2b_res = self.client.post('/api/djezzy-campus/verify/', {'phone': '0772223344'}, format='json')
        self.assertEqual(b2b_res.status_code, 400)

    def _create_campus_user(self):
        user = User.objects.create_user('campus_buyer', email='buyer@example.com', password='password123')
        UserProfile.objects.create(
            user=user,
            phone='0770998877',
            is_djezzy_campus=True,
            djezzy_msisdn='213770998877',
            djezzy_subscribed=True,
        )
        return user

    def _order_payload(self, payment_method='cash', **extra):
        payload = {
            'guest_name': 'Amira Benali',
            'guest_phone': '0770998877',
            'wilaya': 'Alger',
            'city': 'Hydra',
            'delivery_company_id': self.company.pk,
            'delivery_type': 'home',
            'payment_method': payment_method,
            'items': [{'product_id': self.product.pk, 'quantity': 1}],
        }
        payload.update(extra)
        return payload

    def test_cash_order_gets_10_percent_on_products_only_not_delivery(self):
        user = self._create_campus_user()
        self.client.force_authenticate(user)

        res = self.client.post('/api/orders/', self._order_payload('cash', discount_amount=9999), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        order = Order.objects.get(pk=res.data['id'])
        # Products: 2000 DA -> 10% = 200 DA. Delivery: 500 DA (no discount). Total = 1800 + 500 = 2300 DA.
        self.assertEqual(order.djezzy_campus_discount, Decimal('200.00'))
        self.assertEqual(order.discount_amount, Decimal('200.00'))
        self.assertEqual(order.delivery_cost, Decimal('500.00'))
        self.assertEqual(order.total, Decimal('2300.00'))

    @patch('pioveapp.satim_service._satim_get')
    @override_settings(SATIM_USER_NAME='u', SATIM_PASSWORD='p', SATIM_TERMINAL_ID='t')
    def test_cib_order_charges_discounted_products_excluding_delivery(self, mock_satim_get):
        mock_satim_get.return_value = _mock_response(200, {
            'orderId': 'satim-123',
            'formUrl': 'https://cib.satim.dz/pay/123',
        })
        user = self._create_campus_user()
        self.client.force_authenticate(user)

        res = self.client.post('/api/orders/', self._order_payload('cib'), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['satim_payment_url'], 'https://cib.satim.dz/pay/123')
        params = mock_satim_get.call_args[0][1]
        # SATIM expects amount in centimes excluding delivery: (2000 - 200) * 100 = 180000
        self.assertEqual(params['amount'], 180000)

    @patch('pioveapp.yassir_service.proceed_wallet', return_value={'statusCode': 12, 'payUrl': 'https://yassir.dz/otp'})
    @patch('pioveapp.yassir_service.create_payment_intent', return_value={'paymentId': 'pay-1', 'clientSecret': 'sec-1'})
    @patch('pioveapp.yassir_service.register_customer', return_value={'id': 'cust-1'})
    def test_yassir_order_charges_discounted_products_excluding_delivery(self, mock_reg, mock_intent, mock_proceed):
        user = self._create_campus_user()
        self.client.force_authenticate(user)

        order_res = self.client.post('/api/orders/', self._order_payload('yassir'), format='json')
        self.assertEqual(order_res.status_code, 201, order_res.data)
        init_res = self.client.post('/api/yassir/initiate/', {'order_id': order_res.data['id']}, format='json')
        self.assertEqual(init_res.status_code, 200, init_res.content)
        mock_intent.assert_called_once()
        self.assertEqual(mock_intent.call_args[1]['amount'], 1800.0)

    def test_coupon_cannot_stack_with_djezzy_campus(self):
        user = self._create_campus_user()
        self.client.force_authenticate(user)
        coupon = Coupon.objects.create(code='PROMO20', discount_type='percentage', discount_value=20, is_active=True)

        apply_res = self.client.post('/api/apply-coupon/', {'code': 'PROMO20', 'cart_total': 2000}, format='json')
        self.assertEqual(apply_res.status_code, 400)

        order_res = self.client.post('/api/orders/', self._order_payload('cash', coupon_id=coupon.pk), format='json')
        self.assertEqual(order_res.status_code, 400)

    def test_recalculate_total_updates_djezzy_discount(self):
        user = self._create_campus_user()
        self.client.force_authenticate(user)
        res = self.client.post('/api/orders/', self._order_payload('cash'), format='json')
        order = Order.objects.get(pk=res.data['id'])
        item = order.items.first()
        item.quantity = 2  # 4000 DA subtotal -> 400 DA discount + 500 DA delivery = 4100 DA
        item.save()
        order.recalculate_total()
        order.refresh_from_db()
        self.assertEqual(order.djezzy_campus_discount, Decimal('400.00'))
        self.assertEqual(order.discount_amount, Decimal('400.00'))
        self.assertEqual(order.total, Decimal('4100.00'))

    @override_settings(
        DJEZZY_ENV='production',
        DJEZZY_BASE_URL='',
        DJEZZY_CLIENT_ID='prod-cid',
        DJEZZY_CLIENT_SECRET='prod-sec',
        DJEZZY_USERNAME='PIOVE_PROD',
        DJEZZY_PASSWORD='prod-pass',
        DJEZZY_MOCK_MODE=False,
    )
    def test_production_env_vars_used_when_db_creds_empty(self):
        from .djezzy_service import _cfg
        site = SiteSettings.load()
        site.djezzy_mock_mode = True  # Even if DB still had stale True from earlier dev migration
        site.djezzy_env = 'uat'
        site.djezzy_base_url = ''
        site.djezzy_client_id = ''
        site.djezzy_client_secret = ''
        site.djezzy_username = ''
        site.djezzy_password = ''
        site.save()

        cfg = _cfg()
        self.assertEqual(cfg['env'], 'production')
        self.assertEqual(cfg['base_url'], 'https://apim.djezzy.dz/')
        self.assertEqual(cfg['client_id'], 'prod-cid')
        self.assertFalse(cfg['mock_mode'])

        admin = User.objects.create_superuser('admin_djezzy', 'admin@test.dz', 'Pass1234!')
        self.client.force_authenticate(admin)
        res = self.client.get('/api/admin/settings/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['djezzy_env'], 'production')
        self.assertEqual(res.data['djezzy_client_id'], 'prod-cid')
        self.assertTrue(res.data['djezzy_has_client_secret'])
        self.assertTrue(res.data['djezzy_has_password'])
        self.assertNotIn('prod-sec', str(res.data))
        self.assertNotIn('prod-pass', str(res.data))
