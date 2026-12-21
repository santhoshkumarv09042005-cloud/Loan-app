import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Pencil,
  Eye,
  X,
  AlertTriangle,
  CheckCircle2,
  Copy,
  UserX,
  UserCheck,
  Users,
  GitBranch,
  FileSpreadsheet,
  ArrowRightCircle,
  Search,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { Skeleton, EmptyState } from './ui';
import ReasonModal from './ReasonModal';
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

export default function OrganizationsView({ lang = 'en', showSummary = false, onEnterWorkspace, openCreateTrigger = 0 }) {
  const { user, refreshWorkspace, enterManagedOrg } = useWorkspace();
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create Organization Wizard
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

  // Organization Detail View
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Edit Organization Modal
  const [editOrg, setEditOrg] = useState(null);
  const [editOrgForm, setEditOrgForm] = useState({
    name: '',
    phone: '',
    address: '',
    receipt_prefix: '',
    status: 'active',
    operating_mode: 'medium',
    enabled_modules: [],
  });
  const [savingOrg, setSavingOrg] = useState(false);
  const [editOrgError, setEditOrgError] = useState('');

  // Edit / Deactivate Staff inside Organization Detail
  const [editStaff, setEditStaff] = useState(null);
  const [editStaffForm, setEditStaffForm] = useState({ name: '', role_slug: '', branch_id: '', password: '' });
  const [editStaffError, setEditStaffError] = useState('');
  const [staffBusy, setStaffBusy] = useState(false);
  const [reasonModalState, setReasonModalState] = useState(null);
  const [reasonError, setReasonError] = useState('');

  // Support Access Modal
  const [supportTargetOrg, setSupportTargetOrg] = useState(null);
  const [supportForm, setSupportForm] = useState({ reason: '', scope: 'read_only', duration_minutes: 30 });
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState('');

  function openSupportAccessModal(org) {
    setSupportTargetOrg(org);
    setSupportForm({ reason: '', scope: 'read_only', duration_minutes: 30 });
    setSupportError('');
  }

  async function handleStartSupportAccess(e) {
    e.preventDefault();
    if (!supportTargetOrg) return;
    if ((supportForm.reason || '').trim().length < 5) {
      setSupportError(lang === 'ta' ? 'குறைந்தது 5 எழுத்துகள் கொண்ட காரணம் தேவை.' : 'Please provide a reason (at least 5 characters).');
      return;
    }
    setSupportBusy(true);
    setSupportError('');
    try {
      await enterManagedOrg(supportTargetOrg, supportForm);
      setSupportTargetOrg(null);
      onEnterWorkspace?.();
    } catch (err) {
      setSupportError(err.message);
    } finally {
      setSupportBusy(false);
    }
  }

  async function loadOrganizations() {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/organizations');
      setOrgs(res.organizations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrganizations();
  }, []);

  useEffect(() => {
    if (openCreateTrigger > 0) {
      setShowCreateOrg(true);
    }
  }, [openCreateTrigger]);

  const filteredOrgs = orgs.filter((org) => {
    if (modeFilter !== 'all' && org.operating_mode !== modeFilter) return false;
    const statusVal = org.status === 'suspended' ? 'suspended' : 'active';
    if (statusFilter !== 'all' && statusVal !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${org.name || ''} ${org.slug || ''} ${org.owner_name || ''} ${org.owner_email || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  async function openOrgDetail(orgId) {
    setDetailLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/organizations/${orgId}`);
      setDetailData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailLoading(false);
    }
  }

  function startEditOrg(org) {
    setEditOrg(org);
    setEditOrgForm({
      name: org.name || '',
      phone: org.phone || org.settings?.phone || '',
      address: org.address || org.settings?.address || '',
      receipt_prefix: org.receipt_prefix || org.settings?.loan_prefix || '',
      status: org.status || 'active',
      operating_mode: org.operating_mode || 'medium',
      enabled_modules: Array.isArray(org.enabled_modules)
        ? org.enabled_modules
        : MODE_DEFAULT_MODULES[org.operating_mode] || MODE_DEFAULT_MODULES.medium,
    });
    setEditOrgError('');
  }

  async function handleSaveEditOrg(e) {
    e.preventDefault();
    if (!editOrg) return;
    setSavingOrg(true);
    setEditOrgError('');
    setMessage('');
    try {
      await apiFetch(`/organizations/${editOrg.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editOrgForm),
      });
      const updatedOrgId = editOrg.id;
      setEditOrg(null);
      setMessage(lang === 'ta' ? 'நிறுவன விவரங்கள் புதுப்பிக்கப்பட்டன.' : 'Organization updated successfully.');
      await loadOrganizations();
      if (detailData?.organization?.id === updatedOrgId) {
        await openOrgDetail(updatedOrgId);
      }
      if (user?.organization_id === updatedOrgId) {
        await refreshWorkspace();
      }
    } catch (err) {
      setEditOrgError(err.message);
    } finally {
      setSavingOrg(false);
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

  async function handleSaveStaffEdit(e) {
    e.preventDefault();
    if (!editStaff) return;
    setStaffBusy(true);
    setEditStaffError('');
    try {
      const payload = {
        full_name: editStaffForm.name,
        branch_id: editStaffForm.branch_id ? Number(editStaffForm.branch_id) : undefined,
      };
      if (editStaff.id !== user?.id && editStaffForm.role_slug) {
        payload.role_slug = editStaffForm.role_slug;
      }
      if (editStaffForm.password && editStaffForm.password.trim() !== '') {
        payload.password = editStaffForm.password;
      }
      await apiFetch(`/users/${editStaff.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditStaff(null);
      if (detailData?.organization?.id) {
        await openOrgDetail(detailData.organization.id);
      }
    } catch (err) {
      setEditStaffError(err.message);
    } finally {
      setStaffBusy(false);
    }
  }

  async function handleConfirmStaffStatus(reason) {
    if (!reasonModalState) return;
    setStaffBusy(true);
    setReasonError('');
    try {
      const { mode, targetUser } = reasonModalState;
      await apiFetch(`/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: mode === 'reactivate', reason }),
      });
      setReasonModalState(null);
      if (detailData?.organization?.id) {
        await openOrgDetail(detailData.organization.id);
      }
    } catch (err) {
      setReasonError(err.message);
    } finally {
      setStaffBusy(false);
    }
  }

  const totalStaff = orgs.reduce((acc, o) => acc + Number(o.staff_count || o.user_count || 0), 0);
  const totalCustomers = orgs.reduce((acc, o) => acc + Number(o.customers_count || 0), 0);
  const totalActiveLoans = orgs.reduce((acc, o) => acc + Number(o.active_loans_count || 0), 0);

  return (
    <div className="stack stack-gap-4">
      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={17} />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="alert alert-danger">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      {showSummary && (
        <div className="grid-12">
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'மொத்த நிறுவனங்கள்' : 'Organizations'}</span>
            <span className="stat-tile-value">{orgs.length}</span>
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'மொத்த பணியாளர்கள்' : 'Total Staff'}</span>
            <span className="stat-tile-value">{totalStaff}</span>
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'வாடிக்கையாளர்கள்' : 'Total Customers'}</span>
            <span className="stat-tile-value">{totalCustomers}</span>
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'செயலில் கடன்கள்' : 'Active Loans'}</span>
            <span className="stat-tile-value">{totalActiveLoans}</span>
          </div>
        </div>
      )}

      {onboardedCreds && (
        <div className="alert alert-success" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
          <div className="row row-between" style={{ width: '100%' }}>
            <strong>
              {lang === 'ta' ? 'நிறுவனம் & வணிக நிர்வாகி உருவாக்கப்பட்டது!' : 'Organization & Business Admin Created'}
            </strong>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() =>
                navigator.clipboard.writeText(
                  `Organization: ${onboardedCreds.organization}\nEmail: ${onboardedCreds.email}\nPassword: ${onboardedCreds.initial_password}`
                )
              }
            >
              <Copy size={12} /> Copy
            </button>
          </div>
          <div className="text-sm tabular">
            Org: <strong>{onboardedCreds.organization}</strong> • Login: <strong>{onboardedCreds.email}</strong> • Password: <strong>{onboardedCreds.initial_password}</strong>
          </div>
        </div>
      )}

      {/* Organizations Directory */}
      <div className="card card-flush">
        <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="row row-gap-2">
            <Building2 size={18} style={{ color: 'var(--primary)' }} />
            <strong className="text-md tamil-text">
              {lang === 'ta' ? 'தள நிறுவனங்கள்' : 'Platform Organizations'} ({filteredOrgs.length})
            </strong>
          </div>
          <div className="row row-gap-2 row-wrap" style={{ marginLeft: 'auto' }}>
            <div style={{ position: 'relative', minWidth: 200 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input"
                style={{ paddingLeft: 30, height: 36, fontSize: 13 }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'ta' ? 'நிறுவனம் / உரிமையாளர் தேடு...' : 'Search org or owner...'}
              />
            </div>
            <select
              className="select"
              style={{ height: 36, fontSize: 13, width: 'auto', minWidth: 120 }}
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              aria-label="Filter by mode"
            >
              <option value="all">{lang === 'ta' ? 'அனைத்து முறை' : 'All Modes'}</option>
              <option value="solo">Solo</option>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="enterprise">Enterprise</option>
            </select>
            <select
              className="select"
              style={{ height: 36, fontSize: 13, width: 'auto', minWidth: 120 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">{lang === 'ta' ? 'அனைத்து நிலை' : 'All Status'}</option>
              <option value="active">{lang === 'ta' ? 'செயலில்' : 'Active'}</option>
              <option value="suspended">{lang === 'ta' ? 'நிறுத்தப்பட்டது' : 'Suspended'}</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={() => setShowCreateOrg(true)}>
              <Plus size={15} />
              {lang === 'ta' ? 'புதிய நிறுவனம் உருவாக்கு' : 'Create Organization & Business Admin'}
            </button>
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div style={{ padding: 24 }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} style={{ marginBottom: 10 }}>
                  <Skeleton height={22} />
                </div>
              ))}
            </div>
          ) : filteredOrgs.length === 0 ? (
            <EmptyState icon={Building2} title={lang === 'ta' ? 'நிறுவனங்கள் இல்லை' : 'No organizations found'} />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>{lang === 'ta' ? 'நிறுவனம்' : 'Organization'}</th>
                  <th>{lang === 'ta' ? 'வணிக உரிமையாளர்' : 'Business Owner'}</th>
                  <th>{lang === 'ta' ? 'இயக்க முறை' : 'Mode'}</th>
                  <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                  <th>{lang === 'ta' ? 'கிளை / பணியாளர் / வாடிக்கையாளர்' : 'Branches / Staff / Customers'}</th>
                  <th>{lang === 'ta' ? 'செயல்கள்' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrgs.map((org) => {
                  const isSuspended = org.status === 'suspended';
                  return (
                    <tr key={org.id} style={{ cursor: 'pointer' }} onClick={() => openOrgDetail(org.id)}>
                      <td>
                        <div className="cell-strong">{org.name}</div>
                        <div className="cell-sub">{org.slug} • {org.currency || 'INR'}</div>
                      </td>
                      <td>
                        <div className="text-sm font-medium">{org.owner_name || '—'}</div>
                        <div className="cell-sub">{org.owner_email || '—'}</div>
                      </td>
                      <td>
                        <span className="pill-meta pill-meta-primary" style={{ textTransform: 'uppercase' }}>
                          {org.operating_mode}
                        </span>
                      </td>
                      <td>
                        <span className={`badge badge-dot ${isSuspended ? 'badge-overdue' : 'badge-active'}`}>
                          {isSuspended ? (lang === 'ta' ? 'நிறுத்தப்பட்டது' : 'Suspended') : (lang === 'ta' ? 'செயலில்' : 'Active')}
                        </span>
                      </td>
                      <td className="tabular text-sm">
                        {org.branches_count ?? org.branch_count ?? 0} / {org.staff_count ?? org.user_count ?? 0} / {org.customers_count ?? 0}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row row-gap-2" style={{ whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn btn-xs btn-primary"
                            onClick={() => openSupportAccessModal(org)}
                          >
                            <ArrowRightCircle size={13} />
                            {lang === 'ta' ? 'பணியிடத்தை நிர்வகி' : 'Manage Workspace'}
                          </button>
                          <button type="button" className="btn btn-xs btn-secondary" onClick={() => openOrgDetail(org.id)}>
                            <Eye size={13} />
                            {lang === 'ta' ? 'பார்' : 'Inspect'}
                          </button>
                          <button type="button" className="btn btn-xs btn-secondary" onClick={() => startEditOrg(org)}>
                            <Pencil size={13} />
                            {lang === 'ta' ? 'திருத்து' : 'Edit'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Organization Detail Modal */}
      {(detailData || detailLoading) && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setDetailData(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            {detailLoading ? (
              <div style={{ padding: 24 }}>
                <Skeleton height={28} width="50%" />
                <div style={{ marginTop: 14 }}>
                  <Skeleton height={160} />
                </div>
              </div>
            ) : (
              detailData && (
                <>
                  <div className="modal-header">
                    <div>
                      <div className="row row-gap-2 row-wrap">
                        <h2 className="modal-title">{detailData.organization.name}</h2>
                        <span className="pill-meta pill-meta-primary" style={{ textTransform: 'uppercase' }}>
                          {detailData.organization.operating_mode}
                        </span>
                        <span
                          className={`badge badge-dot ${
                            detailData.organization.status === 'suspended' ? 'badge-overdue' : 'badge-active'
                          }`}
                        >
                          {detailData.organization.status === 'suspended' ? 'Suspended' : 'Active'}
                        </span>
                      </div>
                      <div className="modal-subtitle">
                        {detailData.organization.slug} • {detailData.organization.currency}
                        {detailData.organization.phone ? ` • ${detailData.organization.phone}` : ''}
                      </div>
                    </div>
                    <div className="row row-gap-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          const target = detailData.organization;
                          setDetailData(null);
                          openSupportAccessModal(target);
                        }}
                      >
                        <ArrowRightCircle size={14} />
                        {lang === 'ta' ? 'பணியிடத்தை நிர்வகி' : 'Manage Workspace'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => startEditOrg(detailData.organization)}
                      >
                        <Pencil size={14} />
                        {lang === 'ta' ? 'நிறுவனம் திருத்து' : 'Edit Organization'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm btn-icon"
                        onClick={() => setDetailData(null)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Quick Summary Tiles */}
                  <div className="grid-12" style={{ marginBottom: 16 }}>
                    <div className="col-4 stat-tile">
                      <span className="stat-tile-label"><GitBranch size={11} /> Branches</span>
                      <span className="stat-tile-value">{detailData.branches?.length || 0}</span>
                    </div>
                    <div className="col-4 stat-tile">
                      <span className="stat-tile-label"><Users size={11} /> Staff</span>
                      <span className="stat-tile-value">{detailData.staff?.length || 0}</span>
                    </div>
                    <div className="col-4 stat-tile">
                      <span className="stat-tile-label"><FileSpreadsheet size={11} /> Active Loans</span>
                      <span className="stat-tile-value">{detailData.organization.active_loans_count || 0}</span>
                    </div>
                  </div>

                  {/* Business Owner & Staff List */}
                  <h3 className="text-md font-semibold" style={{ margin: '8px 0 10px' }}>
                    {lang === 'ta' ? 'வணிக உரிமையாளர் & பணியாளர்கள்' : 'Business Owner & Staff'} ({detailData.staff?.length || 0})
                  </h3>
                  <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{lang === 'ta' ? 'பெயர்' : 'Name'}</th>
                          <th>{lang === 'ta' ? 'பங்கு' : 'Role'}</th>
                          <th>{lang === 'ta' ? 'கிளை' : 'Branch'}</th>
                          <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                          <th>{lang === 'ta' ? 'செயல்கள்' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(detailData.staff || []).map((st) => {
                          const active = st.is_active !== false;
                          const isSelf = st.id === user?.id;
                          return (
                            <tr key={st.id}>
                              <td>
                                <div className="cell-strong">{st.name}</div>
                                <div className="cell-sub">{st.email}</div>
                              </td>
                              <td><span className="pill-meta">{st.role_name || st.role}</span></td>
                              <td className="muted">{st.branch_name || '—'}</td>
                              <td>
                                <span className={`badge badge-dot ${active ? 'badge-active' : 'badge-overdue'}`}>
                                  {active ? 'Active' : 'Deactivated'}
                                </span>
                              </td>
                              <td>
                                <div className="row row-gap-2" style={{ whiteSpace: 'nowrap' }}>
                                  <button
                                    type="button"
                                    className="btn btn-xs btn-secondary"
                                    onClick={() => {
                                      setEditStaff(st);
                                      setEditStaffForm({
                                        name: st.name || '',
                                        role_slug: st.role_slug || st.role || 'business_owner',
                                        branch_id: st.branch_id ? String(st.branch_id) : '',
                                        password: '',
                                      });
                                      setEditStaffError('');
                                    }}
                                  >
                                    <Pencil size={12} /> Edit
                                  </button>
                                  {!isSelf && (
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-secondary"
                                      onClick={() => {
                                        setReasonModalState({
                                          mode: active ? 'deactivate' : 'reactivate',
                                          targetUser: st,
                                        });
                                        setReasonError('');
                                      }}
                                    >
                                      {active ? <UserX size={12} /> : <UserCheck size={12} />}
                                      {active ? 'Deactivate' : 'Reactivate'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            )}
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Edit Organization Modal */}
      {editOrg && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setEditOrg(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{lang === 'ta' ? 'நிறுவனம் திருத்து' : 'Edit Organization'}</h2>
                <div className="modal-subtitle">{editOrg.slug}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setEditOrg(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEditOrg}>
              {editOrgError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={16} />
                  <span>{editOrgError}</span>
                </div>
              )}
              <div className="grid-12" style={{ gap: 12, marginBottom: 14 }}>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'நிறுவனத்தின் பெயர் *' : 'Organization Name *'}</label>
                  <input
                    className="input"
                    required
                    value={editOrgForm.name}
                    onChange={(e) => setEditOrgForm({ ...editOrgForm, name: e.target.value })}
                  />
                </div>
                <div className="col-3 form-group">
                  <label className="form-label">{lang === 'ta' ? 'நிலை' : 'Status'}</label>
                  <select
                    className="select"
                    value={editOrgForm.status}
                    onChange={(e) => setEditOrgForm({ ...editOrgForm, status: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div className="col-3 form-group">
                  <label className="form-label">{lang === 'ta' ? 'இயக்க முறை' : 'Operating Mode'}</label>
                  <select
                    className="select"
                    value={editOrgForm.operating_mode}
                    onChange={(e) => {
                      const mode = e.target.value;
                      setEditOrgForm({
                        ...editOrgForm,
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
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'தொலைபேசி' : 'Contact Phone'}</label>
                  <input
                    className="input"
                    value={editOrgForm.phone}
                    onChange={(e) => setEditOrgForm({ ...editOrgForm, phone: e.target.value })}
                  />
                </div>
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'ரசீது முன்னொட்டு' : 'Receipt Prefix'}</label>
                  <input
                    className="input"
                    value={editOrgForm.receipt_prefix}
                    onChange={(e) => setEditOrgForm({ ...editOrgForm, receipt_prefix: e.target.value })}
                  />
                </div>
                <div className="col-4 form-group">
                  <label className="form-label">{lang === 'ta' ? 'முகவரி' : 'Address'}</label>
                  <input
                    className="input"
                    value={editOrgForm.address}
                    onChange={(e) => setEditOrgForm({ ...editOrgForm, address: e.target.value })}
                  />
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">{lang === 'ta' ? 'செயல்படுத்தப்பட்ட தொகுதிகள்' : 'Enabled Modules'}</label>
                  <div className="row row-wrap" style={{ gap: 8 }}>
                    {ALL_MODULES.map((m) => {
                      const checked = editOrgForm.enabled_modules.includes(m.id);
                      return (
                        <label key={m.id} className="chip" style={{ cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={m.id === 'settings'}
                            onChange={() => {
                              const next = checked
                                ? editOrgForm.enabled_modules.filter((id) => id !== m.id)
                                : [...editOrgForm.enabled_modules, m.id];
                              setEditOrgForm({ ...editOrgForm, enabled_modules: next });
                            }}
                          />
                          <span>{lang === 'ta' ? m.ta : m.en}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditOrg(null)} disabled={savingOrg}>
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingOrg}>
                  {savingOrg ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'சேமி' : 'Save Organization')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Create Organization & Business Admin Modal */}
      {showCreateOrg && (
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
                  <input
                    className="input"
                    value={orgForm.currency}
                    onChange={(e) => setOrgForm({ ...orgForm, currency: e.target.value })}
                  />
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

      {/* Edit Staff / Business Owner inside Org Detail */}
      {editStaff && detailData && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setEditStaff(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{lang === 'ta' ? 'பயனர் திருத்து' : 'Edit User'}</h2>
                <div className="modal-subtitle">{editStaff.email}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setEditStaff(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveStaffEdit}>
              {editStaffError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={16} />
                  <span>{editStaffError}</span>
                </div>
              )}
              <div className="grid-12" style={{ gap: 12 }}>
                <div className="col-12 form-group">
                  <label className="form-label">Full Name *</label>
                  <input
                    className="input"
                    required
                    value={editStaffForm.name}
                    onChange={(e) => setEditStaffForm({ ...editStaffForm, name: e.target.value })}
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">Role</label>
                  <select
                    className="select"
                    value={editStaffForm.role_slug}
                    disabled={editStaff.id === user?.id}
                    onChange={(e) => setEditStaffForm({ ...editStaffForm, role_slug: e.target.value })}
                  >
                    {(detailData.roles || []).map((r) => (
                      <option key={r.slug} value={r.slug}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">Branch</label>
                  <select
                    className="select"
                    value={editStaffForm.branch_id}
                    onChange={(e) => setEditStaffForm({ ...editStaffForm, branch_id: e.target.value })}
                  >
                    {(detailData.branches || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">Reset Password (Optional)</label>
                  <input
                    type="password"
                    className="input"
                    minLength={6}
                    placeholder="Leave blank to keep existing"
                    value={editStaffForm.password}
                    onChange={(e) => setEditStaffForm({ ...editStaffForm, password: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditStaff(null)} disabled={staffBusy}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={staffBusy}>
                  {staffBusy ? 'Saving...' : 'Save Changes'}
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
            reasonModalState.mode === 'deactivate'
              ? (lang === 'ta' ? 'பயனர் கணக்கை முடக்கவா?' : 'Deactivate Account?')
              : (lang === 'ta' ? 'பயனர் கணக்கை செயல்படுத்தவா?' : 'Reactivate Account?')
          }
          subtitle={`${reasonModalState.targetUser.name} (${reasonModalState.targetUser.email})`}
          confirmLabel={reasonModalState.mode === 'deactivate' ? 'Deactivate' : 'Reactivate'}
          confirmTone={reasonModalState.mode === 'reactivate' ? 'btn-primary' : 'btn-danger'}
          busy={staffBusy}
          error={reasonError}
          onClose={() => setReasonModalState(null)}
          onConfirm={handleConfirmStaffStatus}
        />
      )}

      {supportTargetOrg && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => !supportBusy && setSupportTargetOrg(null)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">
                  {lang === 'ta' ? 'ஆதரவு அணுகலைத் தொடங்கு' : 'Start Support Access'}
                </h2>
                <div className="modal-subtitle">{supportTargetOrg.name}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => !supportBusy && setSupportTargetOrg(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleStartSupportAccess}>
              <div className="modal-body stack stack-gap-3">
                {supportError && (
                  <div className="alert alert-danger">
                    <AlertTriangle size={16} />
                    <span>{supportError}</span>
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">{lang === 'ta' ? 'அணுகலுக்கான காரணம் *' : 'Reason for Access *'}</label>
                  <textarea
                    className="input"
                    rows={3}
                    placeholder={lang === 'ta' ? 'எ.கா., கடன் ஒப்புதல் வரம்பு சிக்கலை ஆய்வு செய்தல்' : 'e.g., Investigating loan approval limit issue'}
                    value={supportForm.reason}
                    onChange={(e) => setSupportForm((f) => ({ ...f, reason: e.target.value }))}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{lang === 'ta' ? 'அணுகல் வரம்பு' : 'Access Scope'}</label>
                  <select
                    className="select"
                    value={supportForm.scope}
                    onChange={(e) => setSupportForm((f) => ({ ...f, scope: e.target.value }))}
                  >
                    <option value="read_only">{lang === 'ta' ? 'படிக்க மட்டும் (Read-Only Inspection)' : 'Read-Only Inspection'}</option>
                    <option value="full_support">{lang === 'ta' ? 'முழு ஆதரவு (Full Support Access)' : 'Full Support Access (Edit Enabled)'}</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{lang === 'ta' ? 'கால அளவு' : 'Duration'}</label>
                  <select
                    className="select"
                    value={supportForm.duration_minutes}
                    onChange={(e) => setSupportForm((f) => ({ ...f, duration_minutes: Number(e.target.value) }))}
                  >
                    <option value={15}>15 mins</option>
                    <option value={30}>30 mins</option>
                    <option value={60}>60 mins</option>
                  </select>
                </div>
                <div className="text-xs muted">
                  {lang === 'ta'
                    ? 'இந்த அமர்வு தணிக்கை பதிவுகளில் பதிவு செய்யப்படும் மற்றும் வணிக உரிமையாளரால் ரத்து செய்யப்படலாம்.'
                    : 'This session is logged in audit logs and can be revoked at any time by the Business Owner.'}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={supportBusy} onClick={() => setSupportTargetOrg(null)}>
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={supportBusy}>
                  {supportBusy ? (lang === 'ta' ? 'தொடங்குகிறது...' : 'Starting...') : (lang === 'ta' ? 'அணுகலைத் தொடங்கு' : 'Start Support Session')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
