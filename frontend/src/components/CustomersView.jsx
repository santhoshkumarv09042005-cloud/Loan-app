import React, { useState, useEffect } from 'react';
import { Search, UserPlus, ShieldCheck, ShieldAlert, Phone, MapPin, X, Users, Inbox, Trash2, AlertTriangle, Pencil, UserX, UserCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { Skeleton, EmptyState, ProgressBar, Money } from './ui';
import ReasonModal from './ReasonModal';

export default function CustomersView({ lang, refreshKey, onOpenAddCustomer }) {
  const { can, user } = useWorkspace();
  const t = translations[lang];
  const [customers, setCustomers] = useState([]);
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
  const canDeleteCustomer =
    can('customers', 'delete') &&
    ['super_admin', 'platform_super_admin', 'business_owner'].includes(roleSlug);

  useEffect(() => {
    loadCustomers();
  }, [refreshKey]);

  async function loadCustomers(q = search) {
    setLoading(true);
    try {
      const data = await apiFetch(`/customers${q ? `?search=${encodeURIComponent(q)}` : ''}`);
      setCustomers(data);
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(id) {
    const data = await apiFetch(`/customers/${id}`);
    setDetail(data);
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
        await apiFetch(`/customers/${customer.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason }),
        });
        if (detail?.customer?.id === customer.id) setDetail(null);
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
    <div className="grid-12">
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
        customers.map((c) => (
          <div key={c.id} className="col-4 card card-interactive" onClick={() => openDetail(c.id)}>
            <div className="row row-between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
              <div>
                <div className="text-lg font-semibold">{c.full_name}</div>
                {c.tamil_name && (
                  <div className="muted tamil-text text-sm">{c.tamil_name}</div>
                )}
              </div>
              {(() => {
                const kycStatus = c.kyc_status || (c.kyc_verified ? 'verified' : 'pending');
                if (kycStatus === 'verified') {
                  return (
                    <span className="badge badge-paid">
                      <ShieldCheck size={12} />
                      {lang === 'ta' ? 'KYC சரி' : 'KYC Verified'}
                    </span>
                  );
                }
                if (kycStatus === 'rejected') {
                  return (
                    <span className="badge badge-overdue">
                      <ShieldAlert size={12} />
                      {lang === 'ta' ? 'KYC நிராகரிப்பு' : 'KYC Rejected'}
                    </span>
                  );
                }
                return (
                  <span className="badge badge-warning">
                    <ShieldAlert size={12} />
                    {lang === 'ta' ? 'KYC நிலுவை' : 'KYC Pending'}
                  </span>
                );
              })()}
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
              <ProgressBar
                value={c.trust_score ?? 0}
                max={100}
                color="var(--text-muted)"
                height={3}
              />
            </div>
          </div>
        ))
      )}

      {/* Customer 360 Ledger Modal */}
      {detail && (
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
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editTarget && (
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
      )}

      {/* Mandatory Reason Modal for Customer Delete / Deactivate */}
      {reasonAction && (
        <ReasonModal
          lang={lang}
          title={
            reasonAction.mode === 'delete'
              ? (lang === 'ta' ? 'வாடிக்கையாளரை நீக்கவா?' : 'Delete Customer?')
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
              : reasonAction.mode === 'deactivate'
                ? (lang === 'ta' ? 'முடக்கு' : 'Deactivate Customer')
                : (lang === 'ta' ? 'செயல்படுத்து' : 'Reactivate Customer')
          }
          confirmTone={reasonAction.mode === 'reactivate' ? 'btn-primary' : 'btn-danger'}
          busy={deleting}
          error={deleteError}
          onClose={() => setReasonAction(null)}
          onConfirm={handleConfirmReasonAction}
        />
      )}
    </div>
  );
}
