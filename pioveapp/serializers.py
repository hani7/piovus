from rest_framework import serializers
from django.contrib.auth.models import User
from django.conf import settings
from .models import (
    Category, Product, ProductImage, ProductVariant,
    Banner, Order, OrderItem, Review, UserProfile,
    DeliveryCompany, DeliveryRate, Customer, OrderStatusHistory, Coupon, Boutique
)


# ─── Mixin : URL absolue des images via API_URL ───────────────────────────────
class AbsoluteImageMixin:
    """
    Force les URLs d'images à utiliser settings.API_URL au lieu de
    request.build_absolute_uri() qui retourne l'IP interne derrière
    le reverse proxy cPanel.
    """
    def _abs(self, url):
        if not url:
            return None
        if url.startswith('http://') or url.startswith('https://'):
            return url
        api_base = getattr(settings, 'API_URL', 'https://api.piovecosmetics.dz').rstrip('/')
        if api_base:
            return f"{api_base}{url if url.startswith('/') else '/' + url}"
        return url


# ─── Coupons ─────────────────────────────────────────────────────────────────
class CouponSerializer(serializers.ModelSerializer):
    class Meta:
        model = Coupon
        fields = '__all__'



# ─── Category ────────────────────────────────────────────────────────────────
class CategorySerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'image', 'order', 'product_count']

    def get_image(self, obj):
        return self._abs(obj.image.url if obj.image else None)

    def get_product_count(self, obj):
        return obj.multi_products.filter(is_active=True).count()


# ─── Product Images & Variants ───────────────────────────────────────────────
class ProductImageSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    video = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ['id', 'image', 'video', 'alt', 'order']

    def get_image(self, obj):
        return self._abs(obj.image.url if obj.image else None)

    def get_video(self, obj):
        return self._abs(obj.video.url if obj.video else None)


class ProductVariantSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = ['id', 'name', 'color_hex', 'image', 'stock', 'sku', 'price', 'is_available', 'choice_group']

    def get_image(self, obj):
        return self._abs(obj.image.url if obj.image else None)


# ─── Review ──────────────────────────────────────────────────────────────────
class ReviewSerializer(serializers.ModelSerializer):
    username = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ['id', 'username', 'rating', 'comment', 'created_at']
        read_only_fields = ['created_at']

    def get_username(self, obj):
        return obj.user.get_full_name() or obj.user.username if obj.user else 'Anonyme'


class CategoryCompactSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'image', 'order']

    def get_image(self, obj):
        return self._abs(obj.image.url if obj.image else None)

# ─── Product (list - compact) ─────────────────────────────────────────────────
class ProductListSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    categories = CategoryCompactSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    is_promo = serializers.BooleanField(read_only=True)
    effective_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    avg_rating = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'slug', 'sku', 'categories',
            'price', 'promo_price', 'b2b_price', 'b2b_price_box', 'b2b_price_carton', 'b2b_promo_price_box', 'b2b_promo_price_carton', 'effective_price', 'is_promo',
            'qty_per_box', 'qty_per_carton', 'units_per_carton', 'b2b_min_stock', 'stock', 'is_featured', 'is_new', 'is_bestseller', 'is_promotion', 'is_b2b_featured', 'is_b2b_new', 'is_b2b_bestseller', 'is_b2b_promotion', 'is_b2b_active', 'thumbnail',
            'weight_box', 'weight_carton', 'contenance', 'contenance_unit', 'short_description',
            'avg_rating', 'created_at', 'variants',
        ]

    def get_avg_rating(self, obj):
        reviews = obj.reviews.all()
        if not reviews:
            return None
        return round(sum(r.rating for r in reviews) / len(reviews), 1)

    def get_thumbnail(self, obj):
        return self._abs(obj.thumbnail.url if obj.thumbnail else None)


