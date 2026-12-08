from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth.models import Group, User
from rest_framework.test import APITestCase

from .models import Boutique, Coupon, Order, Product, UserProfile


class LoyaltyCalculationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('loyal_client', email='loyal@example.com', password='password123')
        self.profile = UserProfile.objects.create(user=self.user, phone='0550112233')
        self.other = User.objects.create_user('other_client', email='other@example.com', password='password123')
        UserProfile.objects.create(user=self.other, phone='0550445566')
        self.admin = User.objects.create_user('admin_user', is_staff=True)
        self.product = Product.objects.create(name='Gloss Piove', price=Decimal('1000.00'), stock=50)
        email_templates = patch('pioveapp.views.render_to_string', return_value='Email body')
        email_templates.start()
        self.addCleanup(email_templates.stop)

    def _set_status(self, order, status_val):
        self.client.force_authenticate(self.admin)
        return self.client.patch(f'/api/admin/orders/{order.pk}/', {'status': status_val}, format='json')

    def test_fulfilled_awards_1_point_per_da_and_generates_coupon_at_5000(self):
        order = Order.objects.create(user=self.user, status='confirmed', total=Decimal('6200.00'))
        res = self._set_status(order, 'fulfilled')
        self.assertEqual(res.status_code, 200)

        self.profile.refresh_from_db()
        order.refresh_from_db()
        self.assertTrue(order.loyalty_awarded)
        self.assertEqual(self.profile.loyalty_points, 1200)

        coupons = Coupon.objects.filter(user=self.user)
        self.assertEqual(coupons.count(), 1)
        coupon = coupons.first()
        self.assertTrue(coupon.code.startswith(f'FIDELITE-{self.user.pk}-'))
        self.assertEqual(coupon.discount_type, 'percentage')
        self.assertEqual(coupon.discount_value, Decimal('10'))
        self.assertEqual(coupon.usage_limit, 1)
        self.assertTrue(coupon.is_active)

    def test_multiple_thresholds_award_multiple_coupons(self):
        order = Order.objects.create(user=self.user, status='confirmed', total=Decimal('10500.00'))
        res = self._set_status(order, 'fulfilled')
        self.assertEqual(res.status_code, 200)

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 500)
        self.assertEqual(Coupon.objects.filter(user=self.user).count(), 2)

    def test_status_toggle_does_not_double_award_points(self):
        order = Order.objects.create(user=self.user, status='confirmed', total=Decimal('2500.00'))
        self.assertEqual(self._set_status(order, 'fulfilled').status_code, 200)
        self.assertEqual(self._set_status(order, 'confirmed').status_code, 200)
        self.assertEqual(self._set_status(order, 'fulfilled').status_code, 200)

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 2500)

    def test_profile_shows_earned_points_but_cannot_change_them(self):
        order = Order.objects.create(user=self.user, status='confirmed', total=Decimal('2500.00'))
        self.assertEqual(self._set_status(order, 'fulfilled').status_code, 200)
        self.user.refresh_from_db()
        self.client.force_authenticate(self.user)
        response = self.client.get('/api/auth/profile/')
        self.assertEqual(response.data['profile']['loyalty_points'], 2500)

        response = self.client.patch('/api/auth/profile/', {
            'profile': {'loyalty_points': 4999, 'phone': '0550998877'},
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 2500)
        self.assertEqual(self.profile.phone, '0550998877')

    def test_exact_threshold_across_orders_is_visible_in_profile(self):
        first = Order.objects.create(user=self.user, status='confirmed', total=Decimal('4999.00'))
        second = Order.objects.create(user=self.user, status='confirmed', total=Decimal('1.00'))
        self.assertEqual(self._set_status(first, 'fulfilled').status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 4999)
        self.assertFalse(Coupon.objects.filter(user=self.user).exists())

        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/admin/orders/bulk_update_status/', {
            'ids': [second.pk], 'status': 'fulfilled',
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.client.force_authenticate(self.user)
        response = self.client.get('/api/auth/profile/')
        self.assertEqual(response.data['profile']['loyalty_points'], 0)
        self.assertEqual(len(response.data['coupons']), 1)
        self.assertEqual(Decimal(response.data['coupons'][0]['discount_value']), Decimal('10'))

    def test_boutique_confirm_awards_loyalty_points(self):
        boutique_group, _ = Group.objects.get_or_create(name='boutique')
        boutique_user = User.objects.create_user('boutique_staff', password='password123')
        boutique_user.groups.add(boutique_group)
        boutique = Boutique.objects.create(name='Piove Alger', user=boutique_user)

        order = Order.objects.create(
            user=self.user, status='boutique', boutique=boutique, boutique_status='ready', total=Decimal('3100.00')
        )
        self.client.force_authenticate(boutique_user)
        res = self.client.post(f'/api/boutique/orders/{order.pk}/confirm/')
        self.assertEqual(res.status_code, 200)

        self.profile.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(order.status, 'fulfilled')
        self.assertTrue(order.loyalty_awarded)
        self.assertEqual(self.profile.loyalty_points, 3100)

    def test_b2b_and_guest_orders_do_not_receive_loyalty_points(self):
        guest_order = Order.objects.create(user=None, guest_name='Invité', status='confirmed', total=Decimal('4000.00'))
        self._set_status(guest_order, 'fulfilled')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 0)

        self.profile.is_b2b = True
        self.profile.save(update_fields=['is_b2b'])
        b2b_order = Order.objects.create(user=self.user, status='confirmed', total=Decimal('25000.00'))
        self._set_status(b2b_order, 'fulfilled')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 0)

    def test_personal_loyalty_coupon_ownership_and_deactivation_after_use(self):
        coupon = Coupon.objects.create(
            code='FIDELITE-TEST-1',
            user=self.user,
            discount_type='percentage',
            discount_value=Decimal('10'),
            usage_limit=1,
            is_active=True,
        )

        # Another user cannot apply or redeem it
        self.client.force_authenticate(self.other)
        apply_other = self.client.post('/api/apply-coupon/', {'code': coupon.code, 'cart_total': 2000}, format='json')
        self.assertEqual(apply_other.status_code, 403)

        # Owner can apply and redeem it once
        self.client.force_authenticate(self.user)
        apply_owner = self.client.post('/api/apply-coupon/', {'code': coupon.code, 'cart_total': 2000}, format='json')
        self.assertEqual(apply_owner.status_code, 200)
        self.assertEqual(Decimal(str(apply_owner.data['discount_amount'])), Decimal('200.00'))

        order_res = self.client.post('/api/orders/', {
            'guest_name': 'Loyal Client',
            'guest_phone': '0550112233',
            'wilaya': 'Alger',
            'city': 'Hydra',
            'payment_method': 'cash',
            'coupon_id': coupon.pk,
            'items': [{'product_id': self.product.pk, 'quantity': 2}],
        }, format='json')
        self.assertEqual(order_res.status_code, 201, order_res.data)

        coupon.refresh_from_db()
        self.assertEqual(coupon.times_used, 1)
        self.assertFalse(coupon.is_active)
