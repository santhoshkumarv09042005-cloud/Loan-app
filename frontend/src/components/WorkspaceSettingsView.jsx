import React, { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
  Settings,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Info,
  Lock,
  UserPlus,
  Copy,
  Check,
  Trash2,
  UserX,
  UserCheck,
  X,
  Pencil,
  Building2,
  Plus,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatINR } from '../i18n/translations';
import ReasonModal from './ReasonModal';
import { useToast } from '../context/ToastContext';
import { toUndoError } from '../utils/undoErrors';
import { springs } from '../motion/config';
import ModalPortal from './ModalPortal';

const OPERATING_MODES = [
  { id: 'solo', enTitle: 'Solo Lender', taTitle: 'தனிநபர் கடன் வழங்குநர்' },
  { id: 'small', enTitle: 'Small Business', taTitle: 'சிறு வணிகம்' },
  { id: 'medium', enTitle: 'Medium Business', taTitle: 'நடுத்தர வணிகம்' },
  { id: 'enterprise', enTitle: 'Enterprise', taTitle: 'பெருநிறுவனம்' },
];

const MODE_DEFAULT_MODULES = {
  solo: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'settings'],
  small: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'audit', 'settings'],
  medium: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'branches', 'audit', 'settings'],
  enterprise: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'branches', 'audit', 'settings'],
};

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