# ─── Product (detail - full) ──────────────────────────────────────────────────
class ProductDetailSerializer(ProductListSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    reviews = ReviewSerializer(many=True, read_only=True)
    review_count = serializers.SerializerMethodField()
    related_products = ProductListSerializer(many=True, read_only=True)

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + [
            'description', 'images', 'variants', 'reviews', 'review_count', 'updated_at', 'related_products'
        ]

    def get_review_count(self, obj):
        return obj.reviews.count()


# ─── Banner ──────────────────────────────────────────────────────────────────
class AbsoluteImageMixin:
    """
    Mixin qui force l'URL absolue des ImageField via settings.API_URL
    au lieu de request.build_absolute_uri() qui retourne l'IP interne
    sur les serveurs derrière un reverse proxy (ex: cPanel).
    """
    def _abs(self, url):
        from django.conf import settings
        if not url:
            return None
        if url.startswith('http://') or url.startswith('https://'):
            return url
        api_base = getattr(settings, 'API_URL', '').rstrip('/')
        if api_base:
            return f"{api_base}{url if url.startswith('/') else '/' + url}"
        return url


class BannerSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    def get_image(self, obj):
        return self._abs(obj.image.url if obj.image else None)

    class Meta:
        model = Banner
        fields = ['id', 'title', 'subtitle', 'image', 'cta_label', 'cta_url', 'promo_code', 'placement', 'category', 'is_active', 'order', 'updated_at']


# ─── Auth / User ─────────────────────────────────────────────────────────────
class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = [
            'phone', 'address', 'wilaya', 'is_b2b', 'company_name', 'nrc', 'nif', 'nrc_file',
            'is_b2b_pending', 'loyalty_points',
            'is_djezzy_campus', 'djezzy_msisdn', 'djezzy_subscribed', 'djezzy_verified_at',
        ]
        read_only_fields = [
            'is_b2b', 'is_b2b_pending', 'loyalty_points',
            'is_djezzy_campus', 'djezzy_msisdn', 'djezzy_subscribed', 'djezzy_verified_at',
        ]


class UserSerializer(serializers.ModelSerializer):
    profile = UserProfileSerializer()
    coupons = CouponSerializer(many=True, read_only=True)
    groups = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'is_staff', 'is_superuser', 'profile', 'coupons', 'groups']
        read_only_fields = ['is_staff', 'is_superuser', 'coupons', 'groups']

    def get_groups(self, obj):
        return list(obj.groups.values_list('name', flat=True))

    def update(self, instance, validated_data):
        profile_data = validated_data.pop('profile', None)
        
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if profile_data is not None:
            profile = getattr(instance, 'profile', None)
            if profile:
                for attr, value in profile_data.items():
                    setattr(profile, attr, value)
                profile.save()
                
        return instance


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    password2 = serializers.CharField(write_only=True)
    phone = serializers.CharField(write_only=True, required=False, allow_blank=True)
    is_djezzy_campus = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = User
        fields = ['username', 'email', 'first_name', 'last_name', 'password', 'password2', 'phone', 'is_djezzy_campus']

    def validate(self, data):
        if data['password'] != data['password2']:
            raise serializers.ValidationError({'password': 'Les mots de passe ne correspondent pas.'})

        if data.get('is_djezzy_campus'):
            from .djezzy_service import normalize_msisdn, check_profile, DjezzyError
            phone = (data.get('phone') or '').strip()
            if not phone:
                raise serializers.ValidationError({'phone': 'Le numéro de téléphone STUDENT CAMPUCE est obligatoire.'})
            try:
                msisdn = normalize_msisdn(phone)
            except DjezzyError as exc:
                raise serializers.ValidationError({'phone': str(exc)})

            if UserProfile.objects.filter(djezzy_msisdn=msisdn, is_djezzy_campus=True).exists():
                raise serializers.ValidationError({
                    'phone': 'Un compte STUDENT CAMPUCE est déjà associé à ce numéro de téléphone.'
                })

            try:
                res = check_profile(msisdn)
            except DjezzyError as exc:
                raise serializers.ValidationError({'djezzy_campus': str(exc)})

            if not res.get('eligible'):
                raise serializers.ValidationError({
                    'phone': "Ce numéro de téléphone n'est pas inscrit au programme STUDENT CAMPUCE."
                })
            data['_djezzy_msisdn'] = msisdn

        return data

    def create(self, validated_data):
        from django.utils import timezone
        import logging
        from .djezzy_service import subscribe_msisdn, DjezzyError

        phone = validated_data.pop('phone', '')
        is_djezzy_campus = validated_data.pop('is_djezzy_campus', False)
        djezzy_msisdn = validated_data.pop('_djezzy_msisdn', '')
        validated_data.pop('password2')

        user = User.objects.create_user(**validated_data)

        djezzy_subscribed = False
        verified_at = None
        if is_djezzy_campus and djezzy_msisdn:
            verified_at = timezone.now()
            try:
                sub_res = subscribe_msisdn(
                    djezzy_msisdn,
                    first_name=user.first_name,
                    last_name=user.last_name,
                    email=user.email,
                )
                djezzy_subscribed = bool(sub_res.get('subscribed'))
            except DjezzyError as exc:
                logging.getLogger('pioveapp').warning(
                    'Djezzy subscription non-fatal error for %s: %s', djezzy_msisdn, exc
                )

        UserProfile.objects.create(
            user=user,
            phone=phone,
            is_djezzy_campus=is_djezzy_campus,
            djezzy_msisdn=djezzy_msisdn,
            djezzy_subscribed=djezzy_subscribed,
            djezzy_verified_at=verified_at,
        )

        if phone:
            customer, _ = Customer.objects.get_or_create(
                phone=phone,
                defaults={
                    'name': f"{user.first_name} {user.last_name}".strip() or user.username,
                    'email': user.email,
                    'is_djezzy_campus': is_djezzy_campus,
                },
            )
            if is_djezzy_campus and not customer.is_djezzy_campus:
                customer.is_djezzy_campus = True
                customer.save(update_fields=['is_djezzy_campus'])

        return user


