import { Link, useNavigate } from 'react-router-dom'
import { useCartStore } from '../store/cartStore'
import { useAuthStore } from '../store/authStore'
import VariantColorSwatch from './VariantColorSwatch'
import './CartDrawer.css'



export default function CartDrawer({ open, onClose }) {
  const { items, removeItem, updateQuantity } = useCartStore()
  const { user } = useAuthStore()
  const navigate = useNavigate()

  const total = items.reduce((s, i) => s + i.price * i.quantity, 0)
  const isB2B = Boolean(user?.profile?.is_b2b)
  const isDjezzyCampus = Boolean(!isB2B && user?.profile?.is_djezzy_campus)
  const djezzyDiscount = isDjezzyCampus ? Math.round(total * 0.10 * 100) / 100 : 0
  const discountedTotal = Math.max(0, total - djezzyDiscount)
  const minOrderAmount = isB2B ? 20000 : 1500

  const handleCheckout = () => {
    onClose()
    navigate('/checkout')
  }

  return (
    <>
      <div className={`cart-overlay ${open ? 'cart-overlay--open' : ''}`} onClick={onClose} />
      <aside className={`cart-drawer ${open ? 'cart-drawer--open' : ''}`}>
        <div className="cart-drawer__header">
          <h2>Mon Panier <span className="cart-drawer__count">({items.reduce((n,i) => n+i.quantity,0)})</span></h2>
          <button onClick={onClose} className="cart-drawer__close" id="cart-close-btn">✕</button>
        </div>

        {items.length === 0 ? (
          <div className="cart-drawer__empty">
            <svg width="60" height="60" fill="none" stroke="var(--color-gray-300)" strokeWidth="1.2" viewBox="0 0 24 24">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
            <p>Votre panier est vide</p>
            <Link to="/shop" onClick={onClose} className="btn btn-accent">Découvrir nos produits</Link>
            <Link to="/shop?best_sellers=true" onClick={onClose} className="btn btn-outline" style={{ marginTop: 10 }}>⭐ Nos Best Sellers</Link>
          </div>
        ) : (
          <>
            <div className="cart-drawer__items">
              {items.map((item) => (
                  <div key={item.key} className="cart-item">
                    <div className="cart-item__img">
                      {item.product.thumbnail
                        ? <img src={item.product.thumbnail} alt={item.product.name} />
                        : <div className="cart-item__placeholder" />
                      }
                    </div>
                    <div className="cart-item__info">
                      <p className="cart-item__name">{item.product.name}</p>
                      {item.variant && !item.collectionChoices && (
                        <p className="cart-item__variant">
                          <VariantColorSwatch variant={item.variant} />{item.variant.name}
                        </p>
                      )}
                      {item.collectionChoices?.length > 0 && (
                        <p className="cart-item__variant cart-item__variant--choices">
                          {item.collectionChoices.map((variant) => <VariantColorSwatch key={variant.id} variant={variant} />)}
                        </p>
                      )}
                      <p className="cart-item__price">{item.price.toLocaleString('fr-DZ')} DA</p>
                    </div>
                    <div className="cart-item__controls">
                      <div className="qty-control">
                        <button onClick={() => updateQuantity(item.key, item.quantity - 1)} id={`qty-minus-${item.key}`}>−</button>
                        <span>{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.key, item.quantity + 1)} id={`qty-plus-${item.key}`}>+</button>
                      </div>
                      <button className="cart-item__remove" onClick={() => removeItem(item.key)} id={`remove-${item.key}`}>
                        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6l-1 14H6L5 6"/>
                          <path d="M10 11v6M14 11v6M9 6V4h6v2"/>
                        </svg>
                      </button>
                    </div>
                  </div>
              ))}
            </div>

            <div className="cart-drawer__footer">
              <div className="cart-drawer__subtotal">
                <span>Sous-total</span>
                <span className="cart-drawer__total-price">{total.toLocaleString('fr-DZ')} DA</span>
              </div>
              {isDjezzyCampus && djezzyDiscount > 0 && (
                <>
                  <div className="cart-drawer__subtotal" style={{ color: '#358987', fontSize: '0.88rem', fontWeight: 700, marginTop: 4 }}>
                    <span>Remise STUDENT CAMPUCE (-10%)</span>
                    <span>-{djezzyDiscount.toLocaleString('fr-DZ')} DA</span>
                  </div>
                  <div className="cart-drawer__subtotal" style={{ marginTop: 4 }}>
                    <span>Total produits</span>
                    <span className="cart-drawer__total-price">{discountedTotal.toLocaleString('fr-DZ')} DA</span>
                  </div>
                </>
              )}
              {!isB2B && (
                <p className="cart-drawer__shipping">+ Frais de livraison calculés à la commande</p>
              )}

              {total < minOrderAmount && (
                <div style={{ padding: '10px', background: 'rgba(255,0,0,0.1)', color: 'var(--admin-danger)', borderRadius: '8px', marginBottom: '10px', fontSize: '0.85rem', textAlign: 'center', fontWeight: 'bold' }}>
                  Le montant minimum de commande est de {minOrderAmount.toLocaleString('fr-DZ')} DA.<br/>
                  Il vous manque {(minOrderAmount - total).toLocaleString('fr-DZ')} DA.
                </div>
              )}

              <button className="btn btn-accent" style={{width:'100%', marginBottom:'10px'}} onClick={handleCheckout} disabled={total < minOrderAmount} id="checkout-btn">
                Commander maintenant
              </button>
              <Link to="/cart" onClick={onClose} className="btn btn-outline" style={{width:'100%'}} id="view-cart-btn">
                Voir le panier
              </Link>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
