import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCartStore } from '../store/cartStore'
import { useAuthStore } from '../store/authStore'
import client from '../api/client'
import mediaUrl from '../api/mediaUrl'
import VariantColorSwatch from '../components/VariantColorSwatch'
import './CartPage.css'

export default function CartPage() {
  const { items, updateQuantity, removeItem, coupon, applyCoupon, removeCoupon } = useCartStore()
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0)
  const [couponCode, setCouponCode] = useState('')
  const [couponError, setCouponError] = useState('')
  const { user } = useAuthStore()
  const isB2B = user?.profile?.is_b2b || false
  const isDjezzyCampus = Boolean(!isB2B && user?.profile?.is_djezzy_campus)
  const djezzyDiscount = isDjezzyCampus ? Math.round(total * 0.10 * 100) / 100 : 0
  const finalProductsTotal = isDjezzyCampus ? Math.max(0, total - djezzyDiscount) : (coupon ? coupon.new_total : total)
  const minOrderAmount = isB2B ? 20000 : 1500
  const [isApplying, setIsApplying] = useState(false)

  const handleApplyCoupon = async (e) => {
    e.preventDefault()
    if (!couponCode.trim()) return
    setCouponError('')
    setIsApplying(true)
    try {
      const payload = {
        code: couponCode,
        cart_total: total,
        cart_items: items.map(i => ({ price: i.price, quantity: i.quantity }))
      }
      const res = await client.post('/apply-coupon/', payload)
      if (res.data.success) {
        applyCoupon(res.data)
        setCouponCode('')
      }
    } catch (err) {
      console.error(err)
      setCouponError(err.response?.data?.error || "Erreur lors de l'application du code.")
    } finally {
      setIsApplying(false)
    }
  }

  if (items.length === 0) {
    return (
      <main className="cart-page page-enter container">
        <div className="cart-page__empty">
          <h2>Votre panier est vide</h2>
          <p>Découvrez nos produits et ajoutez-les à votre panier.</p>
          <Link to="/shop" className="btn btn-accent" id="cart-page-shop">Découvrir nos produits</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="cart-page page-enter container">
      <h1 className="cart-page__title">Mon Panier</h1>

      <div className="cart-page__layout">
        <div className="cart-page__items">
          <div className="cart-table-header">
            <span>Produit</span>
            <span>Prix</span>
            <span>Quantité</span>
            <span>Total</span>
            <span></span>
          </div>
          {items.map((item) => (
            <div key={item.key} className="cart-row">

              {/* Col 1 — Image only (desktop: image+name) */}
              <div className="cart-row__product">
                <div className="cart-row__img">
                  {item.product.thumbnail ? (
                    <img src={mediaUrl(item.product.thumbnail)} alt={item.product.name} />
                  ) : <div className="cart-row__placeholder" />}
                </div>
                {/* Desktop: name shown inside product col */}
                <div className="cart-row__info-block">
                  <Link to={`/produit/${item.product.slug}`} className="cart-row__name">{item.product.name}</Link>
                  {item.variant && !item.collectionChoices && <p className="cart-row__variant"><VariantColorSwatch variant={item.variant} />Teinte: {item.variant.name}</p>}
                  {item.collectionChoices?.length > 0 && <p className="cart-row__variant cart-row__variant--choices">{item.collectionChoices.map((variant) => <VariantColorSwatch key={variant.id} variant={variant} />)}</p>}
                </div>
              </div>

              {/* Col 2 row 1 — Mobile: name + price (hidden on desktop via CSS) */}
              <div className="cart-row__info-standalone">
                <Link to={`/produit/${item.product.slug}`} className="cart-row__name">{item.product.name}</Link>
                {item.variant && !item.collectionChoices && <p className="cart-row__variant"><VariantColorSwatch variant={item.variant} />Teinte: {item.variant.name}</p>}
                {item.collectionChoices?.length > 0 && <p className="cart-row__variant cart-row__variant--choices">{item.collectionChoices.map((variant) => <VariantColorSwatch key={variant.id} variant={variant} />)}</p>}
                <p style={{ fontWeight: 600, marginTop: 6, fontSize: '0.95rem' }}>{item.price.toLocaleString('fr-DZ')} DA</p>
              </div>

              {/* Desktop: price / qty / total columns */}
              <div className="cart-row__price">{item.price.toLocaleString('fr-DZ')} DA</div>
              <div className="cart-row__qty">
                <div className="qty-control">
                  <button onClick={() => updateQuantity(item.key, item.quantity - 1)} id={`cart-minus-${item.key}`}>−</button>
                  <span>{item.quantity}</span>
                  <button onClick={() => updateQuantity(item.key, item.quantity + 1)} id={`cart-plus-${item.key}`}>+</button>
                </div>
              </div>
              <div className="cart-row__total">{(item.price * item.quantity).toLocaleString('fr-DZ')} DA</div>

              {/* Col 2 row 2 — Mobile: qty + total (hidden on desktop via CSS) */}
              <div className="cart-row__bottom">
                <div className="qty-control">
                  <button onClick={() => updateQuantity(item.key, item.quantity - 1)}>−</button>
                  <span>{item.quantity}</span>
                  <button onClick={() => updateQuantity(item.key, item.quantity + 1)}>+</button>
                </div>
                <span style={{ fontWeight: 600 }}>{(item.price * item.quantity).toLocaleString('fr-DZ')} DA</span>
              </div>

              {/* Col 3 — Remove */}
              <div className="cart-row__action">
                <button className="cart-row__remove" onClick={() => removeItem(item.key)} aria-label="Supprimer" id={`cart-remove-${item.key}`}>✕</button>
              </div>

            </div>
          ))}
        </div>

        <aside className="cart-page__summary">
          <h3>Récapitulatif</h3>
          <div className="cart-summary__row">
            <span>Sous-total</span>
            <span>{total.toLocaleString('fr-DZ')} DA</span>
          </div>

          <div style={{ marginTop: 16, marginBottom: 16 }}>
            {isDjezzyCampus ? (
              <div style={{ background: 'rgba(53, 137, 135, 0.08)', border: '1px solid rgba(53, 137, 135, 0.35)', padding: 12, borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontWeight: 700, color: '#358987', fontSize: '0.9rem' }}>STUDENT CAMPUCE (-10%)</span>
                  <div style={{ fontSize: '0.82rem', color: '#256462', fontWeight: 600 }}>
                    -{djezzyDiscount.toLocaleString('fr-DZ')} DA sur vos produits (hors livraison)
                  </div>
                </div>
              </div>
            ) : coupon ? (
              <div style={{ background: 'var(--color-gray-100)', padding: 12, borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontWeight: 600 }}>{coupon.code}</span>
                  <div style={{ fontSize: '0.85rem', color: 'var(--color-primary)' }}>
                    -{coupon.discount_amount.toLocaleString('fr-DZ')} DA
                  </div>
                </div>
                <button onClick={removeCoupon} style={{ background: 'none', border: 'none', color: 'var(--admin-danger)', cursor: 'pointer', fontSize: '1.2rem' }}>×</button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} style={{ display: 'flex', gap: 8 }}>
                <input 
                  type="text" 
                  placeholder="Code Promo" 
                  value={couponCode} 
                  onChange={e => setCouponCode(e.target.value.toUpperCase())}
                  style={{ flex: 1, padding: '8px 12px', border: '1px solid var(--color-gray-300)', borderRadius: 4, outline: 'none' }}
                />
                <button type="submit" className="btn btn-primary" disabled={isApplying} style={{ padding: '8px 16px' }}>
                  {isApplying ? '...' : 'Appliquer'}
                </button>
              </form>
            )}
            {couponError && <p style={{ color: 'var(--admin-danger)', fontSize: '0.85rem', marginTop: 8 }}>{couponError}</p>}
          </div>

          <div className="cart-summary__row">
            <span>Livraison</span>
            <span className="cart-summary__muted">Calculée à l'étape suivante</span>
          </div>
          <div className="cart-summary__total">
            <span>Total</span>
            <span>{finalProductsTotal.toLocaleString('fr-DZ')} DA</span>
          </div>

          {total < minOrderAmount && (
            <div style={{ padding: '10px', background: 'rgba(255,0,0,0.1)', color: 'var(--admin-danger)', borderRadius: '8px', marginBottom: '10px', fontSize: '0.85rem', textAlign: 'center', fontWeight: 'bold' }}>
              Le montant minimum de commande est de {minOrderAmount.toLocaleString('fr-DZ')} DA.<br/>
              Il vous manque {(minOrderAmount - total).toLocaleString('fr-DZ')} DA.
            </div>
          )}

          {total < minOrderAmount ? (
            <button className="btn btn-accent cart-summary__btn" disabled style={{ width: '100%' }}>Commander</button>
          ) : (
            <Link to="/checkout" className="btn btn-accent cart-summary__btn" id="cart-page-checkout">Commander</Link>
          )}

          <Link to="/shop" className="cart-summary__continue" id="cart-page-continue">Continuer mes achats</Link>
        </aside>
      </div>
    </main>
  )
}
