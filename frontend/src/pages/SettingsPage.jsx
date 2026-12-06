import { useState, useEffect } from 'react'
import { useAuthStore } from '../store/authStore'
import { verifyDjezzyCampus } from '../api/auth'
import client from '../api/client'
import { Settings, Save, Lock, CheckCircle } from 'lucide-react'
import './AccountPage.css'

export default function SettingsPage() {
  const { user, setUser } = useAuthStore()

  const [profileForm, setProfileForm] = useState({ first_name: '', last_name: '', email: '', phone: '' })
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileSuccess, setProfileSuccess] = useState(false)
  const [profileError, setProfileError] = useState('')

  const [djezzyPhone, setDjezzyPhone] = useState('')
  const [djezzyLoading, setDjezzyLoading] = useState(false)
  const [djezzySuccess, setDjezzySuccess] = useState('')
  const [djezzyError, setDjezzyError] = useState('')

  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordSuccess, setPasswordSuccess] = useState(false)
  const [passwordError, setPasswordError] = useState('')

  useEffect(() => {
    if (user) {
      const phone = user.profile?.phone || ''
      setProfileForm({ first_name: user.first_name || '', last_name: user.last_name || '', email: user.email || '', phone })
      setDjezzyPhone(phone)
    }
  }, [user])

  if (!user) return null

  const handleProfileSubmit = async (e) => {
    e.preventDefault()
    setProfileLoading(true); setProfileError(''); setProfileSuccess(false)
    try {
      const res = await client.patch('/auth/profile/', {
        first_name: profileForm.first_name,
        last_name: profileForm.last_name,
        email: profileForm.email,
        profile: { phone: profileForm.phone },
      })
      setUser({ ...user, ...res.data })
      setProfileSuccess(true)
      setTimeout(() => setProfileSuccess(false), 3000)
    } catch (err) {
      setProfileError(err.response?.data?.error || "Erreur lors de la mise à jour.")
    } finally { setProfileLoading(false) }
  }

  const handleDjezzyVerify = async (e) => {
    e.preventDefault()
    setDjezzyLoading(true); setDjezzyError(''); setDjezzySuccess('')
    try {
      const res = await verifyDjezzyCampus(djezzyPhone.trim())
      setUser(res.data.user)
      setDjezzySuccess('Votre compte STUDENT CAMPUCE (-10%) est maintenant activé !')
    } catch (err) {
      const status = err.response?.status
      setDjezzyError(
        err.response?.data?.error ||
        err.response?.data?.detail ||
        (status
          ? `Erreur serveur (${status}) lors de la vérification STUDENT CAMPUCE.`
          : 'Impossible de joindre le serveur STUDENT CAMPUCE.')
      )
    } finally { setDjezzyLoading(false) }
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError("Les mots de passe ne correspondent pas."); return
    }
    setPasswordLoading(true); setPasswordError(''); setPasswordSuccess(false)
    try {
      await client.post('/auth/password/change/', passwordForm)
      setPasswordSuccess(true)
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' })
      setTimeout(() => setPasswordSuccess(false), 3000)
    } catch (err) {
      setPasswordError(err.response?.data?.error || "Erreur lors du changement.")
    } finally { setPasswordLoading(false) }
  }

  return (
    <div className="page-enter settings-page">
      <h1 className="settings-title">
        <Settings size={22} /> Paramètres
      </h1>

      {/* Informations personnelles */}
      <div className="settings-card">
        <h2 className="settings-card__title">Informations personnelles</h2>
        {profileError && <div className="settings-alert settings-alert--error">{profileError}</div>}
        {profileSuccess && <div className="settings-alert settings-alert--success">Profil mis à jour ✓</div>}
        <form onSubmit={handleProfileSubmit} className="settings-form">
          <div className="settings-name-grid">
            <div>
              <label className="settings-label">Prénom</label>
              <input className="settings-input" type="text" value={profileForm.first_name}
                onChange={e => setProfileForm({...profileForm, first_name: e.target.value})} />
            </div>
            <div>
              <label className="settings-label">Nom</label>
              <input className="settings-input" type="text" value={profileForm.last_name}
                onChange={e => setProfileForm({...profileForm, last_name: e.target.value})} />
            </div>
          </div>
          <div>
            <label className="settings-label">Email</label>
            <input className="settings-input" type="email" value={profileForm.email}
              onChange={e => setProfileForm({...profileForm, email: e.target.value})} />
          </div>
          <div>
            <label className="settings-label">Téléphone</label>
            <input className="settings-input" type="text" value={profileForm.phone}
              onChange={e => setProfileForm({...profileForm, phone: e.target.value})} placeholder="07XXXXXXXX" />
          </div>
          <button type="submit" disabled={profileLoading}
            className={`settings-btn settings-btn--primary`}>
            <Save size={18} /> {profileLoading ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </form>
      </div>

      {/* Programme STUDENT CAMPUCE */}
      {!user.profile?.is_b2b && (
        <div className="settings-card">
          <h2 className="settings-card__title">
            Programme <span style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</span> (-10%)
          </h2>
          {user.profile?.is_djezzy_campus ? (
            <div className="settings-alert settings-alert--success" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle size={18} />
              <span>
                Statut actif sur le numéro <strong>{user.profile.djezzy_msisdn || user.profile.phone}</strong> — Vous bénéficiez de -10% sur tous vos produits (hors livraison) quel que soit votre mode de paiement.
              </span>
            </div>
          ) : (
            <>
              <p style={{ fontSize: '0.88rem', color: 'var(--color-gray-600)', marginBottom: 14 }}>
                Saisissez votre numéro de téléphone inscrit à <strong style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</strong> pour activer automatiquement votre réduction de 10% sur les produits.
              </p>
              {djezzyError && <div className="settings-alert settings-alert--error">{djezzyError}</div>}
              {djezzySuccess && <div className="settings-alert settings-alert--success">{djezzySuccess}</div>}
              <form onSubmit={handleDjezzyVerify} className="settings-form">
                <div>
                  <label className="settings-label">
                    Numéro <span style={{ color: '#358987', fontWeight: 700 }}>STUDENT CAMPUCE</span>
                  </label>
                  <input
                    className="settings-input"
                    type="text"
                    required
                    value={djezzyPhone}
                    onChange={e => setDjezzyPhone(e.target.value)}
                    placeholder="07XXXXXXXX"
                  />
                </div>
                <button type="submit" disabled={djezzyLoading} className="settings-btn settings-btn--primary">
                  {djezzyLoading ? 'Vérification...' : 'Vérifier et activer STUDENT CAMPUCE'}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Changer le mot de passe */}
      <div className="settings-card">
        <h2 className="settings-card__title">Changer le mot de passe</h2>
        {passwordError && <div className="settings-alert settings-alert--error">{passwordError}</div>}
        {passwordSuccess && <div className="settings-alert settings-alert--success">Mot de passe modifié ✓</div>}
        <form onSubmit={handlePasswordSubmit} className="settings-form">
          <div>
            <label className="settings-label">Mot de passe actuel</label>
            <input className="settings-input" type="password" required
              value={passwordForm.current_password}
              onChange={e => setPasswordForm({...passwordForm, current_password: e.target.value})} />
          </div>
          <div>
            <label className="settings-label">Nouveau mot de passe</label>
            <input className="settings-input" type="password" required minLength={6}
              value={passwordForm.new_password}
              onChange={e => setPasswordForm({...passwordForm, new_password: e.target.value})} />
          </div>
          <div>
            <label className="settings-label">Confirmer le nouveau mot de passe</label>
            <input className="settings-input" type="password" required minLength={6}
              value={passwordForm.confirm_password}
              onChange={e => setPasswordForm({...passwordForm, confirm_password: e.target.value})} />
          </div>
          <button type="submit" disabled={passwordLoading}
            className="settings-btn settings-btn--secondary">
            <Lock size={18} /> {passwordLoading ? 'Modification...' : 'Modifier le mot de passe'}
          </button>
        </form>
      </div>
    </div>
  )
}
