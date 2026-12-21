import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Search, UserPlus, ShieldCheck, ShieldAlert, Phone, MapPin, X, Users, Inbox, Trash2, AlertTriangle, Pencil, UserX, UserCheck, KeyRound, Copy, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { Skeleton, EmptyState, ProgressBar, Money } from './ui';
import ReasonModal from './ReasonModal';
import { useToast } from '../context/ToastContext';
import { springs } from '../motion/config';
import { toUndoError } from '../utils/undoErrors';
import ModalPortal from './ModalPortal';

export default function CustomersView({ lang, refreshKey, onOpenAddCustomer }) {
  const { can, user, isReadOnlyMode } = useWorkspace();
  const { pushToast } = useToast();
  const t = translations[lang];
  const [customers, setCustomers] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const fetchSeq = useRef(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [reasonAction, setReasonAction] = useState(null); // { mode: 'delete' | 'deactivate' | 'reactivate', customer }
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    full_name: '',
    tamil_name: '',
    phone: '',
    city: '',
    address: '',
    notes: '',
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const roleSlug = user?.role || '';
  const isAgentOnly = roleSlug === 'collection_agent';
  const canEditCustomer = can('customers', 'edit') && roleSlug !== 'auditor';
  const canProvisionPortal = !isReadOnlyMode && ['super_admin', 'platform_super_admin', 'business_owner', 'branch_manager', 'loan_officer'].includes(roleSlug);
  const canDeleteCustomer =
    can('customers', 'delete') &&
    ['super_admin', 'platform_super_admin', 'business_owner'].includes(roleSlug);

  const [portalCreds, setPortalCreds] = useState(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState('');
  const [copiedPortalCreds, setCopiedPortalCreds] = useState(false);

  useEffect(() => {
    loadCustomers();
  }, [refreshKey]);

  async function loadCustomers(q = search, { silent = false } = {}) {
    const seq = ++fetchSeq.current;
    if (!silent) setLoading(true);
    try {
      const data = await apiFetch(`/customers${q ? `?search=${encodeURIComponent(q)}` : ''}`);
      // Ignore stale responses from earlier searches or an undo refresh.
      if (seq === fetchSeq.current) setCustomers(data);
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  }

  async function openDetail(id) {
    const data = await apiFetch(`/customers/${id}`);
    setDetail(data);
  }

  async function handleProvisionPortal(customerId) {
    setPortalBusy(true);
    setPortalError('');
    try {
      const res = await apiFetch(`/customers/${customerId}/portal-access`, {
        method: 'POST',
      });
      setPortalCreds(res);
      setCopiedPortalCreds(false);
      await openDetail(customerId);
    } catch (err) {
      setPortalError(err.message);
    } finally {
      setPortalBusy(false);
    }
  }

  async function handleSaveEditCustomer(e) {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');

    let payload;
    if (isAgentOnly) {
      payload = { notes: editForm.notes };
    } else {
      const trimmedName = String(editForm.full_name || '').trim().replace(/\s+/g, ' ');
      if (trimmedName.length < 3 || !/^[A-Za-z][A-Za-z\s.]{2,}$/.test(trimmedName)) {
        setEditError(
          lang === 'ta'
            ? 'முழுப் பெயர் குறைந்தது 3 எழுத்துகள் (ஆங்கில எழுத்துகள் மட்டுமே) இருக்க வேண்டும்.'
            : 'Full name must be at least 3 characters (letters, spaces, or dots only).'
        );
        return;
      }
      let digits = String(editForm.phone || '').trim().replace(/[\s\-()]/g, '');
      if (digits.startsWith('+91')) digits = digits.slice(3);
      else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
      else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
      if (!/^[6-9]\d{9}$/.test(digits)) {
        setEditError(
          lang === 'ta'
            ? '6-9 இல் தொடங்கும் சரியான 10 இலக்க இந்திய மொபைல் எண்ணை உள்ளிடவும்.'
            : 'Enter a valid 10-digit Indian mobile number starting with 6-9.'
        );
        return;
      }
      payload = {
        full_name: trimmedName,
        tamil_name: String(editForm.tamil_name || '').trim(),
        phone: digits,
        city: editForm.city,
        address: editForm.address,
        notes: editForm.notes,
      };
    }

    setSavingEdit(true);
    try {
      await apiFetch(`/customers/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const updatedId = editTarget.id;
      setEditTarget(null);
      await loadCustomers();
      if (detail?.customer?.id === updatedId) {
        await openDetail(updatedId);
      }
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmReasonAction(reason) {
    if (!reasonAction) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const { mode, customer } = reasonAction;
      if (mode === 'delete') {
        const result = await apiFetch(`/customers/${customer.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason }),
        });
        if (detail?.customer?.id === customer.id) setDetail(null);
        setReasonAction(null);
        setExpandedId((id) => (id === customer.id ? null : id));
        setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
        if (result?.undo?.token) {
          pushToast({
            id: `undo-customer-${customer.id}`,
            tone: 'info',
            duration: 15000,
            title: lang === 'ta' ? 'வாடிக்கையாளர் நீக்கப்பட்டார்' : 'Customer deleted',
            message: `${customer.full_name} (${customer.customer_code})`,
            busyLabel: lang === 'ta' ? 'மீட்டெடுக்கிறது…' : 'Restoring…',
            action: {
              label: lang === 'ta' ? 'செயல்தவிர்' : 'Undo',
              onClick: async () => {
                try {
                  await apiFetch(`/customers/${customer.id}/restore`, {
                    method: 'POST',
                    body: JSON.stringify({ undoToken: result.undo.token }),
                  });
                } catch (err) {
                  throw toUndoError(lang, err);
                }
                await loadCustomers(search, { silent: true });
                pushToast({
                  tone: 'success',
                  title: lang === 'ta' ? 'மீட்டெடுக்கப்பட்டது' : 'Customer restored',
                  message: customer.full_name,
                  duration: 3200,
                });
              },
            },
          });
        }
        return;
      } else if (mode === 'portal_disable' || mode === 'portal_enable') {
        await apiFetch(`/customers/${customer.id}/portal-access/status`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: mode === 'portal_enable', reason }),
        });
        if (detail?.customer?.id === customer.id) {
          await openDetail(customer.id);
        }
      } else {
        await apiFetch(`/customers/${customer.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: mode === 'reactivate', reason }),
        });
        if (detail?.customer?.id === customer.id) {
          await openDetail(customer.id);
        }
      }
      setReasonAction(null);
      await loadCustomers();
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="grid-12 customer-grid">
      <div className="col-12 card card-flush">
        <div className="table-toolbar">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadCustomers(search);
            }}
            className="row row-gap-2 grow"
            style={{ maxWidth: 460 }}
          >
            <div className="search-input-wrap grow">
              <Search size={15} />
              <input
                className="input"
                placeholder={lang === 'ta' ? 'பெயர், தமிழ் பெயர், நகரம், தொலைபேசி...' : 'Search name, Tamil name, city, phone...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className="btn btn-secondary" type="submit">
              {lang === 'ta' ? 'தேடு' : 'Search'}
            </button>
          </form>
          <div className="row row-gap-2 row-wrap">
            {!loading && (
              <span className="pill-meta">
                {customers.length} {lang === 'ta' ? 'வாடிக்கையாளர்கள்' : 'customers'}
              </span>
            )}
            {can('customers', 'create') && (
              <button className="btn btn-primary" onClick={onOpenAddCustomer}>
                <UserPlus size={16} strokeWidth={2} />
                {t.actions.addCustomer}
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="col-12 grid-12" style={{ gap: 0, display: 'grid' }}>
          <div className="grid-12">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="col-4 card"><Skeleton height={140} radius={10} /></div>
            ))}
          </div>
        </div>
      ) : customers.length === 0 ? (
        <div className="col-12 card">
          <EmptyState icon={Inbox} title={lang === 'ta' ? 'வாடிக்கையாளர்கள் இல்லை' : 'No customers found'} />
        </div>
      ) : (
        <AnimatePresence initial={false} mode="popLayout">
          {customers.map((c) => {
            const expanded = expandedId === c.id;
            const kycStatus = c.kyc_status || (c.kyc_verified ? 'verified' : 'pending');
            return (
              <m.article
                key={c.id}
                layout
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={springs.card}
                className="col-4 card customer-card"
              >
                <button
                  type="button"
                  className="customer-card-main"
                  onClick={() => openDetail(c.id)}
                  aria-label={`${lang === 'ta' ? 'வாடிக்கையாளர் விவரங்கள்' : 'View customer details'}: ${c.full_name}`}
                >
                  <div className="row row-between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
                    <div>
                      <div className="text-lg font-semibold">{c.full_name}</div>
                      {c.tamil_name && (
                        <div className="muted tamil-text text-sm">{c.tamil_name}</div>
                      )}
                    </div>
                    {kycStatus === 'verified' ? (
                      <span className="badge badge-paid">
                        <ShieldCheck size={12} />
                        {lang === 'ta' ? 'KYC சரி' : 'KYC Verified'}
                      </span>
                    ) : kycStatus === 'rejected' ? (
                      <span className="badge badge-overdue">
                        <ShieldAlert size={12} />
                        {lang === 'ta' ? 'KYC நிராகரிப்பு' : 'KYC Rejected'}
                      </span>
                    ) : (
                      <span className="badge badge-warning">
                        <ShieldAlert size={12} />
                        {lang === 'ta' ? 'KYC நிலுவை' : 'KYC Pending'}
                      </span>
                    )}
                  </div>

                  <div className="row row-gap-3 text-sm muted" style={{ marginBottom: 14 }}>
                    <span className="row row-gap-2"><Phone size={12} /> {c.phone}</span>
                    <span className="row row-gap-2"><MapPin size={12} /> {c.city}</span>
                  </div>

                  <div className="row row-between" style={{ paddingTop: 12, borderTop: '1px solid var(--border-inner)' }}>
                    <div className="stack" style={{ gap: 2 }}>
                      <div className="split-label">{lang === 'ta' ? 'அசல்' : 'Principal'}</div>
                      <Money amount={c.principal_outstanding} tone="outstanding" className="font-semibold" />
                    </div>
                    <div className="stack" style={{ gap: 2 }}>
                      <div className="split-label">{lang === 'ta' ? 'வட்டி' : 'Interest'}</div>
                      <Money amount={c.interest_outstanding} tone="outstanding" className="font-semibold" />
                    </div>
                    <div className="stack" style={{ gap: 2, textAlign: 'right' }}>
                      <div className="split-label">{lang === 'ta' ? 'நம்பகம்' : 'Trust'}</div>
                      <div className="tabular font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {c.trust_score === null || c.trust_score === undefined
                          ? (lang === 'ta' ? 'புதியது' : 'New')
                          : `${c.trust_score}/100`}
                      </div>
                    </div>
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <ProgressBar value={c.trust_score ?? 0} max={100} color="var(--text-muted)" height={3} />
                  </div>
                </button>

                <div className={`expandable-content customer-expanded-inner`} data-open={expanded} aria-hidden={!expanded}>
                  <div className="expandable-content-inner">
                    <div className="customer-details text-sm">
                      <div className="row row-between row-gap-2">
                        <span className="muted">{lang === 'ta' ? 'வாடிக்கையாளர் குறியீடு' : 'Customer code'}</span>
                        <span className="tabular font-medium">{c.customer_code}</span>
                      </div>
                      <div className="row row-between row-gap-2">
                        <span className="muted">{lang === 'ta' ? 'கடன்கள் / வசூல்' : 'Loans / payments'}</span>
                        <span className="tabular font-medium">{c.loan_count || 0} / {c.payment_count || 0}</span>
                      </div>
                      {c.address && (
                        <div>
                          <div className="muted">{lang === 'ta' ? 'முகவரி' : 'Address'}</div>
                          <div className="tamil-text" style={{ marginTop: 2 }}>{c.address}</div>
                        </div>
                      )}
                      {c.notes && (
                        <div>
                          <div className="muted">{lang === 'ta' ? 'குறிப்புகள்' : 'Notes'}</div>
                          <div className="tamil-text" style={{ marginTop: 2 }}>{c.notes}</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="customer-card-footer">
                  <button
                    type="button"
                    className="customer-expand-btn"
                    aria-expanded={expanded}
                    aria-label={`${expanded ? (lang === 'ta' ? 'சுருக்கு' : 'Collapse') : (lang === 'ta' ? 'விரிவாக்கு' : 'Expand')} ${c.full_name}`}
                    onClick={() => setExpandedId(expanded ? null : c.id)}
                  >
                    {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    {expanded ? (lang === 'ta' ? 'சுருக்கு' : 'Collapse') : (lang === 'ta' ? 'விரிவாக்கு' : 'Expand')}
                  </button>
                </div>
              </m.article>
            );
          })}
        </AnimatePresence>
      )}

      {/* Customer 360 Ledger Modal */}
      {detail && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span>{detail.customer.full_name}</span>
                  {(() => {
                    const kycStatus = detail.customer.kyc_status || (detail.customer.kyc_verified ? 'verified' : 'pending');
                    if (kycStatus === 'verified') {
                      return <span className="badge badge-dot badge-active">{lang === 'ta' ? 'KYC சரி' : 'KYC Verified'}</span>;
                    }
                    if (kycStatus === 'rejected') {
                      return <span className="badge badge-dot badge-overdue">{lang === 'ta' ? 'KYC நிராகரிப்பு' : 'KYC Rejected'}</span>;
                    }
                    return <span className="badge badge-dot badge-pending">{lang === 'ta' ? 'KYC நிலுவை' : 'KYC Pending'}</span>;
                  })()}
                </h2>
                <div className="modal-subtitle tamil-text">
                  {detail.customer.tamil_name ? `${detail.customer.tamil_name} • ` : ''}
                  {detail.customer.customer_code} • {detail.customer.phone}
                  {' • '}
                  {lang === 'ta' ? 'நம்பகம்:' : 'Trust:'}{' '}
                  {detail.customer.trust_score === null || detail.customer.trust_score === undefined
                    ? (lang === 'ta' ? 'புதியது' : 'New')
                    : `${detail.customer.trust_score}/100`}
                </div>
              </div>
              <div className="row row-gap-2">
                {canEditCustomer && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEditTarget(detail.customer);
                      setEditForm({
                        full_name: detail.customer.full_name || '',
                        tamil_name: detail.customer.tamil_name || '',
                        phone: detail.customer.phone || '',
                        city: detail.customer.city || '',
                        address: detail.customer.address || '',
                        notes: detail.customer.notes || '',
                      });
                      setEditError('');
                    }}
                  >
                    <Pencil size={14} />
                    {lang === 'ta' ? 'திருத்து' : 'Edit'}
                  </button>
                )}
                {canDeleteCustomer && detail.customer.can_hard_delete === true && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ color: 'var(--danger)' }}
                    onClick={() => {
                      setReasonAction({ mode: 'delete', customer: detail.customer });
                      setDeleteError('');
                    }}
                  >
                    <Trash2 size={14} />
                    {lang === 'ta' ? 'நீக்கு' : 'Delete'}
                  </button>
                )}
                {canDeleteCustomer && detail.customer.can_hard_delete === false && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title={
                      lang === 'ta'
                        ? 'கடன்/வசூல் வரலாறு உள்ளதால் முடக்க மட்டுமே முடியும்'
                        : 'Has loan/payment history — deactivate instead of deleting'
                    }
                    onClick={() => {
                      const active = detail.customer.is_active !== false;
                      setReasonAction({
                        mode: active ? 'deactivate' : 'reactivate',
                        customer: detail.customer,
                      });
                      setDeleteError('');
                    }}
                  >
                    {detail.customer.is_active !== false ? <UserX size={14} /> : <UserCheck size={14} />}
                    {detail.customer.is_active !== false
                      ? (lang === 'ta' ? 'முடக்கு' : 'Deactivate')
                      : (lang === 'ta' ? 'செயல்படுத்து' : 'Reactivate')}
                  </button>
                )}
                <button className="btn btn-secondary btn-sm btn-icon" onClick={() => setDetail(null)}><X size={16} /></button>
              </div>
            </div>

            <h3 className="text-lg" style={{ margin: '12px 0 8px' }}>
              {lang === 'ta' ? 'கடன்கள்' : 'Loans'} ({detail.loans.length})
            </h3>
            <div className="table-wrap" style={{ marginBottom: 18, border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Loan #</th>
                    <th>{lang === 'ta' ? 'அசல்' : 'Principal'}</th>
                    <th>{lang === 'ta' ? 'அசல் செலுத்தப்பட்டது' : 'Principal Paid'}</th>
                    <th>{lang === 'ta' ? 'வட்டி செலுத்தப்பட்டது' : 'Interest Paid'}</th>
                    <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.loans.map((l) => (
                    <tr key={l.id}>
                      <td className="cell-strong">{l.loan_number}</td>
                      <td className="num-right">{formatINR(l.principal_amount)}</td>
                      <td className="num-right">{formatINR(l.principal_paid)}</td>
                      <td className="num-right">{formatINR(l.interest_paid)}</td>
                      <td><span className={`badge badge-dot badge-${l.status}`}>{t.status[l.status] || l.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="text-lg" style={{ margin: '12px 0 8px' }}>
              {lang === 'ta' ? 'தொடர்பு வரலாறு' : 'Communication History'} ({detail.communications.length})
            </h3>
            <div className="stack stack-gap-2">
              {detail.communications.map((cm) => (
                <div key={cm.id} className="list-item" style={{ background: 'var(--surface-subtle)' }}>
                  <div className="row row-between font-semibold text-sm" style={{ marginBottom: 4 }}>
                    <span>{cm.channel} ({cm.outcome})</span>
                    <span className="muted text-xs">{String(cm.created_at).slice(0, 10)}</span>
                  </div>
                  <div className="tamil-text text-sm">{cm.message_text}</div>
                </div>
              ))}
              {detail.communications.length === 0 && <div className="muted text-sm">{lang === 'ta' ? 'தொடர்புகள் இல்லை.' : 'No communications logged yet.'}</div>}
            </div>

            {/* Customer Portal Access Section */}
            {canProvisionPortal && (
              <div
                style={{
                  marginTop: 18,
                  padding: '14px 16px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-elevated)',
                }}
              >
                <div className="row row-between row-wrap row-gap-2" style={{ marginBottom: 8 }}>
                  <div className="row row-gap-2">
                    <KeyRound size={16} style={{ color: 'var(--primary)' }} />
                    <strong className="text-md tamil-text">
                      {lang === 'ta' ? 'வாடிக்கையாளர் போர்ட்டல் அணுகல்' : 'Customer Portal Access'}
                    </strong>
                    {detail.portal_account ? (
                      <span className={`badge badge-dot ${detail.portal_account.is_active ? 'badge-active' : 'badge-overdue'}`}>
                        {detail.portal_account.is_active
                          ? (lang === 'ta' ? 'செயலில்' : 'Active')
                          : (lang === 'ta' ? 'முடக்கப்பட்டது' : 'Disabled')}
                      </span>
                    ) : (
                      <span className="pill-meta">{lang === 'ta' ? 'செயல்படுத்தப்படவில்லை' : 'Not Enabled'}</span>
                    )}
                  </div>
                  <div className="row row-gap-2 row-wrap">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={portalBusy}
                      onClick={() => handleProvisionPortal(detail.customer.id)}
                    >
                      <KeyRound size={13} />
                      {detail.portal_account
                        ? (lang === 'ta' ? 'தற்காலிக கடவுச்சொல் மீட்டமை' : 'Reset Temp Password')
                        : (lang === 'ta' ? 'போர்ட்டல் உள்நுழைவு இயக்கு' : 'Enable Portal Login')}
                    </button>
                    {detail.portal_account && (
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={portalBusy}
                        onClick={() => {
                          setReasonAction({
                            mode: detail.portal_account.is_active ? 'portal_disable' : 'portal_enable',
                            customer: detail.customer,
                          });
                          setDeleteError('');
                        }}
                      >
                        {detail.portal_account.is_active
                          ? (lang === 'ta' ? 'அணுகலை முடக்கு' : 'Disable Access')
                          : (lang === 'ta' ? 'அணுகலை இயக்கு' : 'Re-enable Access')}
                      </button>
                    )}
                  </div>
                </div>
                {portalError && (
                  <div className="alert alert-danger" style={{ marginTop: 8 }}>
                    <AlertTriangle size={14} />
                    <span>{portalError}</span>
                  </div>
                )}
                {detail.portal_account && (
                  <div className="text-xs muted">
                    {lang === 'ta' ? 'உள்நுழைவு எண்:' : 'Login Phone:'} <strong>{detail.portal_account.login_phone}</strong>
                    {detail.portal_account.must_change_password && (
                      <> • {lang === 'ta' ? 'முதல் உள்நுழைவில் கடவுச்சொல் மாற்ற வேண்டும்' : 'Pending first-login password change'}</>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Edit Customer Modal */}
      {editTarget && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setEditTarget(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title tamil-text">
                  {isAgentOnly
                    ? (lang === 'ta' ? 'பின்தொடர்தல் குறிப்பு திருத்து' : 'Update Follow-up Notes')
                    : (lang === 'ta' ? 'வாடிக்கையாளர் விவரம் திருத்து' : 'Edit Customer')}
                </h2>
                <div className="modal-subtitle">{editTarget.customer_code}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setEditTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEditCustomer}>
              {editError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={16} />
                  <span>{editError}</span>
                </div>
              )}
              <div className="grid-12" style={{ gap: 12, marginBottom: 12 }}>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'பெயர் (ஆங்கிலம்)' : 'Full Name (English)'}</label>
                  <input
                    className="input"
                    disabled={isAgentOnly}
                    required={!isAgentOnly}
                    value={editForm.full_name}
                    onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label tamil-text">பெயர் (Tamil Name)</label>
                  <input
                    className="input tamil-text"
                    disabled={isAgentOnly}
                    value={editForm.tamil_name}
                    onChange={(e) => setEditForm({ ...editForm, tamil_name: e.target.value })}
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'தொலைபேசி எண்' : 'Phone Number'}</label>
                  <input
                    className="input"
                    disabled={isAgentOnly}
                    required={!isAgentOnly}
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'நகரம்' : 'City'}</label>
                  <input
                    className="input"
                    disabled={isAgentOnly}
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                  />
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">{lang === 'ta' ? 'முகவரி' : 'Address'}</label>
                  <input
                    className="input"
                    disabled={isAgentOnly}
                    value={editForm.address}
                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  />
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">{lang === 'ta' ? 'குறிப்புகள் / பின்தொடர்தல்' : 'Notes / Follow-up'}</label>
                  <input
                    className="input"
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="text-xs muted" style={{ marginBottom: 14 }}>
                {lang === 'ta'
                  ? 'KYC நிலை மற்றும் நம்பக மதிப்பெண் சரிபார்ப்பு மற்றும் வசூல் வரலாற்றிலிருந்து தானாக கணக்கிடப்படும்.'
                  : 'KYC Status and Trust Score are derived automatically from Verifications and Payment History.'}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditTarget(null)} disabled={savingEdit}>
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'சேமி' : 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* One-Time Temporary Portal Credentials Modal */}
      {portalCreds && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setPortalCreds(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title tamil-text">
                  {lang === 'ta' ? 'வாடிக்கையாளர் போர்ட்டல் விவரங்கள்' : 'Customer Portal Credentials'}
                </h2>
                <div className="modal-subtitle">
                  {lang === 'ta' ? 'ஒரு முறை மட்டும் காட்டப்படும்' : 'Shown once — share securely with the customer'}
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setPortalCreds(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="stack stack-gap-2" style={{ marginBottom: 16 }}>
              <div className="list-item row row-between">
                <span className="muted text-sm">{lang === 'ta' ? 'மொபைல் எண்' : 'Login Phone'}</span>
                <strong className="tabular">{portalCreds.loginPhone}</strong>
              </div>
              <div className="list-item row row-between">
                <span className="muted text-sm">{lang === 'ta' ? 'தற்காலிக கடவுச்சொல்' : 'Temporary Password'}</span>
                <strong className="mono">{portalCreds.temporaryPassword}</strong>
              </div>
            </div>
            <p className="text-xs muted tamil-text" style={{ marginBottom: 14 }}>
              {lang === 'ta'
                ? 'முதல் உள்நுழைவின் போது வாடிக்கையாளர் புதிய கடவுச்சொல்லை அமைக்க வேண்டும்.'
                : 'The customer will be required to set a new password on their first login.'}
            </p>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `FinancePro Customer Portal\nPhone: ${portalCreds.loginPhone}\nTemporary Password: ${portalCreds.temporaryPassword}`
                  );
                  setCopiedPortalCreds(true);
                }}
              >
                {copiedPortalCreds ? <Check size={14} /> : <Copy size={14} />}
                {copiedPortalCreds ? (lang === 'ta' ? 'நகலெடுக்கப்பட்டது' : 'Copied') : (lang === 'ta' ? 'விவரங்களை நகலெடு' : 'Copy Credentials')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setPortalCreds(null)}>
                {lang === 'ta' ? 'முடிந்தது' : 'Done'}
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Mandatory Reason Modal for Customer Delete / Deactivate */}
      {reasonAction && (
        <ReasonModal
          lang={lang}
          title={
            reasonAction.mode === 'delete'
              ? (lang === 'ta' ? 'வாடிக்கையாளரை நீக்கவா?' : 'Delete Customer?')
              : reasonAction.mode === 'portal_disable'
                ? (lang === 'ta' ? 'போர்ட்டல் அணுகலை முடக்கவா?' : 'Disable Portal Access?')
                : reasonAction.mode === 'portal_enable'
                  ? (lang === 'ta' ? 'போர்ட்டல் அணுகலை இயக்கவா?' : 'Re-enable Portal Access?')
              : reasonAction.mode === 'deactivate'
                ? (lang === 'ta' ? 'வாடிக்கையாளரை முடக்கவா?' : 'Deactivate Customer?')
                : (lang === 'ta' ? 'வாடிக்கையாளரை செயல்படுத்தவா?' : 'Reactivate Customer?')
          }
          subtitle={`${reasonAction.customer.full_name} (${reasonAction.customer.customer_code})`}
          description={
            reasonAction.mode === 'delete'
              ? (lang === 'ta'
                  ? 'கடன் மற்றும் வசூல் வரலாறு இல்லாததால் இந்த வாடிக்கையாளரை நிரந்தரமாக நீக்கலாம்.'
                  : 'This customer has zero loan/payment history and will be permanently deleted.')
              : reasonAction.mode === 'portal_disable'
                ? (lang === 'ta'
                    ? 'வாடிக்கையாளர் போர்ட்டலில் உள்நுழைவது உடனடியாக நிறுத்தப்படும்.'
                    : 'Customer will immediately be blocked from signing in to the Customer Portal.')
                : reasonAction.mode === 'portal_enable'
                  ? (lang === 'ta'
                      ? 'வாடிக்கையாளர் போர்ட்டல் உள்நுழைவு மீண்டும் அனுமதிக்கப்படும்.'
                      : 'Customer will be able to sign in to the Customer Portal again.')
              : reasonAction.mode === 'deactivate'
                ? (lang === 'ta'
                    ? 'வாடிக்கையாளர் முடக்கப்படுவார், ஆனால் அனைத்து கடன் & வசூல் வரலாறும் பாதுகாக்கப்படும்.'
                    : 'Customer will be marked inactive while preserving all loan and payment history.')
                : (lang === 'ta'
                    ? 'இந்த வாடிக்கையாளர் மீண்டும் செயல்படுத்தப்படுவார்.'
                    : 'This will restore active status for this customer.')
          }
          confirmLabel={
            reasonAction.mode === 'delete'
              ? (lang === 'ta' ? 'நிரந்தரமாக நீக்கு' : 'Delete Customer')
              : reasonAction.mode === 'portal_disable'
                ? (lang === 'ta' ? 'அணுகலை முடக்கு' : 'Disable Access')
                : reasonAction.mode === 'portal_enable'
                  ? (lang === 'ta' ? 'அணுகலை இயக்கு' : 'Re-enable Access')
              : reasonAction.mode === 'deactivate'
                ? (lang === 'ta' ? 'முடக்கு' : 'Deactivate Customer')
                : (lang === 'ta' ? 'செயல்படுத்து' : 'Reactivate Customer')
          }
          confirmTone={reasonAction.mode === 'reactivate' || reasonAction.mode === 'portal_enable' ? 'btn-primary' : 'btn-danger'}
          busy={deleting}
          error={deleteError}
          onClose={() => setReasonAction(null)}
          onConfirm={handleConfirmReasonAction}
        />
      )}
    </div>
  );
}