class B2BRegisterSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=True, allow_blank=False)
    password = serializers.CharField(write_only=True, min_length=6)
    password2 = serializers.CharField(write_only=True)
    phone = serializers.CharField(write_only=True, required=True)
    company_name = serializers.CharField(write_only=True, required=True)
    nrc = serializers.CharField(write_only=True, required=True)
    nif = serializers.CharField(write_only=True, required=False, allow_blank=True)
    nrc_file = serializers.FileField(write_only=True, required=True)

    class Meta:
        model = User
        fields = ['username', 'email', 'first_name', 'last_name', 'password', 'password2', 'phone', 'company_name', 'nrc', 'nif', 'nrc_file']

    def validate(self, data):
        if data['password'] != data['password2']:
            raise serializers.ValidationError({'password': 'Les mots de passe ne correspondent pas.'})
        return data

    def create(self, validated_data):
        phone = validated_data.pop('phone')
        company_name = validated_data.pop('company_name')
        nrc = validated_data.pop('nrc')
        nif = validated_data.pop('nif', '')
        nrc_file = validated_data.pop('nrc_file', None)
        validated_data.pop('password2')
        
        user = User.objects.create_user(**validated_data)
        UserProfile.objects.create(
            user=user, 
            phone=phone,
            company_name=company_name,
            nrc=nrc,
            nif=nif,
            nrc_file=nrc_file,
            is_b2b=False,
            is_b2b_pending=True
        )
        return user


# ─── Order ───────────────────────────────────────────────────────────────────
class OrderItemSerializer(serializers.ModelSerializer):
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    product_image = serializers.SerializerMethodField()
    variant_color = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            'id', 'product', 'variant', 'product_name', 'variant_name', 'variant_color',
            'packaging', 'quantity', 'price_at_purchase', 'subtotal', 'product_image'
        ]
        
    def get_product_image(self, obj):
        from django.conf import settings
        url = None
        try:
            if obj.variant and obj.variant.image:
                url = obj.variant.image.url
            elif obj.product:
                first_image = obj.product.images.first()
                if first_image and first_image.image:
                    url = first_image.image.url
        except Exception:
            return None

        if not url:
            return None

        # Always prefer API_URL to avoid reverse-proxy hostname issues
        api_base = getattr(settings, 'API_URL', '').rstrip('/')
        if api_base:
            # url could be relative (/media/...) or already absolute
            if url.startswith('http://') or url.startswith('https://'):
                return url
            # Make sure it starts with /
            if not url.startswith('/'):
                url = '/' + url
            return f"{api_base}{url}"

        # Fallback: use request context if available
        request = self.context.get('request')
        if request:
            return request.build_absolute_uri(url)

        return url

    def get_variant_color(self, obj):
        if obj.variant and obj.variant.color_hex:
            return obj.variant.color_hex
        return None


class OrderItemCreateSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, default=1)
    packaging = serializers.ChoiceField(choices=['boite', 'carton'], default='boite')


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    class Meta:
        model = OrderStatusHistory
        fields = ['id', 'status', 'status_display', 'notes', 'created_at']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    history = OrderStatusHistorySerializer(many=True, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    order_number = serializers.CharField(read_only=True)
    shipping_address = serializers.CharField(allow_blank=True, required=False)

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'user', 'guest_name', 'guest_phone', 'guest_email',
            'shipping_address', 'wilaya', 'city',
            'delivery_company_name', 'delivery_type', 'delivery_cost',
            'status', 'status_display', 'payment_method', 'total',
            'discount_amount', 'djezzy_campus_discount', 'notes',
            'items', 'history', 'created_at',
        ]
        read_only_fields = ['user', 'status', 'total', 'discount_amount', 'djezzy_campus_discount', 'created_at', 'delivery_cost', 'delivery_company_name', 'history']


class OrderCreateSerializer(serializers.Serializer):
    # Guest or user checkout
    guest_name = serializers.CharField(required=False, allow_blank=True)
    guest_phone = serializers.CharField(required=False, allow_blank=True)
    guest_email = serializers.EmailField(required=False, allow_blank=True)
    shipping_address = serializers.CharField(required=False, allow_blank=True)
    wilaya = serializers.CharField(required=False, allow_blank=True)
    city = serializers.CharField(required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(choices=['cash', 'cib', 'yassir'], default='cash')
    delivery_company_id = serializers.IntegerField(required=False, allow_null=True)
    delivery_type = serializers.ChoiceField(choices=['home', 'desk'], default='home')
    
    coupon_id = serializers.IntegerField(required=False, allow_null=True)
    discount_amount = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, default=0)
    source = serializers.CharField(required=False, allow_blank=True)
    
    items = OrderItemCreateSerializer(many=True)


class SafeAbsoluteImageField(serializers.ImageField):
    """
    ImageField sécurisé qui utilise settings.API_URL au lieu de
    request.build_absolute_uri() pour éviter les erreurs de reverse proxy / DisallowedHost.
    """
    def to_representation(self, value):
        if not value:
            return None
        try:
            url = value.url
        except AttributeError:
            return None
        if url.startswith('http://') or url.startswith('https://'):
            return url
        api_base = getattr(settings, 'API_URL', 'https://api.piovecosmetics.dz').rstrip('/')
        if api_base:
            return f"{api_base}{url if url.startswith('/') else '/' + url}"
        return url


# ─── Admin Serializers ────────────────────────────────────────────────────────

class AdminCategorySerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()
    image = SafeAbsoluteImageField(required=False, allow_null=True)

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'image', 'order', 'is_active', 'product_count']
        read_only_fields = ['slug']

    def get_product_count(self, obj):
        try:
            return obj.multi_products.count()
        except Exception:
            return 0

    def to_representation(self, instance):
        try:
            rep = super().to_representation(instance)
        except Exception:
            rep = {
                'id': instance.id,
                'name': instance.name,
                'slug': instance.slug,
                'order': instance.order,
                'is_active': instance.is_active,
                'product_count': self.get_product_count(instance),
            }
        try:
            image_url = instance.image.url if instance.image else None
        except Exception:
            image_url = None
        rep['image'] = self._abs(image_url)
        return rep

    def update(self, instance, validated_data):
        # Only update image if a new file was actually uploaded
        request = self.context.get('request')
        if request and 'image' not in request.FILES:
            validated_data.pop('image', None)
        return super().update(instance, validated_data)


class AdminProductVariantSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = ['id', 'product', 'name', 'color_hex', 'image', 'stock', 'sku', 'price', 'is_available', 'choice_group']

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        rep['image'] = self._abs(instance.image.url if instance.image else None)
        return rep


class AdminProductImageSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    image = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = ProductImage
        fields = ['id', 'product', 'image', 'video', 'alt', 'order']

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        rep['image'] = self._abs(instance.image.url if instance.image else None)
        rep['video'] = self._abs(instance.video.url if instance.video else None)
        return rep


class AdminProductSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    categories = AdminCategorySerializer(many=True, read_only=True)
    category_ids = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), many=True, source='categories', required=False
    )
    is_promo = serializers.BooleanField(read_only=True)
    effective_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    variants = AdminProductVariantSerializer(many=True, read_only=True)
    images = AdminProductImageSerializer(many=True, read_only=True)
    related_products = ProductListSerializer(many=True, read_only=True)
    related_product_ids = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all(), many=True, source='related_products', required=False
    )

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'slug', 'sku', 'categories', 'category_ids',
            'description', 'short_description', 'price', 'promo_price', 'b2b_price', 'b2b_price_box', 'b2b_price_carton', 'b2b_promo_price_box', 'b2b_promo_price_carton', 'effective_price', 'is_promo',
            'qty_per_box', 'qty_per_carton', 'units_per_carton', 'b2b_min_stock', 'stock', 'min_stock_alert', 'is_featured', 'is_new', 'is_bestseller', 'is_promotion', 'is_active', 'is_b2b_featured', 'is_b2b_new', 'is_b2b_bestseller', 'is_b2b_promotion', 'is_b2b_active',
            'thumbnail', 'weight_box', 'weight_carton', 'contenance', 'contenance_unit', 'created_at', 'updated_at', 'variants', 'images', 'related_products', 'related_product_ids'
        ]
        read_only_fields = ['slug', 'created_at', 'updated_at']

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        rep['thumbnail'] = self._abs(instance.thumbnail.url if instance.thumbnail else None)
        return rep



