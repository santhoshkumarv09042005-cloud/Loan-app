import React, { useState, useEffect } from 'react';
import { Settings, ShieldCheck, CheckCircle2, AlertTriangle, Info, Lock, UserPlus, Copy, Check, Trash2, UserX, UserCheck, X, Pencil } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatINR } from '../i18n/translations';
import ReasonModal from './ReasonModal';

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
  const { user, organization, operatingMode, enabledModules, recordScope, approvalLimit, can, refreshWorkspace } =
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
  const canViewUsers = can('employees', 'view');
  const canCreateUsers = can('employees', 'create');
  const canUpdateUsers = can('employees', 'update');
  const canDeleteUsers = can('employees', 'delete');
  const isAdmin = ['super_admin', 'platform_super_admin', 'business_owner'].includes(user?.role);

  const [staffUsers, setStaffUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [branches, setBranches] = useState([]);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState('collection_agent');
  const [staffBranchId, setStaffBranchId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [userError, setUserError] = useState(null);
  const [provisionedCreds, setProvisionedCreds] = useState(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const isSuperAdminUser = ['super_admin', 'platform_super_admin'].includes(user?.role);
  const [editTargetUser, setEditTargetUser] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', role_slug: '', branch_id: '', password: '' });
  const [editUserError, setEditUserError] = useState(null);
  const [reasonModalState, setReasonModalState] = useState(null); // { mode: 'delete' | 'deactivate' | 'reactivate', user }
  const [reasonModalError, setReasonModalError] = useState('');
  const [userActionBusy, setUserActionBusy] = useState(false);

  async function loadStaffDirectory() {
    if (!canViewUsers && !canCreateUsers) return;
    try {
      const res = await apiFetch('/users');
      setStaffUsers(res.users || []);
      setRoles(res.roles || []);
      setBranches(res.branches || []);
      if (res.branches?.[0] && !staffBranchId) setStaffBranchId(String(res.branches[0].id));
      if (res.roles?.some((r) => r.slug === 'collection_agent')) {
        setStaffRole((prev) => prev || 'collection_agent');
      } else if (res.roles?.[0]) {
        setStaffRole((prev) => prev || res.roles[0].slug);
      }
    } catch {
      // Handled gracefully
    }
  }

  useEffect(() => {
    loadStaffDirectory();
  }, [canViewUsers, canCreateUsers]);

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreatingUser(true);
    setUserError(null);
    setProvisionedCreds(null);
    try {
      const res = await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName,
          email: staffEmail,
          password: staffPassword,
          role_slug: staffRole,
          branch_id: staffBranchId ? Number(staffBranchId) : undefined,
        }),
      });
      setProvisionedCreds(res.credentials);
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      await loadStaffDirectory();
    } catch (err) {
      setUserError(err.message);
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleToggleUserStatus(targetUser, nextActive) {
    setUserActionBusy(true);
    setUserError(null);
    try {
      await apiFetch(`/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextActive }),
      });
      await loadStaffDirectory();
      if (deleteTargetUser?.id === targetUser.id) {
        setDeleteTargetUser(null);
        setDeleteUserError(null);
        setDeleteUserConflict(false);
      }
    } catch (err) {
      setUserError(err.message);
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleSaveEditUser(e) {
    e.preventDefault();
    if (!editTargetUser) return;
    setUserActionBusy(true);
    setEditUserError(null);
    try {
      const payload = {
        full_name: editForm.name,
        branch_id: editForm.branch_id ? Number(editForm.branch_id) : undefined,
      };
      if (editTargetUser.id !== user?.id && editForm.role_slug) {
        payload.role_slug = editForm.role_slug;
      }
      if (editForm.password && editForm.password.trim() !== '') {
        payload.password = editForm.password;
      }
      await apiFetch(`/users/${editTargetUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditTargetUser(null);
      await loadStaffDirectory();
    } catch (err) {
      setEditUserError(err.message);
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleConfirmReasonAction(reason) {
    if (!reasonModalState) return;
    setUserActionBusy(true);
    setReasonModalError('');
    try {
      const { mode, user: target } = reasonModalState;
      if (mode === 'delete') {
        await apiFetch(`/users/${target.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason }),
        });
      } else {
        await apiFetch(`/users/${target.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: mode === 'reactivate', reason }),
        });
      }
      setReasonModalState(null);
      await loadStaffDirectory();
    } catch (err) {
      setReasonModalError(err.message);
    } finally {
      setUserActionBusy(false);
    }
  }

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
      {!canConfigure && (
        <div className="row row-end">
          <span className="pill-meta">
            <Lock size={12} /> {lang === 'ta' ? 'படிக்க மட்டும்' : 'Read-only'}
          </span>
        </div>
      )}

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

      {canCreateUsers && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserPlus size={16} />
                {lang === 'ta' ? 'புதிய ஊழியர் கணக்கு உருவாக்கு' : 'Create User / Staff Account'}
              </h3>
              <div className="card-subtitle tamil-text">
                {lang === 'ta'
                  ? 'நிர்வாகிகள் மட்டுமே ஊழியர்களுக்கான உள்நுழைவு கணக்குகளை உருவாக்க முடியும்.'
                  : 'Admin-provisioned accounts: create login credentials and assign role & branch.'}
              </div>
            </div>
          </div>

          {userError && (
            <div className="alert alert-danger" style={{ marginBottom: 14 }}>
              <AlertTriangle size={16} />
              <span>{userError}</span>
            </div>
          )}

          {provisionedCreds && (
            <div className="callout" style={{ marginBottom: 16 }}>
              <div className="row row-between" style={{ marginBottom: 6 }}>
                <strong style={{ color: 'var(--success)' }}>
                  {lang === 'ta' ? 'கணக்கு உருவாக்கப்பட்டது (ஒரு முறை மட்டும் காட்டப்படும்)' : 'Account Provisioned (Share Once)'}
                </strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `Email: ${provisionedCreds.email}\nPassword: ${provisionedCreds.initial_password}\nRole: ${provisionedCreds.role}\nBranch: ${provisionedCreds.branch}`
                    );
                    setCopiedCreds(true);
                    setTimeout(() => setCopiedCreds(false), 2000);
                  }}
                >
                  {copiedCreds ? <Check size={13} /> : <Copy size={13} />}
                  {copiedCreds ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="text-sm tabular">
                Login ID: <strong>{provisionedCreds.email}</strong> • Initial Password: <strong>{provisionedCreds.initial_password}</strong> • Role: <strong>{provisionedCreds.role}</strong> ({provisionedCreds.branch})
              </div>
            </div>
          )}

          <form onSubmit={handleCreateUser}>
            <div className="grid-12" style={{ gap: 12 }}>
              <div className="col-4 form-group">
                <label className="form-label">{lang === 'ta' ? 'முழு பெயர் *' : 'Full Name *'}</label>
                <input
                  className="input"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Karthik S"
                  required
                />
              </div>
              <div className="col-4 form-group">
                <label className="form-label">{lang === 'ta' ? 'மின்னஞ்சல் / உள்நுழைவு ID *' : 'Email / Login ID *'}</label>
                <input
                  type="email"
                  className="input"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="agent@kaveri.in"
                  required
                />
              </div>
              <div className="col-4 form-group">
                <label className="form-label">{lang === 'ta' ? 'ஆரம்ப கடவுச்சொல் *' : 'Initial Password *'}</label>
                <input
                  type="password"
                  className="input"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  minLength={6}
                  required
                />
              </div>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'பங்கு (Role) *' : 'Role *'}</label>
                <select className="select" value={staffRole} onChange={(e) => setStaffRole(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.name} ({r.record_scope})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'கிளை (Branch)' : 'Branch'}</label>
                <select className="select" value={staffBranchId} onChange={(e) => setStaffBranchId(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="row row-end">
              <button type="submit" className="btn btn-primary" disabled={creatingUser}>
                <UserPlus size={15} />
                {creatingUser
                  ? lang === 'ta' ? 'உருவாக்குகிறது...' : 'Creating...'
                  : lang === 'ta' ? 'பயனர் கணக்கு உருவாக்கு' : 'Create User Account'}
              </button>
            </div>
          </form>

          {staffUsers.length > 0 && (
            <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border-inner)' }}>
              <div className="row row-between" style={{ marginBottom: 12 }}>
                <h3 className="text-md font-semibold tamil-text">
                  {lang === 'ta' ? 'பணியாளர் பட்டியல்' : 'Staff Accounts'} ({staffUsers.length})
                </h3>
              </div>
              <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{lang === 'ta' ? 'பெயர்' : 'Staff Member'}</th>
                      <th>{lang === 'ta' ? 'பங்கு' : 'Role'}</th>
                      <th>{lang === 'ta' ? 'கிளை' : 'Branch'}</th>
                      <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                      {isAdmin && <th>{lang === 'ta' ? 'செயல்கள்' : 'Actions'}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {staffUsers.map((u) => {
                      const isSelf = u.id === user?.id;
                      const isTargetSuperAdmin = ['super_admin', 'platform_super_admin'].includes(u.role_slug || u.role);
                      const canManageTarget = isSuperAdminUser || !isTargetSuperAdmin;
                      const active = u.is_active !== false;
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="cell-strong">{u.name}</div>
                            <div className="cell-sub">{u.email}</div>
                          </td>
                          <td>
                            <span className="pill-meta">{u.role_name || u.role}</span>
                          </td>
                          <td className="muted">{u.branch_name || '—'}</td>
                          <td>
                            <span className={`badge badge-dot ${active ? 'badge-active' : 'badge-overdue'}`}>
                              {active ? (lang === 'ta' ? 'செயலில்' : 'Active') : (lang === 'ta' ? 'முடக்கப்பட்டது' : 'Deactivated')}
                            </span>
                          </td>
                          {isAdmin && (
                            <td>
                              {isSelf ? (
                                <span className="pill-meta">{lang === 'ta' ? 'நீங்கள்' : 'You'}</span>
                              ) : !canManageTarget ? (
                                <span className="pill-meta">{lang === 'ta' ? 'பாதுகாக்கப்பட்டது' : 'Protected'}</span>
                              ) : (
                                <div className="row row-gap-2" style={{ whiteSpace: 'nowrap' }}>
                                  {canUpdateUsers && (
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-secondary"
                                      disabled={userActionBusy}
                                      onClick={() => {
                                        setEditTargetUser(u);
                                        setEditForm({
                                          name: u.name || '',
                                          role_slug: u.role_slug || u.role || 'collection_agent',
                                          branch_id: u.branch_id ? String(u.branch_id) : '',
                                          password: '',
                                        });
                                        setEditUserError(null);
                                      }}
                                    >
                                      <Pencil size={13} />
                                      {lang === 'ta' ? 'திருத்து' : 'Edit'}
                                    </button>
                                  )}
                                  {canUpdateUsers && (
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-secondary"
                                      disabled={userActionBusy}
                                      title={
                                        u.can_hard_delete === false
                                          ? (lang === 'ta'
                                              ? 'செயல்பாட்டு வரலாறு உள்ளதால் முடக்க மட்டுமே முடியும்'
                                              : 'Has operational history — deactivate instead of deleting')
                                          : undefined
                                      }
                                      onClick={() => {
                                        setReasonModalState({
                                          mode: active ? 'deactivate' : 'reactivate',
                                          user: u,
                                        });
                                        setReasonModalError('');
                                      }}
                                    >
                                      {active ? <UserX size={13} /> : <UserCheck size={13} />}
                                      {active
                                        ? (lang === 'ta' ? 'முடக்கு' : 'Deactivate')
                                        : (lang === 'ta' ? 'செயல்படுத்து' : 'Reactivate')}
                                    </button>
                                  )}
                                  {canDeleteUsers && u.can_hard_delete === true && (
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-secondary"
                                      style={{ color: 'var(--danger)' }}
                                      disabled={userActionBusy}
                                      onClick={() => {
                                        setReasonModalState({ mode: 'delete', user: u });
                                        setReasonModalError('');
                                      }}
                                    >
                                      <Trash2 size={13} />
                                      {lang === 'ta' ? 'நீக்கு' : 'Delete'}
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {editTargetUser && (
        <div className="modal-backdrop" onClick={() => setEditTargetUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title tamil-text">
                  {lang === 'ta' ? 'பணியாளர் விவரம் திருத்து' : 'Edit Staff Member'}
                </h2>
                <div className="modal-subtitle">{editTargetUser.email}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setEditTargetUser(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEditUser}>
              {editUserError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={16} />
                  <span>{editUserError}</span>
                </div>
              )}
              <div className="grid-12" style={{ gap: 12 }}>
                <div className="col-12 form-group">
                  <label className="form-label">{lang === 'ta' ? 'முழு பெயர் *' : 'Full Name *'}</label>
                  <input
                    className="input"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'பங்கு (Role)' : 'Role'}</label>
                  <select
                    className="select"
                    value={editForm.role_slug}
                    disabled={editTargetUser.id === user?.id}
                    onChange={(e) => setEditForm({ ...editForm, role_slug: e.target.value })}
                  >
                    {roles.map((r) => (
                      <option key={r.slug} value={r.slug}>
                        {r.name} ({r.record_scope})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'கிளை (Branch)' : 'Branch'}</label>
                  <select
                    className="select"
                    value={editForm.branch_id}
                    onChange={(e) => setEditForm({ ...editForm, branch_id: e.target.value })}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">
                    {lang === 'ta' ? 'புதிய கடவுச்சொல் (விருப்பம்)' : 'Reset Password (Optional)'}
                  </label>
                  <input
                    type="password"
                    className="input"
                    minLength={6}
                    placeholder={lang === 'ta' ? 'மாற்ற விரும்பினால் மட்டும் உள்ளிடவும்' : 'Leave blank to keep existing password'}
                    value={editForm.password}
                    onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditTargetUser(null)} disabled={userActionBusy}>
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={userActionBusy}>
                  {userActionBusy ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'சேமி' : 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reasonModalState && (
        <ReasonModal
          lang={lang}
          title={
            reasonModalState.mode === 'delete'
              ? (lang === 'ta' ? 'பயனர் கணக்கை நீக்கவா?' : 'Delete Staff Account?')
              : reasonModalState.mode === 'deactivate'
                ? (lang === 'ta' ? 'பயனர் கணக்கை முடக்கவா?' : 'Deactivate Staff Account?')
                : (lang === 'ta' ? 'பயனர் கணக்கை செயல்படுத்தவா?' : 'Reactivate Staff Account?')
          }
          subtitle={`${reasonModalState.user.name} (${reasonModalState.user.email})`}
          description={
            reasonModalState.mode === 'delete'
              ? (lang === 'ta'
                  ? 'செயல்பாட்டு வரலாறு இல்லாததால் இந்தக் கணக்கை நிரந்தரமாக நீக்கலாம்.'
                  : 'This account has zero operational history and will be permanently deleted.')
              : reasonModalState.mode === 'deactivate'
                ? (lang === 'ta'
                    ? 'முடக்கப்பட்ட கணக்கு உள்நுழைய முடியாது, ஆனால் அனைத்து தணிக்கை பதிவுகளும் பாதுகாக்கப்படும்.'
                    : 'Deactivating blocks login immediately while preserving all loan, payment, and audit history.')
                : (lang === 'ta'
                    ? 'இந்தக் கணக்கு மீண்டும் உள்நுழைய அனுமதிக்கப்படும்.'
                    : 'This will restore sign-in access for this staff member.')
          }
          confirmLabel={
            reasonModalState.mode === 'delete'
              ? (lang === 'ta' ? 'நிரந்தரமாக நீக்கு' : 'Delete Permanently')
              : reasonModalState.mode === 'deactivate'
                ? (lang === 'ta' ? 'கணக்கை முடக்கு' : 'Deactivate Account')
                : (lang === 'ta' ? 'செயல்படுத்து' : 'Reactivate Account')
          }
          confirmTone={reasonModalState.mode === 'reactivate' ? 'btn-primary' : 'btn-danger'}
          busy={userActionBusy}
          error={reasonModalError}
          onClose={() => setReasonModalState(null)}
          onConfirm={handleConfirmReasonAction}
        />
      )}
    </div>
  );
}
