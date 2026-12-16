import React, { useState, useEffect } from 'react';
import { Settings, ShieldCheck, CheckCircle2, AlertTriangle, Info, Lock } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatINR } from '../i18n/translations';

const OPERATING_MODES = [
  {
    id: 'solo',
    enTitle: 'Solo Lender',
    taTitle: 'தனிநபர் கடன் வழங்குநர்',
    enBullets: [
      'Minimal, distraction-free navigation',
      'Quick customer, loan, and payment actions',
      'Simple portfolio reports',
      'Hides team and branch complexity by default',
    ],
    taBullets: [
      'எளிய, கவனச்சிதறலற்ற வழிசெலுத்தல்',
      'விரைவு வாடிக்கையாளர், கடன் & வசூல் செயல்கள்',
      'எளிய கடன் அறிக்கைகள்',
      'குழு மற்றும் கிளை சிக்கல்கள் இயல்பாக மறைக்கப்படும்',
    ],
  },
  {
    id: 'small',
    enTitle: 'Small Business',
    taTitle: 'சிறு வணிகம்',
    enBullets: [
      'Owner plus staff or collection agents',
      'Daily collections & promise-to-pay tracking',
      'Basic approvals & employee activity',
      'Audit logs enabled for accountability',
    ],
    taBullets: [
      'உரிமையாளர் மற்றும் வசூல் ஊழியர்கள்',
      'தினசரி வசூல் & வாக்குறுதி கண்காணிப்பு',
      'அடிப்படை ஒப்புதல்கள் & ஊழியர் செயல்பாடு',
      'பொறுப்புணர்வுக்கு தணிக்கை பதிவுகள்',
    ],
  },
  {
    id: 'medium',
    enTitle: 'Medium Business',
    taTitle: 'நடுத்தர வணிகம்',
    enBullets: [
      'Multiple teams and branch operations',
      'Branch & team performance dashboards',
      'Approval chains & collection targets',
      'Consolidated cross-branch reporting',
    ],
    taBullets: [
      'பல குழுக்கள் மற்றும் கிளை செயல்பாடுகள்',
      'கிளை & குழு செயல்திறன் முகப்பு',
      'ஒப்புதல் சங்கிலிகள் & வசூல் இலக்குகள்',
      'கிளைகள் இணைந்த ஒருங்கிணைந்த அறிக்கைகள்',
    ],
  },
  {
    id: 'enterprise',
    enTitle: 'Enterprise',
    taTitle: 'பெருநிறுவனம்',
    enBullets: [
      'Full region, branch & department hierarchy',
      'Multi-level maker-checker approvals',
      'Granular RBAC & field-level scopes',
      'Full audit governance & analytics',
    ],
    taBullets: [
      'முழு மண்டலம், கிளை & துறை அமைப்பு',
      'பல-நிலை ஒப்புதல் கட்டுப்பாடுகள்',
      'நுண்ணிய RBAC & பதிவு வரம்புகள்',
      'முழு தணிக்கை மற்றும் பகுப்பாய்வு',
    ],
  },
];

const ALL_MODULES = [
  { id: 'dashboard', en: 'Dashboard', ta: 'முகப்பு' },
  { id: 'customers', en: 'Customers', ta: 'வாடிக்கையாளர்கள்' },
  { id: 'loans', en: 'Loans', ta: 'கடன்கள்' },
  { id: 'payments', en: 'Payments & Receipts', ta: 'வசூல் & ரசீது' },
  { id: 'calculator', en: 'EMI Calculator', ta: 'EMI கணிப்பான்' },
  { id: 'communications', en: 'Communications', ta: 'தொடர்பு மையம்' },
  { id: 'reports', en: 'Reports & Analytics', ta: 'அறிக்கைகள்' },
  { id: 'branches', en: 'Branches & Teams', ta: 'கிளைகள் & குழுக்கள்' },
  { id: 'audit', en: 'Audit Logs', ta: 'தணிக்கை பதிவுகள்' },
  { id: 'settings', en: 'Settings', ta: 'அமைப்புகள்' },
];