export default function WorkspaceSettingsView({ lang = 'en', section = 'all' }) {
  const { user, organization, operatingMode, enabledModules, recordScope, approvalLimit, can, isReadOnlyMode, refreshWorkspace } =
    useWorkspace();
  const { pushToast } = useToast();
  const canWrite = !isReadOnlyMode;

  const isSuperAdminUser =
    Boolean(user?.is_super_admin) || ['super_admin', 'platform_super_admin'].includes(user?.role);
  const isOwnerOrSuper = isSuperAdminUser || user?.role === 'business_owner';
  const canViewUsers = can('employees', 'view');
  const canCreateUsers = can('employees', 'create');
  const canUpdateUsers = can('employees', 'update');
  const canDeleteUsers = can('employees', 'delete');

  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // Organization Profile (Business Owner / Super Admin)
  const [orgName, setOrgName] = useState(organization?.name || '');
  const [orgPhone, setOrgPhone] = useState(organization?.settings?.phone || '');
  const [orgAddress, setOrgAddress] = useState(organization?.settings?.address || '');
  const [loanPrefix, setLoanPrefix] = useState(organization?.settings?.loan_prefix || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setOrgName(organization?.name || '');
    setOrgPhone(organization?.settings?.phone || '');
    setOrgAddress(organization?.settings?.address || '');
    setLoanPrefix(organization?.settings?.loan_prefix || '');
  }, [organization]);

  // Staff Directory & Role Limits
  const [staffUsers, setStaffUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [allRoles, setAllRoles] = useState([]);
  const [branches, setBranches] = useState([]);
  const [limitDrafts, setLimitDrafts] = useState({});
  const [savingRoleId, setSavingRoleId] = useState(null);

  // Staff Create Form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState('collection_agent');
  const [staffBranchId, setStaffBranchId] = useState('');
  const [staffApprovalLimit, setStaffApprovalLimit] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [userError, setUserError] = useState(null);
  const [provisionedCreds, setProvisionedCreds] = useState(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Staff Edit & Reason Modal
  const [editTargetUser, setEditTargetUser] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', role_slug: '', branch_id: '', password: '' });
  const [editUserError, setEditUserError] = useState(null);
  const [reasonModalState, setReasonModalState] = useState(null);
  const [reasonModalError, setReasonModalError] = useState('');
  const [userActionBusy, setUserActionBusy] = useState(false);

  // Super Admin: Organizations Management & Onboarding Wizard
  const [orgsList, setOrgsList] = useState([]);
  const [showCreateOrg, setShowCreateOrg] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: '',
    branch_name: 'Main Branch',
    branch_code: 'MAIN-01',
    currency: 'INR',
    operating_mode: 'medium',
    enabled_modules: MODE_DEFAULT_MODULES.medium,
    owner_name: '',
    owner_email: '',
    owner_password: '',
  });
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [createOrgError, setCreateOrgError] = useState('');
  const [onboardedCreds, setOnboardedCreds] = useState(null);
  const [editOrgTarget, setEditOrgTarget] = useState(null);
  const [editOrgMode, setEditOrgMode] = useState('medium');
  const [editOrgModules, setEditOrgModules] = useState([]);
  const [savingOrgEdit, setSavingOrgEdit] = useState(false);

  async function loadStaffDirectory() {
    if (!canViewUsers && !canCreateUsers) return;
    try {
      const res = await apiFetch('/users');
      setStaffUsers(res.users || []);
      setRoles(res.roles || []);
      setAllRoles(res.all_roles || res.roles || []);
      setBranches(res.branches || []);
      const drafts = {};
      for (const r of res.all_roles || res.roles || []) {
        drafts[r.id] = String(r.approval_limit ?? 0);
      }
      setLimitDrafts(drafts);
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

  async function loadOrganizations() {
    if (!isSuperAdminUser) return;
    try {
      const res = await apiFetch('/organizations');
      setOrgsList(res.organizations || []);
    } catch {
      // Handled gracefully
    }
  }

  useEffect(() => {
    loadStaffDirectory();
  }, [canViewUsers, canCreateUsers]);

  useEffect(() => {
    loadOrganizations();
  }, [isSuperAdminUser]);

  const selectedRolePreview = useMemo(() => {
    return roles.find((r) => r.slug === staffRole) || null;
  }, [roles, staffRole]);

  const limitConfigurableRoles = useMemo(() => {
    return allRoles.filter((r) => ['branch_manager', 'loan_officer'].includes(r.slug));
  }, [allRoles]);

  async function handleSaveOrgProfile(e) {
    e.preventDefault();
    if (!organization?.id || !isOwnerOrSuper) return;
    setSavingProfile(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/organizations/${organization.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: orgName.trim(),
          settings: {
            phone: orgPhone.trim(),
            address: orgAddress.trim(),
            loan_prefix: loanPrefix.trim().toUpperCase(),
          },
        }),
      });
      await refreshWorkspace();
      setMessage(lang === 'ta' ? 'நிறுவன விவரம் சேமிக்கப்பட்டது.' : 'Organization profile updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveRoleLimit(role) {
    setSavingRoleId(role.id);
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/roles/${role.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ approval_limit: Number(limitDrafts[role.id] || 0) }),
      });
      await loadStaffDirectory();
      setMessage(
        lang === 'ta'
          ? `${role.name} ஒப்புதல் வரம்பு புதுப்பிக்கப்பட்டது.`
          : `Updated approval limit for ${role.name}.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingRoleId(null);
    }
  }

  async function handleCreateOrganization(e) {
    e.preventDefault();
    setCreatingOrg(true);
    setCreateOrgError('');
    setOnboardedCreds(null);
    try {
      const res = await apiFetch('/organizations', {
        method: 'POST',
        body: JSON.stringify(orgForm),
      });
      setOnboardedCreds(res.credentials);
      setShowCreateOrg(false);
      setOrgForm({
        name: '',
        branch_name: 'Main Branch',
        branch_code: 'MAIN-01',
        currency: 'INR',
        operating_mode: 'medium',
        enabled_modules: MODE_DEFAULT_MODULES.medium,
        owner_name: '',
        owner_email: '',
        owner_password: '',
      });
      await loadOrganizations();
    } catch (err) {
      setCreateOrgError(err.message);
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleSaveEditOrg(e) {
    e.preventDefault();
    if (!editOrgTarget) return;
    setSavingOrgEdit(true);
    setError(null);
    try {
      await apiFetch(`/organizations/${editOrgTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          operating_mode: editOrgMode,
          enabled_modules: editOrgModules,
        }),
      });
      setEditOrgTarget(null);
      await loadOrganizations();
      if (editOrgTarget.id === organization?.id) {
        await refreshWorkspace();
      }
      setMessage(lang === 'ta' ? 'நிறுவன இயக்க முறை புதுப்பிக்கப்பட்டது.' : 'Organization mode and modules updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingOrgEdit(false);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreatingUser(true);
    setUserError(null);
    setProvisionedCreds(null);
    try {
      const payload = {
        name: staffName,
        email: staffEmail,
        password: staffPassword,
        role_slug: staffRole,
        branch_id: staffBranchId ? Number(staffBranchId) : undefined,
      };
      if (['branch_manager', 'loan_officer'].includes(staffRole) && staffApprovalLimit !== '') {
        payload.approval_limit = Number(staffApprovalLimit);
      }
      const res = await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setProvisionedCreds(res.credentials);
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setStaffApprovalLimit('');
      await loadStaffDirectory();
    } catch (err) {
      setUserError(err.message);
    } finally {
      setCreatingUser(false);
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
        const result = await apiFetch(`/users/${target.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason }),
        });
        setReasonModalState(null);
        setStaffUsers((prev) => prev.filter((u) => u.id !== target.id));
        if (result?.undo?.token) {
          pushToast({
            id: `undo-user-${target.id}`,
            tone: 'info',
            duration: 15000,
            title: lang === 'ta' ? 'பணியாளர் நீக்கப்பட்டார்' : 'Staff account deleted',
            message: `${target.name} (${target.email})`,
            busyLabel: lang === 'ta' ? 'மீட்டெடுக்கிறது…' : 'Restoring…',
            action: {
              label: lang === 'ta' ? 'செயல்தவிர்' : 'Undo',
              onClick: async () => {
                try {
                  await apiFetch(`/users/${target.id}/restore`, {
                    method: 'POST',
                    body: JSON.stringify({ undoToken: result.undo.token }),
                  });
                } catch (err) {
                  throw toUndoError(lang, err);
                }
                await loadStaffDirectory();
                pushToast({
                  tone: 'success',
                  title: lang === 'ta' ? 'பணியாளர் மீட்டெடுக்கப்பட்டார்' : 'Staff account restored',
                  message: target.name,
                  duration: 3200,
                });
              },
            },
          });
        }
        return;
      }
      await apiFetch(`/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: mode === 'reactivate', reason }),
      });
      setReasonModalState(null);
      await loadStaffDirectory();
    } catch (err) {
      setReasonModalError(err.message);
    } finally {
      setUserActionBusy(false);
    }
  }

  return (
    <div className="stack stack-gap-5">
      {!isOwnerOrSuper && (
        <div className="row row-end">
          <span className="pill-meta">
            <Lock size={12} /> {lang === 'ta' ? 'படிக்க மட்டும்' : 'Read-only'}
          </span>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="alert alert-danger">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Active Plan Summary (Read-Only) */}
      {(section === 'all' || section === 'settings') && (
      <div className="card">
        <div className="row row-between row-wrap row-gap-3" style={{ marginBottom: 12 }}>
          <div>
            <div className="text-xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {lang === 'ta' ? 'செயலில் உள்ள திட்ட சுருக்கம்' : 'Active Plan Summary'}
            </div>
            <div className="row row-gap-2 row-wrap" style={{ marginTop: 4 }}>
              <span className="text-xl font-semibold">{organization?.name}</span>
              <span className="pill-meta pill-meta-primary" style={{ textTransform: 'uppercase' }}>
                {operatingMode}
              </span>
              <span className="chip">{organization?.currency || 'INR'} (₹)</span>
              <span className="chip">
                {enabledModules.length} {lang === 'ta' ? 'தொகுதிகள்' : 'modules enabled'}
              </span>
            </div>
          </div>
          <div className="row row-gap-3 row-wrap text-sm" style={{ gap: '12px 16px' }}>
            <div>
              <span className="muted">{lang === 'ta' ? 'வரம்பு:' : 'Scope:'} </span>
              <strong style={{ textTransform: 'uppercase' }}>{recordScope}</strong>
            </div>
            <span className="muted" aria-hidden="true">•</span>
            <div>
              <span className="muted">{lang === 'ta' ? 'ஒப்புதல்:' : 'Approval Limit:'} </span>
              <strong className="tabular">{formatINR(approvalLimit)}</strong>
            </div>
          </div>
        </div>
        <div className="row row-gap-2 row-wrap" style={{ marginBottom: 10 }}>
          {enabledModules.map((modId) => {
            const mod = ALL_MODULES.find((m) => m.id === modId);
            return (
              <span key={modId} className="chip" style={{ fontSize: 11 }}>
                {mod ? (lang === 'ta' ? mod.ta : mod.en) : modId}
              </span>
            );
          })}
        </div>
        <div className="text-xs muted row row-gap-2">
          <Info size={13} />
          <span className="tamil-text">
            {lang === 'ta'
              ? 'இயக்க முறை அல்லது தொகுதிகளை மேம்படுத்த Platform Super Admin-ஐ தொடர்பு கொள்ளவும்.'
              : 'Contact Platform Super Admin to upgrade operating mode or enabled modules.'}
          </span>
        </div>
      </div>
      )}

      {/* 2. Super Admin Only: Organizations & Business Owner Provisioning */}
      {isSuperAdminUser && (section === 'all' || section === 'organizations') && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title tamil-text">
                <Building2 size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'நிறுவனங்கள் & வணிக நிர்வாகிகள் (Super Admin)' : 'Organizations & Business Admins'}
              </h2>
              <p className="card-subtitle tamil-text">
                {lang === 'ta'
                  ? 'புதிய கடன் நிறுவனங்களை உருவாக்கி அவற்றின் இயக்க முறை மற்றும் தொகுதிகளை நிர்வகிக்கவும்.'
                  : 'Onboard new lending organizations and configure their operating mode and enabled modules.'}
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreateOrg(true)}>
              <Plus size={15} />
              {lang === 'ta' ? 'புதிய நிறுவனம் உருவாக்கு' : 'Create Organization & Business Admin'}
            </button>
          </div>

          {onboardedCreds && (
            <div className="alert alert-success" style={{ marginBottom: 14, flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
              <div className="row row-between" style={{ width: '100%' }}>
                <strong>
                  {lang === 'ta' ? 'நிறுவனம் & வணிக உரிமையாளர் உருவாக்கப்பட்டது!' : 'Organization & Business Admin Created'}
                </strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `Organization: ${onboardedCreds.organization}\nEmail: ${onboardedCreds.email}\nPassword: ${onboardedCreds.initial_password}`
                    );
                  }}
                >
                  <Copy size={12} /> Copy
                </button>
              </div>
              <div className="text-sm tabular">
                Org: <strong>{onboardedCreds.organization}</strong> • Login: <strong>{onboardedCreds.email}</strong> • Password: <strong>{onboardedCreds.initial_password}</strong>
              </div>
            </div>
          )}

          <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{lang === 'ta' ? 'நிறுவனம்' : 'Organization'}</th>
                  <th>{lang === 'ta' ? 'இயக்க முறை' : 'Mode'}</th>
                  <th>{lang === 'ta' ? 'தொகுதிகள்' : 'Modules'}</th>
                  <th>{lang === 'ta' ? 'கிளைகள் / பயனர்கள்' : 'Branches / Users'}</th>
                  <th>{lang === 'ta' ? 'செயல்கள்' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {orgsList.map((org) => (
                  <tr key={org.id}>
                    <td>
                      <div className="cell-strong">{org.name}</div>
                      <div className="cell-sub">{org.slug} • {org.currency}</div>
                    </td>
                    <td>
                      <span className="pill-meta pill-meta-primary" style={{ textTransform: 'uppercase' }}>
                        {org.operating_mode}
                      </span>
                    </td>
                    <td className="text-sm">{Array.isArray(org.enabled_modules) ? org.enabled_modules.length : 0} active</td>
                    <td className="text-sm tabular">{org.branch_count || 0} / {org.user_count || 0}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-xs btn-secondary"
                        onClick={() => {
                          setEditOrgTarget(org);
                          setEditOrgMode(org.operating_mode);
                          setEditOrgModules(
                            Array.isArray(org.enabled_modules)
                              ? org.enabled_modules
                              : MODE_DEFAULT_MODULES[org.operating_mode] || []
                          );
                        }}
                      >
                        <Pencil size={13} />
                        {lang === 'ta' ? 'முறை / தொகுதி திருத்து' : 'Edit Mode & Modules'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Organization Profile (Business Owner & Super Admin) */}
      {isOwnerOrSuper && (section === 'all' || section === 'settings') && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title tamil-text">
                <Settings size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'நிறுவன சுயவிவரம்' : 'Organization Profile'}
              </h2>
              <p className="card-subtitle tamil-text">
                {lang === 'ta'
                  ? 'நிறுவனத்தின் பெயர், தொடர்பு எண், முகவரி மற்றும் ரசீது முன்னொட்டைப் புதுப்பிக்கவும்.'
                  : 'Update company display name, contact phone, address, and loan/receipt prefix.'}
              </p>
            </div>
          </div>
          <form onSubmit={handleSaveOrgProfile}>
            <div className="grid-12" style={{ gap: 12 }}>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'நிறுவனத்தின் பெயர் *' : 'Company Display Name *'}</label>
                <input className="input" required disabled={!canWrite} value={orgName} onChange={(e) => setOrgName(e.target.value)} />
              </div>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'தொடர்பு தொலைபேசி' : 'Contact Phone'}</label>
                <input className="input" disabled={!canWrite} value={orgPhone} onChange={(e) => setOrgPhone(e.target.value)} placeholder="+91 98400 00000" />
              </div>
              <div className="col-8 form-group">
                <label className="form-label">{lang === 'ta' ? 'முகவரி' : 'Registered Address'}</label>
                <input className="input" disabled={!canWrite} value={orgAddress} onChange={(e) => setOrgAddress(e.target.value)} placeholder="Anna Salai, Chennai" />
              </div>
              <div className="col-4 form-group">
                <label className="form-label">{lang === 'ta' ? 'கடன் / ரசீது முன்னொட்டு' : 'Loan / Receipt Prefix'}</label>
                <input className="input" disabled={!canWrite} value={loanPrefix} onChange={(e) => setLoanPrefix(e.target.value)} placeholder="KAV-LN" />
              </div>
            </div>
            {canWrite && (
              <div className="row row-end">
                <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                  {savingProfile ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'விவரத்தை சேமி' : 'Save Profile')}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* 4. Role Approval Limits (Business Owner & Super Admin) */}
      {isOwnerOrSuper && limitConfigurableRoles.length > 0 && (section === 'all' || section === 'settings') && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title tamil-text">
                <ShieldCheck size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'பங்கு ஒப்புதல் வரம்புகள்' : 'Role Approval Limits'}
              </h2>
              <p className="card-subtitle tamil-text">
                {lang === 'ta'
                  ? 'கிளை மேலாளர் மற்றும் கடன் அதிகாரிகளுக்கான அதிகபட்ச கடன் ஒப்புதல் வரம்பை அமைக்கவும்.'
                  : 'Configure maximum loan principal approval limits for Branch Managers and Loan Officers.'}
              </p>
            </div>
          </div>
          <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{lang === 'ta' ? 'பங்கு' : 'Role'}</th>
                  <th>{lang === 'ta' ? 'பதிவு வரம்பு' : 'Record Scope'}</th>
                  <th>{lang === 'ta' ? 'ஒப்புதல் வரம்பு (₹)' : 'Approval Limit (₹)'}</th>
                  {canWrite && <th>{lang === 'ta' ? 'செயல்' : 'Action'}</th>}
                </tr>
              </thead>
              <tbody>
                {limitConfigurableRoles.map((r) => (
                  <tr key={r.id}>
                    <td className="cell-strong">{r.name}</td>
                    <td>
                      <span className="pill-meta" style={{ textTransform: 'uppercase' }}>{r.record_scope}</span>
                    </td>
                    <td style={{ maxWidth: 200 }}>
                      {canWrite ? (
                        <input
                          type="number"
                          min={0}
                          className="input"
                          value={limitDrafts[r.id] ?? String(r.approval_limit ?? 0)}
                          onChange={(e) => setLimitDrafts({ ...limitDrafts, [r.id]: e.target.value })}
                        />
                      ) : (
                        <strong className="tabular">{formatINR(r.approval_limit ?? 0)}</strong>
                      )}
                    </td>
                    {canWrite && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          disabled={savingRoleId === r.id}
                          onClick={() => handleSaveRoleLimit(r)}
                        >
                          {savingRoleId === r.id ? '...' : (lang === 'ta' ? 'சேமி' : 'Update')}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Staff Provisioning & Directory */}
      {(canCreateUsers || canViewUsers) && (section === 'all' || section === 'branches') && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title tamil-text">
                <UserPlus size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'பணியாளர் கணக்குகள் & குழுக்கள்' : 'Staff Accounts & Provisioning'}
              </h2>
              <p className="card-subtitle tamil-text">
                {lang === 'ta'
                  ? 'புதிய பணியாளர்களைச் சேர்த்து, அவர்களின் கிளை மற்றும் பங்கு அணுகலை நிர்வகிக்கவும்.'
                  : 'Create staff accounts, assign branches, and manage active/deactivated status.'}
              </p>
            </div>
          </div>

          {canCreateUsers && (
            <>
              {userError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={16} />
                  <span>{userError}</span>
                </div>
              )}

              {provisionedCreds && (
                <div className="alert alert-success" style={{ marginBottom: 14, flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                  <div className="row row-between" style={{ width: '100%' }}>
                    <strong>
                      {lang === 'ta'
                        ? 'பணியாளர் கணக்கு உருவாக்கப்பட்டது!'
                        : 'Staff Account Created — Share these credentials'}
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
                  <div className="col-4 form-group">
                    <label className="form-label">{lang === 'ta' ? 'பங்கு (Role) *' : 'Role *'}</label>
                    <select className="select" value={staffRole} onChange={(e) => setStaffRole(e.target.value)}>
                      {roles.map((r) => (
                        <option key={r.slug} value={r.slug}>
                          {r.name} ({r.record_scope})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-4 form-group">
                    <label className="form-label">{lang === 'ta' ? 'கிளை (Branch)' : 'Assigned Branch'}</label>
                    <select className="select" value={staffBranchId} onChange={(e) => setStaffBranchId(e.target.value)}>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  {['branch_manager', 'loan_officer'].includes(staffRole) && (
                    <div className="col-4 form-group">
                      <label className="form-label">
                        {lang === 'ta' ? 'ஒப்புதல் வரம்பு (விருப்பம், ₹)' : 'Approval Limit Override (₹, optional)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        className="input"
                        placeholder={String(selectedRolePreview?.approval_limit ?? 0)}
                        value={staffApprovalLimit}
                        onChange={(e) => setStaffApprovalLimit(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {/* Read-only preview of what modules/scope this role can access */}
                {selectedRolePreview && (
                  <div
                    style={{
                      padding: '10px 12px',
                      marginBottom: 14,
                      borderRadius: 'var(--radius)',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-elevated)',
                    }}
                  >
                    <div className="text-xs muted" style={{ marginBottom: 6 }}>
                      {lang === 'ta' ? 'பங்கு அணுகல் முன்னோட்டம்:' : 'Role Access Preview:'}{' '}
                      <strong style={{ color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                        {selectedRolePreview.record_scope} scope
                      </strong>
                    </div>
                    <div className="row row-wrap" style={{ gap: 5 }}>
                      {(selectedRolePreview.modules || []).map((m) => (
                        <span key={m} className="chip" style={{ fontSize: 11, padding: '2px 8px' }}>
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="row row-end">
                  <button type="submit" className="btn btn-primary" disabled={creatingUser}>
                    <UserPlus size={15} />
                    {creatingUser
                      ? lang === 'ta' ? 'உருவாக்குகிறது...' : 'Creating...'
                      : lang === 'ta' ? 'பயனர் கணக்கு உருவாக்கு' : 'Create User Account'}
                  </button>
                </div>
              </form>
            </>
          )}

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
                      {isOwnerOrSuper && canWrite && <th>{lang === 'ta' ? 'செயல்கள்' : 'Actions'}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                    {staffUsers.map((u) => {
                      const isSelf = u.id === user?.id;
                      const isTargetSuperAdmin = ['super_admin', 'platform_super_admin'].includes(u.role_slug || u.role);
                      const canManageTarget = isSuperAdminUser || !isTargetSuperAdmin;
                      const active = u.is_active !== false;
                      return (
                        <m.tr
                          key={u.id}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, x: -10 }}
                          transition={springs.list}
                        >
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
                          {isOwnerOrSuper && canWrite && (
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
                        </m.tr>
                      );
                    })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Super Admin: Create Organization & Business Admin Modal */}
      {showCreateOrg && isSuperAdminUser && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setShowCreateOrg(false)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title tamil-text">
                  {lang === 'ta' ? 'புதிய நிறுவனம் & வணிக நிர்வாகி' : 'Create Organization & Business Admin'}
                </h2>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setShowCreateOrg(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateOrganization}>
              {createOrgError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={16} />
                  <span>{createOrgError}</span>
                </div>
              )}
              <div className="grid-12" style={{ gap: 12, marginBottom: 14 }}>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'நிறுவனத்தின் பெயர் *' : 'Organization Name *'}</label>
                  <input
                    className="input"
                    required
                    value={orgForm.name}
                    onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                    placeholder="Cauvery Capital Pvt Ltd"
                  />
                </div>
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'முதன்மை கிளை *' : 'Primary Branch Name *'}</label>
                  <input
                    className="input"
                    required
                    value={orgForm.branch_name}
                    onChange={(e) => setOrgForm({ ...orgForm, branch_name: e.target.value })}
                  />
                </div>
                <div className="col-2 form-group">
                  <label className="form-label">{lang === 'ta' ? 'குறியீடு *' : 'Code *'}</label>
                  <input
                    className="input"
                    required
                    value={orgForm.branch_code}
                    onChange={(e) => setOrgForm({ ...orgForm, branch_code: e.target.value })}
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'இயக்க முறை' : 'Operating Mode Preset'}</label>
                  <select
                    className="select"
                    value={orgForm.operating_mode}
                    onChange={(e) => {
                      const mode = e.target.value;
                      setOrgForm({
                        ...orgForm,
                        operating_mode: mode,
                        enabled_modules: MODE_DEFAULT_MODULES[mode] || MODE_DEFAULT_MODULES.medium,
                      });
                    }}
                  >
                    {OPERATING_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {lang === 'ta' ? m.taTitle : m.enTitle}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'நாணயம்' : 'Currency'}</label>
                  <input className="input" value={orgForm.currency} onChange={(e) => setOrgForm({ ...orgForm, currency: e.target.value })} />
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">{lang === 'ta' ? 'செயல்படுத்தப்பட்ட தொகுதிகள்' : 'Enabled Modules'}</label>
                  <div className="row row-wrap" style={{ gap: 8 }}>
                    {ALL_MODULES.map((m) => {
                      const checked = orgForm.enabled_modules.includes(m.id);
                      return (
                        <label key={m.id} className="chip" style={{ cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={m.id === 'settings'}
                            onChange={() => {
                              const next = checked
                                ? orgForm.enabled_modules.filter((id) => id !== m.id)
                                : [...orgForm.enabled_modules, m.id];
                              setOrgForm({ ...orgForm, enabled_modules: next });
                            }}
                          />
                          <span>{lang === 'ta' ? m.ta : m.en}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'உரிமையாளர் பெயர் *' : 'Business Owner Name *'}</label>
                  <input
                    className="input"
                    required
                    value={orgForm.owner_name}
                    onChange={(e) => setOrgForm({ ...orgForm, owner_name: e.target.value })}
                  />
                </div>
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'உரிமையாளர் மின்னஞ்சல் *' : 'Owner Email *'}</label>
                  <input
                    type="email"
                    className="input"
                    required
                    value={orgForm.owner_email}
                    onChange={(e) => setOrgForm({ ...orgForm, owner_email: e.target.value })}
                  />
                </div>
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'ஆரம்ப கடவுச்சொல் *' : 'Initial Password *'}</label>
                  <input
                    type="password"
                    className="input"
                    required
                    minLength={6}
                    value={orgForm.owner_password}
                    onChange={(e) => setOrgForm({ ...orgForm, owner_password: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateOrg(false)}>
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={creatingOrg}>
                  {creatingOrg ? (lang === 'ta' ? 'உருவாக்குகிறது...' : 'Creating...') : (lang === 'ta' ? 'நிறுவனம் உருவாக்கு' : 'Create Organization')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Super Admin: Edit Org Mode & Modules Modal */}
      {editOrgTarget && isSuperAdminUser && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setEditOrgTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{lang === 'ta' ? 'இயக்க முறை & தொகுதிகள்' : 'Edit Mode & Modules'}</h2>
                <div className="modal-subtitle">{editOrgTarget.name}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setEditOrgTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEditOrg}>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label className="form-label">{lang === 'ta' ? 'இயக்க முறை' : 'Operating Mode'}</label>
                <select
                  className="select"
                  value={editOrgMode}
                  onChange={(e) => {
                    const mode = e.target.value;
                    setEditOrgMode(mode);
                    setEditOrgModules(MODE_DEFAULT_MODULES[mode] || MODE_DEFAULT_MODULES.medium);
                  }}
                >
                  {OPERATING_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'ta' ? m.taTitle : m.enTitle}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">{lang === 'ta' ? 'செயல்படுத்தப்பட்ட தொகுதிகள்' : 'Enabled Modules'}</label>
                <div className="row row-wrap" style={{ gap: 8 }}>
                  {ALL_MODULES.map((m) => {
                    const checked = editOrgModules.includes(m.id);
                    return (
                      <label key={m.id} className="chip" style={{ cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={m.id === 'settings'}
                          onChange={() => {
                            setEditOrgModules(
                              checked ? editOrgModules.filter((id) => id !== m.id) : [...editOrgModules, m.id]
                            );
                          }}
                        />
                        <span>{lang === 'ta' ? m.ta : m.en}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditOrgTarget(null)}>
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingOrgEdit}>
                  {savingOrgEdit ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'சேமி' : 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Edit Staff Modal */}
      {editTargetUser && (
          <ModalPortal>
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
        </ModalPortal>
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
