import { useState, useEffect } from 'react'
import {
  Settings, Truck, Gift, BarChart3, Music2, GraduationCap,
  Save, CheckCircle2, XCircle, Loader2, PlugZap, FlaskConical, Globe,
} from 'lucide-react'
import adminClient from '../../api/adminClient'

export default function AdminSettings() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [djezzyTestPhone, setDjezzyTestPhone] = useState('0784617942')
  const [djezzyTestResult, setDjezzyTestResult] = useState(null)
  const [djezzyTesting, setDjezzyTesting] = useState(false)
  const [form, setForm] = useState({
    free_shipping_threshold: 0,
    new_account_discount_enabled: false,
    new_account_discount_percent: 10,
    meta_pixel_id: '',
    tiktok_pixel_id: '',
    djezzy_mock_mode: false,
    djezzy_mock_eligible_numbers: '0784617942,0780226568',
    djezzy_env: 'production',
    djezzy_base_url: '',
    djezzy_client_id: '',
    djezzy_client_secret: '',
    djezzy_username: '',
    djezzy_password: '',
    djezzy_program_name: 'Piove',
    djezzy_discount_percent: 10,
    djezzy_proxy_url: '',
    djezzy_source_ip: '157.90.66.76',
    djezzy_verify_ssl: true,
    djezzy_has_client_secret: false,
    djezzy_has_password: false,
  })

  useEffect(() => {
    adminClient.get('/admin/settings/')
      .then(res => {
        setForm({
          free_shipping_threshold: res.data.free_shipping_threshold ?? 0,
          new_account_discount_enabled: res.data.new_account_discount_enabled ?? false,
          new_account_discount_percent: res.data.new_account_discount_percent ?? 10,
          meta_pixel_id: res.data.meta_pixel_id ?? '',
          tiktok_pixel_id: res.data.tiktok_pixel_id ?? '',
          djezzy_mock_mode: res.data.djezzy_mock_mode ?? false,
          djezzy_mock_eligible_numbers: res.data.djezzy_mock_eligible_numbers ?? '0784617942,0780226568',
          djezzy_env: res.data.djezzy_env ?? 'production',
          djezzy_base_url: res.data.djezzy_base_url ?? '',
          djezzy_client_id: res.data.djezzy_client_id ?? '',
          djezzy_client_secret: '',
          djezzy_username: res.data.djezzy_username ?? '',
          djezzy_password: '',
          djezzy_program_name: res.data.djezzy_program_name ?? 'Piove',
          djezzy_discount_percent: res.data.djezzy_discount_percent ?? 10,
          djezzy_proxy_url: res.data.djezzy_proxy_url ?? '',
          djezzy_source_ip: res.data.djezzy_source_ip ?? '157.90.66.76',
          djezzy_verify_ssl: res.data.djezzy_verify_ssl ?? true,
          djezzy_has_client_secret: Boolean(res.data.djezzy_has_client_secret),
          djezzy_has_password: Boolean(res.data.djezzy_has_password),
        })
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    setSaving(true)
    setSuccess(false)
    try {
      const payload = { ...form }
      delete payload.djezzy_has_client_secret
      delete payload.djezzy_has_password
      if (!payload.djezzy_client_secret) delete payload.djezzy_client_secret
      if (!payload.djezzy_password) delete payload.djezzy_password
      await adminClient.post('/admin/settings/', payload)
      setForm(f => ({
        ...f,
        djezzy_has_client_secret: f.djezzy_has_client_secret || Boolean(f.djezzy_client_secret),
        djezzy_has_password: f.djezzy_has_password || Boolean(f.djezzy_password),
        djezzy_client_secret: '',
        djezzy_password: '',
      }))
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      alert('Erreur lors de la sauvegarde.')
    } finally {
      setSaving(false)
    }
  }

  const handleTestDjezzy = async () => {
    setDjezzyTesting(true)
    setDjezzyTestResult(null)
    try {
      const res = await adminClient.post('/admin/djezzy/test/', { phone: djezzyTestPhone })
      setDjezzyTestResult(res.data)
    } catch (err) {
      setDjezzyTestResult({ success: false, message: err?.response?.data?.error || 'Erreur lors du test.' })
    } finally {
      setDjezzyTesting(false)
    }
  }

  if (loading) return <div className="admin-loading">Chargement...</div>

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="admin-page-header">
        <h1 className="admin-page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Settings size={22} color="#cc0000" />
          <span>Paramètres du Site</span>
        </h1>
      </div>

      {/* Free Shipping */}
      <div className="admin-card" style={{ marginBottom: 24 }}>
        <div className="admin-card-header">
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Truck size={18} color="#cc0000" />
            <span>Livraison Gratuite</span>
          </h2>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--admin-text-muted)', marginBottom: 16 }}>
            Définissez un montant minimum de commande à partir duquel la livraison est offerte.
            Mettez <strong>0</strong> pour désactiver.
          </p>
          <div className="form-group" style={{ maxWidth: 300 }}>
            <label className="form-label">Montant minimum (DA)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="number"
                min="0"
                step="100"
                className="form-input"
                value={form.free_shipping_threshold}
                onChange={e => setForm(f => ({ ...f, free_shipping_threshold: e.target.value }))}
              />
              <span style={{ color: 'var(--admin-text-muted)', whiteSpace: 'nowrap' }}>DA</span>
            </div>
            <p style={{ fontSize: '0.78rem', color: form.free_shipping_threshold > 0 ? 'var(--admin-success)' : 'var(--admin-text-muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              {form.free_shipping_threshold > 0 ? (
                <><CheckCircle2 size={14} /> Livraison gratuite à partir de {Number(form.free_shipping_threshold).toLocaleString('fr-DZ')} DA</>
              ) : (
                <><XCircle size={14} /> Livraison gratuite désactivée</>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* New Account Discount */}
      <div className="admin-card" style={{ marginBottom: 24 }}>
        <div className="admin-card-header">
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Gift size={18} color="#cc0000" />
            <span>Remise Nouvelle Inscription</span>
          </h2>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--admin-text-muted)', marginBottom: 20 }}>
            Offrez automatiquement un coupon de réduction aux nouveaux clients qui créent un compte.
          </p>

          {/* Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
            <div className="toggle-wrap">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={form.new_account_discount_enabled}
                  onChange={e => setForm(f => ({ ...f, new_account_discount_enabled: e.target.checked }))}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <span style={{ fontWeight: 600, color: form.new_account_discount_enabled ? 'var(--admin-success)' : 'var(--admin-text-muted)' }}>
              {form.new_account_discount_enabled ? 'Activé' : 'Désactivé'}
            </span>
          </div>

          {/* Percentage */}
          <div className="form-group" style={{ maxWidth: 280, opacity: form.new_account_discount_enabled ? 1 : 0.4, transition: 'opacity 0.2s' }}>
            <label className="form-label">Pourcentage de remise (%)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                className="form-input"
                value={form.new_account_discount_percent}
                disabled={!form.new_account_discount_enabled}
                onChange={e => setForm(f => ({ ...f, new_account_discount_percent: e.target.value }))}
              />
              <span style={{ color: 'var(--admin-text-muted)' }}>%</span>
            </div>
            {form.new_account_discount_enabled && (
              <p style={{ fontSize: '0.78rem', color: 'var(--admin-success)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} /> Un coupon de {form.new_account_discount_percent}% sera généré à chaque nouvelle inscription.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Meta Pixel */}
      <div className="admin-card" style={{ marginBottom: 24 }}>
        <div className="admin-card-header">
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={18} color="#cc0000" />
            <span>Meta Pixel (Facebook)</span>
          </h2>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--admin-text-muted)', marginBottom: 16 }}>
            Entrez votre <strong>Pixel ID</strong> pour activer le suivi des conversions Facebook.
            Laissez vide pour désactiver.
          </p>
          <div className="form-group" style={{ maxWidth: 360 }}>
            <label className="form-label">Pixel ID</label>
            <input
              type="text"
              className="form-input"
              value={form.meta_pixel_id}
              onChange={e => setForm(f => ({ ...f, meta_pixel_id: e.target.value.trim() }))}
              placeholder="Ex: 2139405799887149"
              maxLength={50}
            />
            {form.meta_pixel_id ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--admin-success)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} /> Pixel actif — ID: {form.meta_pixel_id}
              </p>
            ) : (
              <p style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <XCircle size={14} /> Pixel désactivé
              </p>
            )}
          </div>
        </div>
      </div>

      {/* TikTok Pixel */}
      <div className="admin-card" style={{ marginBottom: 24 }}>
        <div className="admin-card-header">
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Music2 size={18} color="#cc0000" />
            <span>TikTok Pixel</span>
          </h2>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--admin-text-muted)', marginBottom: 16 }}>
            Entrez votre <strong>Pixel ID TikTok</strong> pour activer le suivi des conversions TikTok Ads.
            Laissez vide pour désactiver.
          </p>
          <div className="form-group" style={{ maxWidth: 360 }}>
            <label className="form-label">Pixel ID TikTok</label>
            <input
              type="text"
              className="form-input"
              value={form.tiktok_pixel_id}
              onChange={e => setForm(f => ({ ...f, tiktok_pixel_id: e.target.value.trim() }))}
              placeholder="Ex: C1234567890"
              maxLength={50}
            />
            {form.tiktok_pixel_id ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--admin-success)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} /> Pixel actif — ID: {form.tiktok_pixel_id}
              </p>
            ) : (
              <p style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <XCircle size={14} /> Pixel désactivé
              </p>
            )}
          </div>
        </div>
      </div>

      {/* STUDENT CAMPUCE Partner API */}
      <div className="admin-card" style={{ marginBottom: 24 }}>
        <div className="admin-card-header">
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: '#358987', display: 'flex', alignItems: 'center', gap: 8 }}>
            <GraduationCap size={19} color="#358987" />
            <span>STUDENT CAMPUCE (-10% Produits)</span>
          </h2>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--admin-text-muted)', marginBottom: 16 }}>
            Configurez le mode test ou les identifiants OAuth2 <strong style={{ color: '#358987' }}>STUDENT CAMPUCE</strong> (UAT / Production). Les identifiants peuvent aussi être définis dans <code>.env</code>.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
            <div className="toggle-wrap">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={form.djezzy_mock_mode}
                  onChange={e => setForm(f => ({ ...f, djezzy_mock_mode: e.target.checked }))}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <span style={{ fontWeight: 600, color: form.djezzy_mock_mode ? '#b45309' : 'var(--admin-success)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {form.djezzy_mock_mode ? (
                <><FlaskConical size={16} /> Mode Test actif (sans appel API STUDENT CAMPUCE)</>
              ) : (
                <><Globe size={16} /> Mode API STUDENT CAMPUCE réel actif</>
              )}
            </span>
          </div>

          {form.djezzy_mock_mode ? (
            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label">Numéros éligibles en mode test (séparés par virgule)</label>
              <input
                type="text"
                className="form-input"
                value={form.djezzy_mock_eligible_numbers}
                onChange={e => setForm(f => ({ ...f, djezzy_mock_eligible_numbers: e.target.value }))}
                placeholder="0784617942,0780226568"
              />
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 18 }}>
              <div className="form-group">
                <label className="form-label">Environnement</label>
                <select
                  className="form-input"
                  value={form.djezzy_env}
                  onChange={e => setForm(f => ({ ...f, djezzy_env: e.target.value }))}
                >
                  <option value="uat">UAT (https://apim.djezzy.dz/uat/)</option>
                  <option value="production">Production (https://apim.djezzy.dz/)</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Base URI personnalisée (optionnel)</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.djezzy_base_url}
                  onChange={e => setForm(f => ({ ...f, djezzy_base_url: e.target.value }))}
                  placeholder="Laisser vide pour défaut UAT/Prod"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Client ID (Consumer Key)</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.djezzy_client_id}
                  onChange={e => setForm(f => ({ ...f, djezzy_client_id: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">
                  Client Secret {form.djezzy_has_client_secret ? '(configuré ✓)' : ''}
                </label>
                <input
                  type="password"
                  className="form-input"
                  value={form.djezzy_client_secret}
                  onChange={e => setForm(f => ({ ...f, djezzy_client_secret: e.target.value }))}
                  placeholder={form.djezzy_has_client_secret ? 'Laisser vide pour conserver' : 'Entrer client_secret'}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Username (reçu par SMS)</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.djezzy_username}
                  onChange={e => setForm(f => ({ ...f, djezzy_username: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">
                  Password {form.djezzy_has_password ? '(configuré ✓)' : ''}
                </label>
                <input
                  type="password"
                  className="form-input"
                  value={form.djezzy_password}
                  onChange={e => setForm(f => ({ ...f, djezzy_password: e.target.value }))}
                  placeholder={form.djezzy_has_password ? 'Laisser vide pour conserver' : 'Entrer password'}
                />
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
            <div className="form-group">
              <label className="form-label">Program Name (Subscription API)</label>
              <input
                type="text"
                className="form-input"
                value={form.djezzy_program_name}
                onChange={e => setForm(f => ({ ...f, djezzy_program_name: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Réduction produits (%)</label>
              <input
                type="number"
                min="1"
                max="100"
                className="form-input"
                value={form.djezzy_discount_percent}
                onChange={e => setForm(f => ({ ...f, djezzy_discount_percent: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label">IP source sortante (DJEZZY_SOURCE_IP — optionnel)</label>
            <input
              type="text"
              className="form-input"
              value={form.djezzy_source_ip}
              onChange={e => setForm(f => ({ ...f, djezzy_source_ip: e.target.value }))}
              placeholder="Ex: 157.90.66.76 (laisser vide par défaut)"
            />
          </div>

          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="form-input"
              style={{ maxWidth: 200 }}
              value={djezzyTestPhone}
              onChange={e => setDjezzyTestPhone(e.target.value)}
              placeholder="0784617942"
            />
            <button type="button" className="btn btn-accent" onClick={handleTestDjezzy} disabled={djezzyTesting}>
              {djezzyTesting ? (
                <><Loader2 size={16} className="admin-spin" /> Test en cours...</>
              ) : (
                <><PlugZap size={16} /> Tester la connexion / numéro</>
              )}
            </button>
          </div>
          {djezzyTestResult && (
            <div style={{
              marginTop: 10, padding: '10px 12px', borderRadius: 8, fontSize: '0.82rem',
              background: djezzyTestResult.success ? '#f0fdf4' : '#fef2f2',
              color: djezzyTestResult.success ? '#166534' : '#991b1b',
            }}>
              <div><strong>{djezzyTestResult.message}</strong></div>
              {djezzyTestResult.error_detail && (
                <div style={{ marginTop: 4, fontFamily: 'monospace', fontSize: '0.78rem', wordBreak: 'break-word' }}>
                  Détail API ({djezzyTestResult.error_status || 'HTTP'}) : {djezzyTestResult.error_detail}
                </div>
              )}
              {djezzyTestResult.check_profile_url && (
                <div style={{ marginTop: 2, fontSize: '0.76rem', opacity: 0.85, wordBreak: 'break-all' }}>
                  URL testée : <code>{djezzyTestResult.check_profile_url}</code>
                </div>
              )}
              <div>
                IP sortante directe : <code>{djezzyTestResult.outbound_ip}</code>
                {djezzyTestResult.source_ip && (
                  <> | Source IP : <code>{djezzyTestResult.source_ip}</code> ({djezzyTestResult.source_ip_active ? 'liée ✓' : 'non disponible sur cet hôte'})</>
                )}
                {djezzyTestResult.proxy_url && (
                  <> | Proxy (OAuth2/Subscription) : <code>{djezzyTestResult.proxy_url}</code> ({djezzyTestResult.proxy_outbound_ip || '—'})</>
                )}
                {' '}| Env : {djezzyTestResult.env}
              </div>
              {djezzyTestResult.check_profile && (
                <div style={{ marginTop: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>Check-profile ({djezzyTestResult.check_profile.msisdn}) :</span>
                    {djezzyTestResult.check_profile.eligible ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                        <CheckCircle2 size={14} /> Éligible
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                        <XCircle size={14} /> Non éligible
                      </span>
                    )}
                    {djezzyTestResult.check_profile.http_status && (
                      <span style={{ opacity: 0.75 }}>(HTTP {djezzyTestResult.check_profile.http_status})</span>
                    )}
                  </div>
                  {djezzyTestResult.check_profile.raw && (
                    <div style={{ marginTop: 2, fontFamily: 'monospace', fontSize: '0.76rem', wordBreak: 'break-all', opacity: 0.85 }}>
                      Réponse brute : {JSON.stringify(djezzyTestResult.check_profile.raw)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Save button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <button className="btn btn-accent" onClick={handleSave} disabled={saving} style={{ minWidth: 175, padding: '11px 28px' }}>
          {saving ? (
            <><Loader2 size={17} className="admin-spin" /> Enregistrement...</>
          ) : (
            <><Save size={17} /> Enregistrer</>
          )}
        </button>
        {success && (
          <span style={{ color: 'var(--admin-success)', fontWeight: 600, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={17} /> Paramètres sauvegardés !
          </span>
        )}
      </div>
    </div>
  )
}