export default function WorkspaceSettingsView({ lang = 'en' }) {
  const { organization, operatingMode, enabledModules, recordScope, approvalLimit, can, refreshWorkspace } =
    useWorkspace();

  const [selectedMode, setSelectedMode] = useState(operatingMode);
  const [selectedModules, setSelectedModules] = useState(enabledModules);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setSelectedMode(operatingMode);
    setSelectedModules(enabledModules);
  }, [operatingMode, enabledModules]);

  const canConfigure = can('settings', 'configure');

  function toggleModule(modId) {
    if (!canConfigure || modId === 'settings') return;
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId]
    );
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!canConfigure) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/me/workspace/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          operating_mode: selectedMode,
          enabled_modules: selectedModules,
          reason: `Updated workspace mode to ${selectedMode} from settings UI`,
        }),
      });
      await refreshWorkspace();
      setMessage(
        lang === 'ta'
          ? 'பணியிட அமைப்புகள் சேமிக்கப்பட்டன. பழைய தரவுகள் எதுவும் நீக்கப்படவில்லை.'
          : 'Workspace settings saved. All historical data has been preserved.'
      );
    } catch (err) {
      setError(err.status === 403 ? 'Access denied: missing settings:configure permission' : err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack stack-gap-5">
      <div className="page-header">
        <div>
          <h1 className="page-title tamil-text" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Settings size={22} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'பணியிட & இயக்க முறை அமைப்புகள்' : 'Workspace & Operating Mode Settings'}
          </h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'உங்கள் வணிக அளவுக்கு ஏற்ப இயக்க முறை மற்றும் பகுதிகளை கட்டமைக்கவும்.'
              : 'Configure operating mode presets and active modules for your organization.'}
          </p>
        </div>
        {!canConfigure && (
          <span className="pill-meta">
            <Lock size={12} /> {lang === 'ta' ? 'படிக்க மட்டும்' : 'Read-only'}
          </span>
        )}
      </div>

      {/* Organization & Access Summary */}
      <div className="grid-12" style={{ gap: 'var(--space-4)' }}>
        <div className="col-3 stat-tile">
          <span className="stat-tile-label">{lang === 'ta' ? 'நிறுவனம்' : 'Organization'}</span>
          <span className="stat-tile-value text-md">{organization?.name}</span>
        </div>
        <div className="col-3 stat-tile">
          <span className="stat-tile-label">{lang === 'ta' ? 'நாணயம்' : 'Currency'}</span>
          <span className="stat-tile-value text-md">{organization?.currency || 'INR'} (₹)</span>
        </div>
        <div className="col-3 stat-tile">
          <span className="stat-tile-label">{lang === 'ta' ? 'பதிவு வரம்பு' : 'Record Scope'}</span>
          <span className="stat-tile-value text-md" style={{ textTransform: 'uppercase' }}>{recordScope}</span>
        </div>
        <div className="col-3 stat-tile">
          <span className="stat-tile-label">{lang === 'ta' ? 'ஒப்புதல் வரம்பு' : 'Approval Limit'}</span>
          <span className="stat-tile-value text-md">{formatINR(approvalLimit)}</span>
        </div>
      </div>

      <div className="alert alert-info">
        <Info size={18} />
        <span className="tamil-text">
          {lang === 'ta'
            ? 'குறிப்பு: இயக்க முறை அல்லது பகுதிகளை மாற்றுவது வழிசெலுத்தலை மட்டுமே மாற்றும்; பழைய கடன், வாடிக்கையாளர் மற்றும் வசூல் தரவுகள் பாதுகாக்கப்படும்.'
            : 'Note: Changing operating mode or toggling modules only updates workspace configuration and preserves all historical customers, loans, payments, and audit records.'}
        </span>
      </div>

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <span className="tamil-text">{message}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-danger">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="stack stack-gap-5">
        {/* Operating Mode Selection */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              {lang === 'ta' ? 'இயக்க முறை (Operating Mode)' : 'Operating Mode Preset'}
            </h3>
            <span className="pill-meta pill-meta-primary" style={{ textTransform: 'uppercase' }}>{selectedMode}</span>
          </div>
          <div className="grid-12" style={{ gap: 12 }}>
            {OPERATING_MODES.map((m) => {
              const active = selectedMode === m.id;
              return (
                <button
                  type="button"
                  key={m.id}
                  disabled={!canConfigure}
                  className={`col-3 card card-interactive ${active ? 'active-mode' : ''}`}
                  onClick={() => setSelectedMode(m.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-start',
                    alignItems: 'stretch',
                    textAlign: 'left',
                    color: 'var(--text-primary)',
                    fontFamily: 'inherit',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    background: active ? 'var(--bg-elevated)' : 'var(--bg-card)',
                    cursor: canConfigure ? 'pointer' : 'not-allowed',
                    opacity: canConfigure ? 1 : 0.7,
                  }}
                >
                  <div className="row row-between" style={{ marginBottom: 10, width: '100%' }}>
                    <span className="font-semibold text-md tamil-text" style={{ color: 'var(--text-primary)' }}>
                      {lang === 'ta' ? m.taTitle : m.enTitle}
                    </span>
                    {active && <ShieldCheck size={16} style={{ color: 'var(--primary)' }} />}
                  </div>
                  <ul
                    className="tamil-text"
                    style={{
                      margin: 0,
                      paddingLeft: 18,
                      fontSize: 'var(--fs-sm)',
                      color: 'var(--text-muted)',
                      lineHeight: 1.6,
                      listStyle: 'disc',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                    }}
                  >
                    {(lang === 'ta' ? m.taBullets : m.enBullets).map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>

        {/* Enabled Modules */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              {lang === 'ta' ? 'செயலில் உள்ள பகுதிகள் (Enabled Modules)' : 'Enabled Modules'}
            </h3>
            <span className="pill-meta">{selectedModules.length} / {ALL_MODULES.length}</span>
          </div>
          <div className="grid-12" style={{ gap: 10 }}>
            {ALL_MODULES.map((mod) => {
              const checked = selectedModules.includes(mod.id);
              const locked = mod.id === 'settings' || !canConfigure;
              return (
                <label
                  key={mod.id}
                  className={`col-3 checkbox-row ${checked ? 'checked' : ''}`}
                  style={{ cursor: locked ? 'not-allowed' : 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={locked}
                    onChange={() => toggleModule(mod.id)}
                  />
                  <span className="tamil-text text-sm font-medium">
                    {lang === 'ta' ? mod.ta : mod.en}
                  </span>
                  {mod.id === 'settings' && <Lock size={12} style={{ color: 'var(--text-muted)', marginLeft: 'auto' }} />}
                </label>
              );
            })}
          </div>
        </div>

        {canConfigure ? (
          <div className="row row-end">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <ShieldCheck size={16} />
              {saving
                ? lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...'
                : lang === 'ta' ? 'அமைப்புகளை சேமி' : 'Save Workspace Settings'}
            </button>
          </div>
        ) : (
          <div className="alert alert-info">
            <Lock size={18} />
            <span className="tamil-text">
              {lang === 'ta'
                ? 'இந்த அமைப்புகளை மாற்ற உங்களுக்கு அனுமதி இல்லை (படிக்க மட்டும்).'
                : 'Read-only view: you do not have settings:configure permission.'}
            </span>
          </div>
        )}
      </form>
    </div>
  );
}
