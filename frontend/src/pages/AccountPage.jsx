import { useState, useEffect } from 'react'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { useWishlistStore } from '../store/wishlistStore'
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google'
import { CheckCircle, AlertCircle, LogIn, UserPlus, Building2, Eye, EyeOff, Upload, Package, ChevronRight, MapPin, Heart, Gift, Settings } from 'lucide-react'
import { checkDjezzyCampus } from '../api/auth'
import client from '../api/client'
import AccountLayout from './AccountLayout'
import B2BAccountDashboard from '../components/B2BAccountDashboard'
import './AccountPage.css'

const GOOGLE_CLIENT_ID = "746718168962-ff9ui2vodk8emeioidd6ka5ai1p9qjos.apps.googleusercontent.com"
const FACEBOOK_APP_ID = "FACEBOOK_APP_ID_PLACEHOLDER"

export default function AccountPage() {
  const { user, login, register, registerB2B, socialLoginAction, isLoading, error, logout, refreshUser } = useAuthStore()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const campusParam = searchParams.get('campus') === '1'
  const initialTab = tabParam === 'register' || tabParam === 'b2b' ? tabParam : 'login'
  const [activeTab, setActiveTab] = useState(initialTab)
  const { items: wishlistItems } = useWishlistStore()
  const isB2B = user?.profile?.is_b2b && !user?.profile?.is_b2b_pending

  const [loginForm, setLoginForm] = useState({ username: '', password: '' })
  const [registerForm, setRegisterForm] = useState({
    first_name: '', last_name: '', username: '', email: '', phone: '', password: '', password2: '', is_djezzy_campus: campusParam
  })

  useEffect(() => {
    if (tabParam === 'register' || tabParam === 'b2b' || tabParam === 'login') {
      setActiveTab(tabParam)
    }
    if (campusParam) {
      setRegisterForm(prev => (prev.is_djezzy_campus ? prev : { ...prev, is_djezzy_campus: true }))
    }
  }, [tabParam, campusParam])
  const [djezzyCheck, setDjezzyCheck] = useState({ status: null, message: '' })
  const [b2bForm, setB2bForm] = useState({
    company_name: '', nrc: '', username: '', email: '', phone: '', password: '', password2: '', nrc_file: null
  })
  const [showLoginPwd, setShowLoginPwd] = useState(false)
  const [showRegPwd, setShowRegPwd] = useState(false)
  const [showB2bPwd, setShowB2bPwd] = useState(false)

  // KPI stats
  const [kpi, setKpi] = useState({ ordersCount: null, lastOrder: null })
  useEffect(() => {
    if (user) {
      refreshUser()
    }
    if (user && !isB2B) {
      client.get('/orders/').then(res => {
        const orders = Array.isArray(res.data) ? res.data : (res.data.results || [])
        const last = orders[0]
        setKpi({
          ordersCount: orders.length,
          lastOrder: last ? { date: last.created_at, status: last.status } : null
        })
      }).catch(() => {})
    }
  }, [user?.id, isB2B])

  if (isB2B) {
    return (
      <AccountLayout>
        <B2BAccountDashboard user={user} wishlistCount={wishlistItems.length} />
      </AccountLayout>
    )
  }

  if (user) {
    return (
      <AccountLayout>
        <div className="account-welcome-banner">
          <div className="banner-text">
            <h1>Bienvenue, {user.first_name || user.username} 👋</h1>
            <p>Gérez vos commandes, adresses et préférences depuis votre espace personnel.</p>
            {user.profile?.is_djezzy_campus ? (
              <div className="account-campus-notice account-campus-notice--active">
                <CheckCircle size={16} />
                <span>
                  Avantage <strong style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</strong> actif : <strong>-10%</strong> automatiques sur le total des produits (hors livraison), sur tous les modes de paiement.
                </span>
              </div>
            ) : (
              <div className="account-campus-notice">
                Inscrit(e) à <strong style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</strong> ?{' '}
                <Link to="/compte/parametres" className="account-campus-notice__link">
                  Vérifier votre numéro pour profiter de -10%
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* KPI Bar */}
        <div className="account-kpi-bar">
          <div className="account-kpi-item">
            <span className="account-kpi-value">
              {kpi.ordersCount === null ? '…' : kpi.ordersCount}
            </span>
            <span className="account-kpi-label">Commandes</span>
          </div>
          <div className="account-kpi-item">
            <span className="account-kpi-value" style={{ color: 'var(--color-accent)' }}>
              {user.profile?.loyalty_points ?? '—'}
            </span>
            <span className="account-kpi-label">Points fidélité</span>
          </div>
          <div className="account-kpi-item">
            <span className="account-kpi-value">{wishlistItems.length}</span>
            <span className="account-kpi-label">Favoris</span>
          </div>
          <div className="account-kpi-item">
            <span className="account-kpi-value" style={{ fontSize: '0.95rem' }}>
              {kpi.lastOrder ? new Date(kpi.lastOrder.date).toLocaleDateString('fr-DZ', { day:'2-digit', month:'short' }) : '—'}
            </span>
            <span className="account-kpi-label">Dernière cmd</span>
          </div>
        </div>

        <div className="account-overview-section">
          <h2 className="section-title">Aperçu de votre compte</h2>
          <div className="account-dashboard__cards">
            <Link to="/compte/commandes" className="account-card premium-card" id="account-orders">
              <div className="card-icon-wrapper"><Package size={22} /></div>
              <div className="card-info">
                <h3>Mes Commandes</h3>
                <p>{kpi.ordersCount !== null ? `${kpi.ordersCount} commande${kpi.ordersCount !== 1 ? 's' : ''} passée${kpi.ordersCount !== 1 ? 's' : ''}` : "Consulter l'historique"}</p>
              </div>
              <ChevronRight size={18} className="card-chevron" />
            </Link>
            <Link to="/compte/adresses" className="account-card premium-card">
              <div className="card-icon-wrapper"><MapPin size={22} /></div>
              <div className="card-info"><h3>Mes Adresses</h3><p>Gérer vos adresses de livraison</p></div>
              <ChevronRight size={18} className="card-chevron" />
            </Link>
            <Link to="/compte/favoris" className="account-card premium-card">
              <div className="card-icon-wrapper"><Heart size={22} /></div>
              <div className="card-info">
                <h3>Mes Favoris</h3>
                <p>{wishlistItems.length > 0 ? `${wishlistItems.length} produit${wishlistItems.length > 1 ? 's' : ''} sauvegardé${wishlistItems.length > 1 ? 's' : ''}` : "Aucun favori pour l'instant"}</p>
              </div>
              <ChevronRight size={18} className="card-chevron" />
            </Link>
            <Link to="/compte/fidelite" className="account-card premium-card">
              <div className="card-icon-wrapper"><Gift size={22} /></div>
              <div className="card-info">
                <h3>Fidélité &amp; Portefeuille</h3>
                <p>{user.profile?.loyalty_points ? `${user.profile.loyalty_points} points cumulés` : "Consulter vos points et bons d'achat"}</p>
              </div>
              <ChevronRight size={18} className="card-chevron" />
            </Link>
            <Link to="/compte/parametres" className="account-card premium-card">
              <div className="card-icon-wrapper"><Settings size={22} /></div>
              <div className="card-info"><h3>Paramètres</h3><p>Modifier vos informations personnelles</p></div>
              <ChevronRight size={18} className="card-chevron" />
            </Link>
          </div>
        </div>
      </AccountLayout>
    )
  }

  const redirectAfterLogin = (result) => {
    if (result.code === 'b2b_pending') {
      navigate('/compte/en-attente', { replace: true })
      return
    }
    if (!result.success || result.mfa_required) return
    const profile = useAuthStore.getState().user?.profile
    const destination = profile?.is_b2b && !profile?.is_b2b_pending ? '/' : '/compte'
    navigate(destination, { replace: true })
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    const res = await login(loginForm.username, loginForm.password)
    redirectAfterLogin(res)
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    if (registerForm.password !== registerForm.password2) {
      alert('Les mots de passe ne correspondent pas.')
      return
    }
    const res = await register(registerForm)
    if (res.success) navigate('/compte')
  }

  const handleCheckDjezzyPhone = async () => {
    if (!registerForm.phone.trim()) {
      setDjezzyCheck({ status: 'error', message: 'Veuillez saisir votre numéro de téléphone.' })
      return
    }
    setDjezzyCheck({ status: 'checking', message: 'Vérification STUDENT CAMPUCE en cours...' })
    try {
      const res = await checkDjezzyCampus(registerForm.phone.trim())
      if (res.data.already_registered) {
        setDjezzyCheck({ status: 'error', message: 'Un compte STUDENT CAMPUCE est déjà associé à ce numéro.' })
      } else if (res.data.eligible) {
        setDjezzyCheck({ status: 'eligible', message: 'Numéro STUDENT CAMPUCE vérifié ! Vous bénéficierez de -10% sur tous vos produits.' })
      } else {
        setDjezzyCheck({ status: 'ineligible', message: "Ce numéro n'est pas inscrit au programme STUDENT CAMPUCE." })
      }
    } catch (err) {
      const status = err?.response?.status
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        (status
          ? `Erreur serveur (${status}) lors de la vérification du numéro.`
          : 'Impossible de joindre le serveur pour vérifier ce numéro.')
      setDjezzyCheck({ status: 'error', message: msg })
    }
  }

  const handleRegisterB2B = async (e) => {
    e.preventDefault()
    if (b2bForm.password !== b2bForm.password2) {
      alert('Les mots de passe ne correspondent pas.')
      return
    }
    if (!b2bForm.nrc_file) {
      alert('Veuillez fournir une copie de votre registre de commerce.')
      return
    }

    const formData = new FormData()
    Object.keys(b2bForm).forEach(key => {
      if (b2bForm[key] !== null) {
        formData.append(key, b2bForm[key])
      }
    })

    const res = await registerB2B(formData)
    if (res.success) navigate('/compte/en-attente', { replace: true })
  }

  const handleGoogleSuccess = async (credentialResponse) => {
    const res = await socialLoginAction('google', credentialResponse.credential)
    redirectAfterLogin(res)
  }

  const handleFacebookCallback = async (response) => {
    if (response.accessToken) {
      const res = await socialLoginAction('facebook', response.accessToken)
      redirectAfterLogin(res)
    }
  }

  const SocialButtons = () => (
    <div className="auth-social-wrap">
      <div className="auth-divider">
        <span>Ou continuer avec</span>
      </div>
      <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
        <div className="auth-google-btn-wrap">
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => alert('Échec de la connexion Google')}
            useOneTap
            shape="pill"
          />
        </div>
      </GoogleOAuthProvider>
      {/* FacebookLogin removed temporarily for debugging React 19 compatibility */}
    </div>
  )

  const authMeta = {
    login: {
      eyebrow: 'Espace Client Piové',
      title: 'Bon retour parmi nous',
      subtitle: 'Connectez-vous avec votre nom d’utilisateur, email ou numéro de téléphone.',
    },
    register: {
      eyebrow: 'Nouveau Compte Client',
      title: 'Créer votre compte',
      subtitle: (
        <>
          Suivez vos commandes, cumulez des points fidélité et profitez des avantages{' '}
          <strong style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</strong>.
        </>
      ),
    },
    b2b: {
      eyebrow: 'Portail Professionnel',
      title: 'Rejoindre l’Espace B2B',
      subtitle: 'Accédez aux tarifs grossistes et commandez par boîte ou carton après validation de votre dossier.',
    },
  }[activeTab]

  return (
    <main className="account-page account-auth-page page-enter">
      <div className="container auth-shell">
        <header className="auth-header">
          <span className={`auth-eyebrow ${activeTab === 'b2b' ? 'auth-eyebrow--b2b' : ''}`}>
            {authMeta.eyebrow}
          </span>
          <h1 className="auth-title">{authMeta.title}</h1>
          <p className="auth-subtitle">{authMeta.subtitle}</p>
        </header>

        {/* Tabs */}
        <div className="auth-tabs-row" role="tablist">
          <button
            type="button"
            className={`auth-tab-pill ${activeTab === 'login' ? 'active' : ''}`}
            onClick={() => setActiveTab('login')}
            id="tab-login"
          >
            <LogIn size={15} />
            <span>Connexion</span>
          </button>
          <button
            type="button"
            className={`auth-tab-pill ${activeTab === 'register' ? 'active' : ''}`}
            onClick={() => setActiveTab('register')}
            id="tab-register"
          >
            <UserPlus size={15} />
            <span>Inscription Client</span>
          </button>
          <button
            type="button"
            className={`auth-tab-pill ${activeTab === 'b2b' ? 'active' : ''}`}
            onClick={() => setActiveTab('b2b')}
            id="tab-b2b"
          >
            <Building2 size={15} />
            <span>Espace B2B</span>
          </button>
        </div>

        {error && <div className="auth-error">{error}</div>}

        {/* LOGIN */}
        {activeTab === 'login' && (
          <div className="auth-single-wrap">
            <form className="auth-form-card" onSubmit={handleLogin} id="form-login">
              <div className="form-group">
                <label className="form-label" htmlFor="login_username">Nom d'utilisateur, Email ou Téléphone</label>
                <input
                  className="form-input"
                  id="login_username"
                  value={loginForm.username}
                  onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                  placeholder="Nom d'utilisateur, email ou 07XXXXXXXX"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="login_password">Mot de passe</label>
                <div className="auth-password-wrap">
                  <input
                    className="form-input"
                    type={showLoginPwd ? 'text' : 'password'}
                    id="login_password"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    placeholder="Votre mot de passe"
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowLoginPwd(v => !v)}
                    aria-label="Afficher ou masquer le mot de passe"
                  >
                    {showLoginPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
              <button type="submit" className="btn btn-black auth-submit" disabled={isLoading} id="btn-login">
                {isLoading ? 'Connexion...' : 'Se connecter'}
              </button>
              <div className="auth-switch-hint">
                Vous êtes un professionnel ?{' '}
                <button type="button" className="auth-switch-link" onClick={() => setActiveTab('b2b')}>
                  Rejoignez l'Espace B2B
                </button>
              </div>
              {SocialButtons()}
            </form>
          </div>
        )}

        {/* INSCRIPTION CLIENT (B2C) */}
        {activeTab === 'register' && (
          <div className="auth-single-wrap">
            <form className="auth-form-card auth-form-card--wide" onSubmit={handleRegister} id="form-register">
              <div className="auth-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="first_name">Prénom *</label>
                  <input className="form-input" id="first_name" value={registerForm.first_name} onChange={(e) => setRegisterForm({ ...registerForm, first_name: e.target.value })} placeholder="Votre prénom" required />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="last_name">Nom *</label>
                  <input className="form-input" id="last_name" value={registerForm.last_name} onChange={(e) => setRegisterForm({ ...registerForm, last_name: e.target.value })} placeholder="Votre nom" required />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="username">Nom d'utilisateur *</label>
                <input className="form-input" id="username" value={registerForm.username} onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })} placeholder="Ex: amira_ben" required />
              </div>

              <div className="auth-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="email">Email *</label>
                  <input className="form-input" type="email" id="email" value={registerForm.email} onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })} placeholder="exemple@email.com" required />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="phone">Téléphone *</label>
                  <input
                    className="form-input"
                    id="phone"
                    value={registerForm.phone}
                    onChange={(e) => {
                      setRegisterForm({ ...registerForm, phone: e.target.value })
                      if (djezzyCheck.status) setDjezzyCheck({ status: null, message: '' })
                    }}
                    placeholder="07XXXXXXXX"
                    required
                  />
                </div>
              </div>

              <div className={`auth-campus-card ${registerForm.is_djezzy_campus ? 'is-checked' : ''}`}>
                <label className="auth-campus-label" htmlFor="is_djezzy_campus">
                  <input
                    type="checkbox"
                    id="is_djezzy_campus"
                    checked={registerForm.is_djezzy_campus}
                    onChange={(e) => {
                      setRegisterForm({ ...registerForm, is_djezzy_campus: e.target.checked })
                      if (!e.target.checked) setDjezzyCheck({ status: null, message: '' })
                    }}
                  />
                  <div className="auth-campus-copy">
                    <div className="auth-campus-head">
                      <img src="/logos/logo-campuce.svg" alt="STUDENT CAMPUCE" className="auth-campus-logo" />
                      <span className="auth-campus-badge">-10% produits</span>
                    </div>
                    <p>
                      Je suis inscrit(e) à <strong className="auth-campus-brand">STUDENT CAMPUCE</strong> (-10% sur le total des produits, hors livraison, sur tous les modes de paiement).
                    </p>
                  </div>
                </label>

                {registerForm.is_djezzy_campus && (
                  <div className="auth-campus-actions">
                    <button
                      type="button"
                      className="auth-campus-verify-btn"
                      onClick={handleCheckDjezzyPhone}
                      disabled={djezzyCheck.status === 'checking'}
                    >
                      {djezzyCheck.status === 'checking' ? 'Vérification...' : 'Vérifier mon numéro STUDENT CAMPUCE'}
                    </button>
                    {djezzyCheck.message && (
                      <div className={`auth-campus-status ${djezzyCheck.status === 'eligible' ? 'is-ok' : 'is-err'}`}>
                        {djezzyCheck.status === 'eligible' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
                        <span>{djezzyCheck.message}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="auth-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="password">Mot de passe *</label>
                  <div className="auth-password-wrap">
                    <input
                      className="form-input"
                      type={showRegPwd ? 'text' : 'password'}
                      id="password"
                      value={registerForm.password}
                      onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                      placeholder="Minimum 6 caractères"
                      required
                    />
                    <button
                      type="button"
                      className="auth-password-toggle"
                      onClick={() => setShowRegPwd(v => !v)}
                      aria-label="Afficher ou masquer le mot de passe"
                    >
                      {showRegPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="password2">Confirmer *</label>
                  <input
                    className="form-input"
                    type={showRegPwd ? 'text' : 'password'}
                    id="password2"
                    value={registerForm.password2}
                    onChange={(e) => setRegisterForm({ ...registerForm, password2: e.target.value })}
                    placeholder="Confirmer le mot de passe"
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-black auth-submit" disabled={isLoading} id="btn-register">
                {isLoading ? 'Inscription...' : "S'inscrire"}
              </button>
              {SocialButtons()}
            </form>
          </div>
        )}

        {/* INSCRIPTION B2B */}
        {activeTab === 'b2b' && (
          <div className="auth-single-wrap">
            <form className="auth-form-card auth-form-card--wide" onSubmit={handleRegisterB2B} id="form-b2b">
              <div className="auth-b2b-perks">
                <span>Tarifs grossistes</span>
                <span>•</span>
                <span>Boîte &amp; Carton</span>
                <span>•</span>
                <span>Validation rapide</span>
              </div>

              <div className="auth-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="company_name">Nom de l'entreprise *</label>
                  <input className="form-input" id="company_name" value={b2bForm.company_name} onChange={(e) => setB2bForm({ ...b2bForm, company_name: e.target.value })} placeholder="Ex: Parfumerie Élégance" required />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="nrc">Registre de Commerce (RC) *</label>
                  <input className="form-input" id="nrc" value={b2bForm.nrc} onChange={(e) => setB2bForm({ ...b2bForm, nrc: e.target.value })} placeholder="N° RC" required />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="b2b_username">Nom d'utilisateur *</label>
                <input className="form-input" id="b2b_username" value={b2bForm.username} onChange={(e) => setB2bForm({ ...b2bForm, username: e.target.value })} placeholder="Identifiant de connexion" required />
              </div>

              <div className="auth-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="b2b_email">Email professionnel *</label>
                  <input className="form-input" type="email" id="b2b_email" value={b2bForm.email} onChange={(e) => setB2bForm({ ...b2bForm, email: e.target.value })} placeholder="contact@entreprise.dz" required />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="b2b_phone">Téléphone *</label>
                  <input className="form-input" id="b2b_phone" value={b2bForm.phone} onChange={(e) => setB2bForm({ ...b2bForm, phone: e.target.value })} placeholder="05XX XX XX XX" required />
                </div>
              </div>

              <div className="auth-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="b2b_password">Mot de passe *</label>
                  <div className="auth-password-wrap">
                    <input
                      className="form-input"
                      type={showB2bPwd ? 'text' : 'password'}
                      id="b2b_password"
                      value={b2bForm.password}
                      onChange={(e) => setB2bForm({ ...b2bForm, password: e.target.value })}
                      placeholder="Minimum 6 caractères"
                      required
                    />
                    <button
                      type="button"
                      className="auth-password-toggle"
                      onClick={() => setShowB2bPwd(v => !v)}
                      aria-label="Afficher ou masquer le mot de passe"
                    >
                      {showB2bPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="b2b_password2">Confirmer *</label>
                  <input
                    className="form-input"
                    type={showB2bPwd ? 'text' : 'password'}
                    id="b2b_password2"
                    value={b2bForm.password2}
                    onChange={(e) => setB2bForm({ ...b2bForm, password2: e.target.value })}
                    placeholder="Confirmer le mot de passe"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="b2b_nrc_file">Copie du Registre de Commerce (Image/PDF) *</label>
                <label className={`auth-file-drop ${b2bForm.nrc_file ? 'has-file' : ''}`} htmlFor="b2b_nrc_file">
                  <Upload size={18} />
                  <span>
                    {b2bForm.nrc_file ? b2bForm.nrc_file.name : 'Téléverser votre Registre de Commerce (PDF, JPG, PNG)'}
                  </span>
                  <input
                    type="file"
                    id="b2b_nrc_file"
                    accept=".pdf,image/*"
                    onChange={(e) => setB2bForm({ ...b2bForm, nrc_file: e.target.files[0] })}
                    required
                    className="auth-file-input-hidden"
                  />
                </label>
              </div>

              <button type="submit" className="btn btn-black auth-submit" disabled={isLoading} id="btn-register-b2b">
                {isLoading ? 'Envoi...' : "Demander un compte Pro"}
              </button>
              <div className="auth-switch-hint">
                Vous avez déjà un compte Pro ?{' '}
                <button type="button" className="auth-switch-link" onClick={() => setActiveTab('login')}>
                  Connectez-vous
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  )
}
