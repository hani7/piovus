import { useState, useEffect } from 'react'
import client from '../api/client'
import mediaUrl from '../api/mediaUrl'
import { Link, useNavigate } from 'react-router-dom'
import { useCartStore } from '../store/cartStore'
import { createOrder, initiateYassir } from '../api/orders'
import { useAuthStore } from '../store/authStore'
import WilayaCommuneSelect from '../components/WilayaCommuneSelect'
import VariantColorSwatch from '../components/VariantColorSwatch'
import './CheckoutPage.css'



export default function CheckoutPage() {
  const { items, clearCart, coupon } = useCartStore()
  const { user } = useAuthStore()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [errors, setErrors] = useState({})

  const playSuccessSound = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.type = 'sine'
      
      // Success chime (two notes: C6 -> E6)
      osc.frequency.setValueAtTime(1046.50, ctx.currentTime) // C6
      gain.gain.setValueAtTime(0.1, ctx.currentTime)
      osc.frequency.setValueAtTime(1318.51, ctx.currentTime + 0.15) // E6
      
      osc.start(ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.5)
      osc.stop(ctx.currentTime + 0.5)
    } catch (e) {
      console.warn("Audio not supported", e)
    }
  }

  const total = items.reduce((s, i) => s + i.price * i.quantity, 0)
  const isB2B = user?.profile?.is_b2b || false
  const isDjezzyCampus = Boolean(!isB2B && user?.profile?.is_djezzy_campus)
  const djezzyDiscount = isDjezzyCampus ? Math.round(total * 0.10 * 100) / 100 : 0
  const productsAfterDiscount = isDjezzyCampus ? Math.max(0, total - djezzyDiscount) : (coupon ? coupon.new_total : total)
  const minOrderAmount = isB2B ? 20000 : 1500
  const totalWeight = items.reduce((s, i) => s + (i.weight || 0) * i.quantity, 0)

  const [form, setForm] = useState({
    guest_first_name: user?.first_name || '',
    guest_last_name: user?.last_name || '',
    guest_phone: user?.profile?.phone || '',
    guest_email: user?.email || '',
    shipping_address: user?.profile?.address || '',
    wilaya: user?.profile?.wilaya || '',
    city: '',
    notes: '',
    delivery_company_id: '',
    delivery_type: 'home', // always home delivery
    payment_method: 'cash',
  })

  // Meta & TikTok Pixel InitiateCheckout
  useEffect(() => {
    if (items.length > 0) {
      if (window.fbq) {
        window.fbq('track', 'InitiateCheckout', {
          value: total,
          currency: 'DZD',
          num_items: items.length
        })
      }
      if (window.ttq) {
        window.ttq.track('InitiateCheckout', {
          value: total,
          currency: 'DZD',
          contents: items.map(i => ({
            content_id: i.product.id,
            content_name: i.product.name,
            quantity: i.quantity,
            price: i.price
          }))
        })
      }
    }
  }, [items.length, total])

  const [companies, setCompanies] = useState([])
  const [deliveryCost, setDeliveryCost] = useState(0)

  useEffect(() => {
    client.get('/delivery-companies/').then(res => {
      // only keep active ones
      setCompanies(res.data.filter(c => c.is_active))
    }).catch(console.error)
  }, [])

  // Auto-select and compute delivery cost when wilaya or companies change
  useEffect(() => {
    if (!form.wilaya || companies.length === 0) {
      setDeliveryCost(0)
      return
    }

    // Find available companies for this wilaya
    const available = companies.filter(c => c.rates.some(r => r.wilaya_name === form.wilaya))
    
    let currentCompany = available.find(c => c.id === Number(form.delivery_company_id))
    
    // If current selected company is not available, pick the first one
    if (!currentCompany && available.length > 0) {
      currentCompany = available[0]
      setForm(f => ({ ...f, delivery_company_id: currentCompany.id }))
    } else if (available.length === 0) {
      setForm(f => ({ ...f, delivery_company_id: '' }))
      setDeliveryCost(0)
      return
    }

    // Find rate
    const rate = currentCompany?.rates.find(r => r.wilaya_name === form.wilaya)
    if (rate) {
      let baseHome = isB2B ? Number(rate.b2b_price_home || rate.price_home) : Number(rate.price_home)
      let baseDesk = isB2B ? Number(rate.b2b_price_desk || rate.price_desk) : Number(rate.price_desk)
      
      let surcharge = 0
      if (isB2B && totalWeight > 5) {
        surcharge = Math.ceil(totalWeight - 5) * 50
      }
      
      setDeliveryCost(form.delivery_type === 'desk' ? (baseDesk + surcharge) : (baseHome + surcharge))
    } else {
      setDeliveryCost(0)
    }

  }, [form.wilaya, form.delivery_company_id, form.delivery_type, companies])

  const handleChange = (nameOrEvent, value) => {
    // Supporte les deux signatures :
    // - (event) depuis les inputs HTML classiques
    // - (name, value) depuis WilayaCommuneSelect
    if (typeof nameOrEvent === 'string') {
      const name = nameOrEvent
      setForm(f => ({ ...f, [name]: value }))
      if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }))
    } else {
      const e = nameOrEvent
      setForm(f => ({ ...f, [e.target.name]: e.target.value }))
      if (errors[e.target.name]) setErrors(prev => ({ ...prev, [e.target.name]: '' }))
    }
  }

  const validate = () => {
    const errs = {}
    if (!form.guest_first_name.trim()) errs.guest_first_name = 'Champ obligatoire'
    if (!form.guest_last_name.trim()) errs.guest_last_name = 'Champ obligatoire'
    if (!form.guest_phone.trim()) errs.guest_phone = 'Champ obligatoire'
    if (!form.wilaya) errs.wilaya = 'Champ obligatoire'
    if (!form.city) errs.city = 'Champ obligatoire'
    if (!isB2B && !form.delivery_company_id) errs.delivery = 'Veuillez sélectionner un transporteur'
    return errs

  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) { 
      setErrors(errs); 
      alert("Veuillez remplir tous les champs obligatoires (en rouge) avant de continuer.");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return; 
    }

    setLoading(true)
    try {
      const payload = {
        ...form,
        guest_name: `${form.guest_first_name.trim()} ${form.guest_last_name.trim()}`.trim(),
        delivery_company_id: form.delivery_company_id ? Number(form.delivery_company_id) : null,
        items: items.reduce((acc, i) => {
          if (i.collectionChoices && i.collectionChoices.length > 0) {
            i.collectionChoices.forEach(v => {
              acc.push({
                product_id: i.product.id,
                variant_id: v.id,
                quantity: i.quantity,
                packaging: i.packaging || 'boite',
              })
            })
          } else {
            acc.push({
              product_id: i.product.id,
              variant_id: i.variant?.id || null,
              quantity: i.quantity,
              packaging: i.packaging || 'boite',
            })
          }
          return acc
        }, []),
        coupon_id: isDjezzyCampus ? null : (coupon ? coupon.id : null),
        discount_amount: isDjezzyCampus ? djezzyDiscount : (coupon ? coupon.discount_amount : 0),
        source: localStorage.getItem('order_source') || 'direct',
      }
      const res = await createOrder(payload)

      if (res.data.satim_payment_url) {
        // CIB/Edahabia — redirect to SATIM payment page
        localStorage.setItem('lastOrder', JSON.stringify(res.data))
        window.location.href = res.data.satim_payment_url

      } else if (res.data.satim_error) {
        window.location.href = `/payment-result?status=fail&reason=init_failed&msg=${encodeURIComponent(res.data.satim_error)}`

      } else if (form.payment_method === 'yassir') {
        // Yassir Cash — initier le paiement AVANT de vider le panier
        try {
          const yassirRes = await initiateYassir(res.data.id)
          const yData = yassirRes.data

          if (yData?.redirect) {
            // Succès direct (statusCode=2, sans OTP)
            window.location.href = yData.redirect

          } else if (yData?.payUrl) {
            // statusCode=12 → OTP requis
            // Selon la doc officielle Yassir, le returnUrl doit être une page FRONTEND
            // Yassir y ajoute automatiquement ?paymentId=...&statusCode=2
            localStorage.setItem('lastOrder', JSON.stringify(res.data))
            localStorage.setItem('yassirPaymentId', yData.paymentId || '')

            const url = new URL(yData.payUrl)
            // returnUrl = page frontend qui reçoit paymentId + statusCode de Yassir
            const returnUrl = `${window.location.origin}/payment-result?paymentId=${yData.paymentId}&orderId=${res.data.id}`
            url.searchParams.set('returnUrl', returnUrl)
            window.location.href = url.toString()

          } else {
            const errMsg = yData?.error || 'Impossible de démarrer le paiement Yassir'
            setErrors({ submit: `Erreur Yassir Cash : ${errMsg}` })
          }
        } catch (yassirErr) {
          const serverMsg = yassirErr?.response?.data?.error || yassirErr?.response?.data?.detail || yassirErr.message || 'Erreur Yassir Cash'
          if (serverMsg.includes("Vous n'avez pas la solution Yassir Cash")) {
            alert("Vous n'avez pas la solution Yassir Cash, vous ne pouvez pas payer avec cette méthode.")
          }
          setErrors({ submit: `Erreur Yassir Cash : ${serverMsg}` })
        }

      } else {
        // Paiement à la livraison (cash)
        clearCart()
        const finalValue = productsAfterDiscount + deliveryCost
        playSuccessSound()
        navigate('/order-confirmed', {
          replace: true,
          state: {
            orderId: res.data.id,
            orderNumber: res.data.order_number,
            total:   finalValue,
            items:   items,
            method:  'cash',
          }
        })
      }
    } catch (err) {
      const serverMsg = err?.response?.data?.error || err?.response?.data?.detail || err.message || JSON.stringify(err?.response?.data)
      setErrors({ submit: serverMsg || 'Une erreur est survenue. Veuillez réessayer.' })
    } finally {
      setLoading(false)
    }
  }


  if (items.length === 0) {
    return (
      <div className="checkout-empty container page-enter">
        <p>Votre panier est vide.</p>
        <Link to="/shop" className="btn btn-accent" id="checkout-empty-shop">Continuer mes achats</Link>
      </div>
    )
  }

  return (
    <main className="checkout-page page-enter">
      <div className="container">
        <div className="checkout-page__layout">
        {/* Form */}
        <div className="checkout-form-wrap">
          <h1 className="checkout-page__title">Finaliser la commande</h1>
          {isDjezzyCampus && (
            <div style={{
              marginBottom: 18, padding: '12px 16px', borderRadius: 10,
              background: 'rgba(53, 137, 135, 0.08)', border: '1px solid rgba(53, 137, 135, 0.35)',
              color: '#256462', fontSize: '0.9rem', fontWeight: 600
            }}>
              Avantage <strong style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</strong> actif : <strong>-10%</strong> appliqués automatiquement sur le total des produits (hors livraison) pour tous les modes de paiement.
            </div>
          )}
          {!user && (
            <div style={{
              marginBottom: 18, padding: '10px 14px', borderRadius: 10,
              background: '#fafafa', border: '1px solid var(--color-gray-200)',
              fontSize: '0.86rem', color: 'var(--color-gray-700)'
            }}>
              Inscrit(e) à <strong style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</strong> ?{' '}
              <Link to="/compte" style={{ color: '#358987', fontWeight: 700, textDecoration: 'underline' }}>
                Connectez-vous ou créez votre compte
              </Link>{' '}
              pour profiter de -10% sur vos produits.
            </div>
          )}
          <form onSubmit={handleSubmit} className="checkout-form" id="checkout-form">

            <div className="checkout-section">
              <h3>Informations de livraison</h3>
              {/* Row 1: Prénom + Nom */}
              <div className="checkout-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="guest_first_name">Prénom *</label>
                  <input className={`form-input ${errors.guest_first_name ? 'error' : ''}`} id="guest_first_name" name="guest_first_name" value={form.guest_first_name} onChange={handleChange} placeholder="Prénom" />
                  {errors.guest_first_name && <span className="field-error">{errors.guest_first_name}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="guest_last_name">Nom *</label>
                  <input className={`form-input ${errors.guest_last_name ? 'error' : ''}`} id="guest_last_name" name="guest_last_name" value={form.guest_last_name} onChange={handleChange} placeholder="Nom de famille" />
                  {errors.guest_last_name && <span className="field-error">{errors.guest_last_name}</span>}
                </div>
              </div>
              {/* Row 2: Téléphone + Email */}
              <div className="checkout-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="guest_phone">Téléphone *</label>
                  <input className={`form-input ${errors.guest_phone ? 'error' : ''}`} id="guest_phone" name="guest_phone" value={form.guest_phone} onChange={handleChange} placeholder="0550 000 000" />
                  {errors.guest_phone && <span className="field-error">{errors.guest_phone}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="guest_email">Email (optionnel)</label>
                  <input className="form-input" id="guest_email" name="guest_email" type="email" value={form.guest_email} onChange={handleChange} placeholder="email@exemple.com" />
                </div>
              </div>
            </div>

            <div className="checkout-section">
              <h3>Adresse de livraison</h3>
              <div className="checkout-grid-2">
                <WilayaCommuneSelect
                  wilaya={form.wilaya}
                  city={form.city}
                  onChange={(name, value) => {
                    setForm(f => ({ ...f, [name]: value }))
                    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }))
                  }}
                  errors={errors}
                  required
                />
              </div>
            </div>

            <div className="checkout-section">
              <h3>Notes de commande</h3>
              <textarea className="form-input" id="notes" name="notes" value={form.notes} onChange={handleChange} rows={3} placeholder="Instructions spéciales pour la livraison..." style={{resize:'vertical'}} />
            </div>

            {errors.submit && <p className="field-error" style={{marginBottom:'16px'}}>{errors.submit}</p>}

            {/* Delivery Methods */}
            {!isB2B && form.wilaya && companies.length > 0 && (
              <div className="checkout-section">
                <h3>Mode de livraison</h3>
                {companies.filter(c => c.rates.some(r => r.wilaya_name === form.wilaya)).length === 0 ? (
                  <p className="field-error">Aucun transporteur disponible pour cette wilaya.</p>
                ) : (
                  <div className="delivery-options" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {companies.filter(c => c.rates.some(r => r.wilaya_name === form.wilaya)).map(c => {
                      const rate = c.rates.find(r => r.wilaya_name === form.wilaya)
                      return (
                        <div key={c.id} className={`delivery-card ${Number(form.delivery_company_id) === c.id ? 'active' : ''}`} style={{ border: '1px solid var(--color-gray-200)', borderRadius: 'var(--radius-md)', padding: 16 }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontWeight: 600, marginBottom: 12 }}>
                            <input 
                              type="radio" 
                              name="delivery_company_id" 
                              value={c.id} 
                              checked={Number(form.delivery_company_id) === c.id}
                              onChange={handleChange}
                            />
                            {c.name}
                          </label>
                          
                          {Number(form.delivery_company_id) === c.id && (
                            <div style={{ paddingLeft: 28, display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {(() => {
                                let baseHome = isB2B ? Number(rate.b2b_price_home || rate.price_home) : Number(rate.price_home)
                                let baseDesk = isB2B ? Number(rate.b2b_price_desk || rate.price_desk) : Number(rate.price_desk)
                                let surcharge = 0
                                if (isB2B && totalWeight > 5) {
                                  surcharge = Math.ceil(totalWeight - 5) * 50
                                }
                                return (
                                  <>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', fontWeight: 500 }}>
                                      <span>À domicile</span>
                                      <strong>{baseHome + surcharge} DA</strong>
                                    </div>
                                    {isB2B && surcharge > 0 && (
                                      <div style={{ fontSize: '0.8rem', color: 'var(--color-gray-500)', marginTop: 4 }}>
                                        * Inclus {surcharge} DA de supplément poids ({totalWeight.toFixed(2)} kg)
                                      </div>
                                    )}
                                  </>
                                )
                              })()}
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {errors.delivery && <span className="field-error">{errors.delivery}</span>}
                  </div>
                )}
              </div>
            )}

            <div className="checkout-section">
              <h3>Mode de paiement</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontWeight: 600, border: '1px solid var(--color-gray-200)', borderRadius: 'var(--radius-md)', padding: 16 }}>
                  <input 
                    type="radio" 
                    name="payment_method" 
                    value="cash" 
                    checked={form.payment_method === 'cash'}
                    onChange={handleChange}
                  />
                  <div>
                    <div style={{ marginBottom: 4 }}>Paiement à la livraison</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-gray-500)', fontWeight: 400 }}>Payez en espèces à la réception de votre commande.</div>
                  </div>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontWeight: 600, border: '1px solid var(--color-gray-200)', borderRadius: 'var(--radius-md)', padding: 16 }}>
                  <input 
                    type="radio" 
                    name="payment_method" 
                    value="cib" 
                    checked={form.payment_method === 'cib'}
                    onChange={handleChange}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>CIB ou Edahabia</span>
                      <img src="/cib-edahabia.jpg" alt="CIB Edahabia" style={{ height: 24, objectFit: 'contain' }} />
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-gray-500)', fontWeight: 400 }}>Paiement sécurisé en ligne (les frais de livraison seront réglés à la réception).</div>
                  </div>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontWeight: 600, border: `1px solid ${form.payment_method === 'yassir' ? '#6C2BD9' : 'var(--color-gray-200)'}`, borderRadius: 'var(--radius-md)', padding: 16, transition: 'border-color 0.2s' }}>
                  <input 
                    type="radio" 
                    name="payment_method" 
                    value="yassir" 
                    checked={form.payment_method === 'yassir'}
                    onChange={handleChange}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Yassir Cash</span>
                      <img src="/yassir-logo.png" alt="Yassir Cash" style={{ height: 40, objectFit: 'contain' }} />
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-gray-500)', fontWeight: 400 }}>Payez via votre portefeuille Yassir. Les frais de livraison seront payés à la livraison.</div>
                  </div>
                </label>
              </div>
            </div>

            {total < minOrderAmount && (
              <div style={{ padding: '10px', background: 'rgba(255,0,0,0.1)', color: 'var(--admin-danger)', borderRadius: '8px', marginBottom: '16px', fontSize: '0.9rem', textAlign: 'center', fontWeight: 'bold' }}>
                Le montant minimum de commande est de {minOrderAmount.toLocaleString('fr-DZ')} DA.<br/>
                Il vous manque {(minOrderAmount - total).toLocaleString('fr-DZ')} DA.
              </div>
            )}

            <button type="submit" className="btn btn-accent checkout-submit-btn" disabled={loading || total < minOrderAmount} id="submit-order-btn" style={{ fontSize: 'clamp(0.75rem, 3vw, 1rem)', letterSpacing: '0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {loading ? 'Traitement...' : `Confirmer la commande — ${(productsAfterDiscount + (!isB2B && form.payment_method !== 'cib' && form.payment_method !== 'yassir' ? deliveryCost : 0)).toLocaleString('fr-DZ')} DA`}
            </button>
          </form>
        </div>

        {/* Order Summary */}
        <aside className="checkout-summary">
          <h3 className="checkout-summary__title">Récapitulatif</h3>
          <div className="checkout-summary__items">
            {items.map((i) => (
              <div key={i.key} className="checkout-summary__item">
                <div className="checkout-summary__item-img">
                  {i.product.thumbnail
                    ? <img src={mediaUrl(i.product.thumbnail)} alt={i.product.name} />
                    : <div className="checkout-summary__item-placeholder" />}
                  <span className="checkout-summary__qty">{i.quantity}</span>
                </div>
                <div className="checkout-summary__item-info">
                  <p className="checkout-summary__item-name">{i.product.name}</p>
                  {i.variant && !i.collectionChoices && (
                    <p className="checkout-summary__item-variant">
                      <VariantColorSwatch variant={i.variant} />Teinte: {i.variant.name}
                    </p>
                  )}
                  {i.collectionChoices?.length > 0 && (
                    <p className="checkout-summary__item-variant checkout-summary__item-variant--choices">
                      {i.collectionChoices.map((variant) => <VariantColorSwatch key={variant.id} variant={variant} />)}
                    </p>
                  )}
                </div>
                <p className="checkout-summary__item-price">{(i.price * i.quantity).toLocaleString('fr-DZ')} DA</p>
              </div>
            ))}
          </div>
          <div className="checkout-summary__totals">
            <div className="checkout-summary__row">
              <span>Sous-total</span>
              <span>{total.toLocaleString('fr-DZ')} DA</span>
            </div>
            {isDjezzyCampus && djezzyDiscount > 0 ? (
              <div className="checkout-summary__row" style={{ color: '#358987', fontWeight: 700 }}>
                <span>STUDENT CAMPUCE (-10% produits)</span>
                <span>-{djezzyDiscount.toLocaleString('fr-DZ')} DA</span>
              </div>
            ) : coupon && (
              <div className="checkout-summary__row" style={{ color: 'var(--color-primary)' }}>
                <span>Code: {coupon.code}</span>
                <span>-{coupon.discount_amount.toLocaleString('fr-DZ')} DA</span>
              </div>
            )}
            {!isB2B && (
              <div className="checkout-summary__row">
                <span>Livraison {form.wilaya ? `(${form.wilaya})` : ''}</span>
                <span className="checkout-summary__shipping">{deliveryCost > 0 ? `${deliveryCost.toLocaleString('fr-DZ')} DA` : 'Calculée à la commande'}</span>
              </div>
            )}
            <div className="checkout-summary__row checkout-summary__row--total" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', marginBottom: (form.payment_method === 'cib' || form.payment_method === 'yassir') ? 8 : 0 }}>
                <span>{isB2B ? 'Total des produits' : `Total estimé ${(form.payment_method === 'cib' || form.payment_method === 'yassir') ? '(en ligne)' : ''}`}</span>
                <span>{(productsAfterDiscount + (!isB2B && form.payment_method !== 'cib' && form.payment_method !== 'yassir' ? deliveryCost : 0)).toLocaleString('fr-DZ')} DA</span>
              </div>
              {!isB2B && (form.payment_method === 'cib' || form.payment_method === 'yassir') && deliveryCost > 0 && (
                <div style={{ fontSize: '0.85rem', color: '#cc0000', fontWeight: 'bold', width: '100%', textAlign: 'right' }}>
                  + {deliveryCost.toLocaleString('fr-DZ')} DA à régler au livreur
                </div>
              )}
            </div>
          </div>
          <Link to="/cart" className="checkout-summary__edit" id="edit-cart-link">Modifier le panier</Link>
        </aside>
        </div>
      </div>
    </main>
  )
}