class AdminBannerSerializer(AbsoluteImageMixin, serializers.ModelSerializer):
    # NOTE: do NOT declare image as SerializerMethodField here — that makes it read-only
    # and uploaded images would be silently ignored. We override to_representation instead.

    class Meta:
        model = Banner
        fields = ['id', 'title', 'subtitle', 'image', 'cta_label', 'cta_url', 'promo_code', 'placement', 'category', 'is_active', 'order', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        # Return absolute URL for image (read path) while keeping field writable for uploads
        rep['image'] = self._abs(instance.image.url if instance.image else None)
        return rep

class AdminOrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    history = OrderStatusHistorySerializer(many=True, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    customer_name = serializers.SerializerMethodField()
    is_blacklisted = serializers.SerializerMethodField()
    is_b2b = serializers.SerializerMethodField()
    is_djezzy_campus = serializers.SerializerMethodField()
    source = serializers.SerializerMethodField()
    deleted_by_name = serializers.SerializerMethodField()
    boutique_name = serializers.SerializerMethodField()
    coupon_code = serializers.CharField(source='coupon.code', read_only=True, allow_null=True)
    order_number = serializers.CharField(read_only=True)

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'customer_name', 'user', 'guest_name', 'guest_phone', 'guest_phone2', 'guest_email',
            'shipping_address', 'wilaya', 'city',
            'delivery_company_name', 'delivery_type', 'delivery_cost',
            'status', 'status_display', 'payment_status', 'payment_method', 'total', 'notes', 'source',
            'items', 'history', 'created_at', 'updated_at', 'is_blacklisted', 'is_b2b', 'is_djezzy_campus', 'customer',
            'is_deleted', 'deleted_at', 'deleted_by_name',
            'boutique', 'boutique_status', 'boutique_transferred_at', 'boutique_name',
            'discount_amount', 'djezzy_campus_discount', 'coupon_code',
        ]
        read_only_fields = ['user', 'total', 'created_at', 'updated_at', 'items', 'history', 'delivery_cost', 'delivery_company_name', 'is_blacklisted', 'is_b2b', 'is_djezzy_campus', 'is_deleted', 'deleted_at', 'deleted_by_name', 'boutique_name', 'boutique_transferred_at', 'discount_amount', 'djezzy_campus_discount', 'coupon_code']

    def get_customer_name(self, obj):
        if obj.user:
            return obj.user.get_full_name() or obj.user.username
        return obj.guest_name or 'Client anonyme'

    def get_is_blacklisted(self, obj):
        if obj.customer:
            return obj.customer.is_blacklisted
        return False

    def get_is_b2b(self, obj):
        if obj.customer and obj.customer.is_b2b:
            return True
        if obj.user and hasattr(obj.user, 'profile') and obj.user.profile.is_b2b:
            return True
        return False

    def get_is_djezzy_campus(self, obj):
        if self.get_is_b2b(obj):
            return False
        if obj.djezzy_campus_discount and obj.djezzy_campus_discount > 0:
            return True
        if obj.user and hasattr(obj.user, 'profile') and obj.user.profile.is_djezzy_campus:
            return True
        if obj.customer and obj.customer.is_djezzy_campus:
            return True
        return False

    def get_deleted_by_name(self, obj):
        if obj.deleted_by:
            return obj.deleted_by.get_full_name() or obj.deleted_by.username
        return None

    def get_source(self, obj):
        return getattr(obj, 'source', '') or ''

    def get_boutique_name(self, obj):
        return obj.boutique.name if obj.boutique else None


# ─── Boutique Serializers ────────────────────────────────────────────────────────────────
class BoutiqueSerializer(serializers.ModelSerializer):
    """Used by admin CRUD and transfer modal."""
    username = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()

    class Meta:
        model = Boutique
        fields = ['id', 'name', 'address', 'wilaya', 'phone', 'is_active', 'username', 'email', 'created_at']
        read_only_fields = ['created_at', 'username', 'email']

    def get_username(self, obj):
        return obj.user.username if obj.user else None

    def get_email(self, obj):
        return obj.user.email if obj.user else ''


class BoutiqueOrderSerializer(serializers.ModelSerializer):
    """Minimal order view for boutique users."""
    items = OrderItemSerializer(many=True, read_only=True)
    boutique_status_display = serializers.CharField(source='get_boutique_status_display', read_only=True)

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'guest_name', 'guest_phone', 'wilaya', 'city', 'shipping_address',
            'total', 'payment_method', 'status', 'boutique_status', 'boutique_status_display',
            'boutique_transferred_at', 'items', 'notes', 'created_at',
        ]
        read_only_fields = ['__all__']

class AdminOrderStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ['status']


class AdminOrderEditSerializer(serializers.ModelSerializer):
    """Full editable fields for admin order edit panel."""
    class Meta:
        model = Order
        fields = [
            'status',
            'guest_name', 'guest_phone', 'guest_phone2', 'guest_email',
            'shipping_address', 'wilaya', 'city',
            'notes',
        ]
        extra_kwargs = {f: {'required': False} for f in [
            'status', 'guest_name', 'guest_phone', 'guest_phone2', 'guest_email',
            'shipping_address', 'wilaya', 'city', 'notes',
        ]}


# ─── Delivery Serializers ────────────────────────────────────────────────────
class DeliveryRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryRate
        fields = ['id', 'company', 'wilaya_name', 'price_home', 'price_desk', 'b2b_price_home', 'b2b_price_desk']


class DeliveryCompanySerializer(serializers.ModelSerializer):
    rates = DeliveryRateSerializer(many=True, read_only=True)

    class Meta:
        model = DeliveryCompany
        fields = ['id', 'name', 'is_active', 'rates']


class CustomerSerializer(serializers.ModelSerializer):
    total_orders = serializers.IntegerField(read_only=True)
    total_spent = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Customer
        fields = ['id', 'name', 'phone', 'email', 'is_blacklisted', 'is_b2b', 'is_djezzy_campus', 'is_newsletter', 'total_orders', 'total_spent', 'created_at', 'updated_at']
