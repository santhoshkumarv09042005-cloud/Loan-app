import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Plus,
  IndianRupee,
  MessageSquare,
  FileSpreadsheet,
  Inbox,
  ArrowLeft,
  Phone,
  Calendar,
  Pencil,
  Lock,
  X,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { SegmentedControl, Pagination, EmptyState, Skeleton, Money, AnimatedMoney } from './ui';
import ModalPortal from './ModalPortal';
import DirectionalPanel from '../motion/DirectionalPanel';
import useDirectionalTabs from '../hooks/useDirectionalTabs';

const PAGE_SIZE = 8;
const DETAIL_TAB_ORDER = ['schedule', 'payments', 'comms'];

export default function LoansView({
  lang,
  onOpenCreateLoan,
  onOpenRecordPayment,
  onOpenQuickReminder,
  refreshKey,
}) {
  const { can, user } = useWorkspace();
  const t = translations[lang];
  const roleSlug = user?.role || '';
  const isAuditor = roleSlug === 'auditor';
  const isCollectionAgent = roleSlug === 'collection_agent';
  const isManagerOrAdmin = ['super_admin', 'platform_super_admin', 'business_owner', 'branch_manager'].includes(roleSlug);
  const [editLoanModal, setEditLoanModal] = useState(null);
  const [editLoanForm, setEditLoanForm] = useState({
    principal_amount: '',
    interest_rate: '',
    tenure_months: '',
    loan_type: '',
    notes: '',
  });
  const [editLoanError, setEditLoanError] = useState('');
  const [savingLoanEdit, setSavingLoanEdit] = useState(false);
  const [loans, setLoans] = useState([]);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedLoanId, setSelectedLoanId] = useState(null);
  const [selectedLoanDetail, setSelectedLoanDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [detailTab, setDetailTab, detailTabDirection] = useDirectionalTabs('schedule', DETAIL_TAB_ORDER);
  const [page, setPage] = useState(1);

  useEffect(() => {
    loadLoans();
  }, [status, refreshKey]);

  async function loadLoans(customSearch = search) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (status !== 'all') qs.set('status', status);
      if (customSearch) qs.set('search', customSearch);
      const data = await apiFetch(`/loans?${qs.toString()}`);
      setLoans(data);
      setPage(1);
      if (data.length > 0) {
        const keep = data.find((item) => item.id === selectedLoanId);
        const nextId = keep ? keep.id : data[0].id;
        setSelectedLoanId(nextId);
        fetchDetail(nextId);
      } else {
        setSelectedLoanId(null);
        setSelectedLoanDetail(null);
      }
    } finally {
      setLoading(false);
    }
  }

  async function fetchDetail(id) {
    if (!id) return;
    setDetailLoading(true);
    try {
      const data = await apiFetch(`/loans/${id}`);
      setSelectedLoanDetail(data);
    } finally {
      setDetailLoading(false);
    }
  }

  function handleSelectLoan(id) {
    setSelectedLoanId(id);
    setDetailTab('schedule');
    setMobileDetailOpen(true);
    fetchDetail(id);
  }

  async function handleSaveLoanEdit(e) {
    e.preventDefault();
    if (!editLoanModal) return;
    setSavingLoanEdit(true);
    setEditLoanError('');
    try {
      const isLocked = ['approved', 'agreement', 'disbursed', 'active', 'closed'].includes(
        editLoanModal.pipeline_stage || editLoanModal.status
      );
      const payload = isLocked
        ? { notes: editLoanForm.notes }
        : {
            principal_amount: Number(editLoanForm.principal_amount),
            interest_rate: Number(editLoanForm.interest_rate),
            tenure_months: Number(editLoanForm.tenure_months),
            loan_type: editLoanForm.loan_type,
            notes: editLoanForm.notes,
          };
      await apiFetch(`/loans/${editLoanModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditLoanModal(null);
      await loadLoans();
      await fetchDetail(editLoanModal.id);
    } catch (err) {
      setEditLoanError(err.message);
    } finally {
      setSavingLoanEdit(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(loans.length / PAGE_SIZE));
  const paged = loans.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const filterOptions = useMemo(
    () => [
      { value: 'all', label: lang === 'ta' ? 'அனைத்தும்' : 'All' },
      { value: 'active', label: t.status.active },
      { value: 'overdue', label: t.status.overdue },
      { value: 'closed', label: t.status.closed },
    ],
    [lang, t]
  );

  const detailTabOptions = useMemo(
    () => [
      { value: 'schedule', label: lang === 'ta' ? 'தவணை அட்டவணை' : 'Schedule' },
      { value: 'payments', label: lang === 'ta' ? 'வசூல்' : 'Payments' },
      { value: 'comms', label: lang === 'ta' ? 'தொடர்பு' : 'Activity' },
    ],
    [lang]
  );

  return (
    <div className="stack stack-gap-4">
      {/* Filter & Search Bar */}
      <div className="card" style={{ padding: 'var(--space-3) var(--space-4)' }}>
        <div className="row row-between row-wrap row-gap-3">
          <SegmentedControl options={filterOptions} value={status} onChange={setStatus} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadLoans(search);
            }}
            className="row row-gap-2 grow"
            style={{ minWidth: 220, maxWidth: 420 }}
          >
            <div className="search-input-wrap grow">
              <Search size={15} />
              <input
                className="input"
                placeholder={lang === 'ta' ? 'கடன் எண் / பெயர் தேடுக...' : 'Search loan #, borrower, phone...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className="btn btn-secondary" type="submit">
              {lang === 'ta' ? 'தேடு' : 'Search'}
            </button>
          </form>
          {can('loans', 'create') && (
            <button className="btn btn-primary" onClick={onOpenCreateLoan}>
              <Plus size={16} strokeWidth={2} />
              {t.actions.createLoan}
            </button>
          )}
        </div>
      </div>

      {/* Master-Detail Split Layout */}
      <div className="split-layout">
        {/* Left: Loan Card List */}
        <div className="split-list">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="loan-card">
                <Skeleton height={18} width="55%" />
                <Skeleton height={14} width="40%" />
                <Skeleton height={28} width="70%" />
              </div>
            ))
          ) : paged.length === 0 ? (
            <div className="card">
              <EmptyState icon={Inbox} title={lang === 'ta' ? 'கடன்கள் இல்லை' : 'No loans match the filter'} />
            </div>
          ) : (
            paged.map((l) => {
              const isSelected = selectedLoanId === l.id;
              return (
                <div
                  key={l.id}
                  role="button"
                  tabIndex={0}
                  className={`loan-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleSelectLoan(l.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectLoan(l.id);
                    }
                  }}
                >
                  <div className="row row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="cell-strong text-md tamil-text truncate">{l.customer_name}</div>
                      <div className="cell-sub">
                        {l.loan_number}
                        {l.customer_phone ? ` • ${l.customer_phone}` : ''}
                      </div>
                    </div>
                    <span className={`badge badge-dot badge-${l.status}`}>{t.status[l.status] || l.status}</span>
                  </div>

                  <div className="row row-wrap" style={{ gap: 6 }}>
                    <span className="chip">{l.loan_type}</span>
                    <span className="chip tabular">
                      {l.interest_rate}% {l.rate_period === 'monthly' ? '/mo' : 'p.a.'}
                    </span>
                    <span className="chip tabular">EMI {formatINR(l.emi_amount)}</span>
                  </div>

                  <div
                    className="row row-between"
                    style={{
                      paddingTop: 10,
                      borderTop: '1px solid var(--border-inner)',
                    }}
                  >
                    <div>
                      <div className="text-xs muted">{lang === 'ta' ? 'மொத்த நிலுவை' : 'Total Outstanding'}</div>
                      <Money amount={l.total_outstanding} status={l.status} className="font-bold text-lg" />
                    </div>
                    <div className="row row-gap-2" onClick={(e) => e.stopPropagation()}>
                      {l.status !== 'closed' && can('payments', 'create') && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => onOpenRecordPayment(l.id)}
                        >
                          <IndianRupee size={14} />
                          <span>{lang === 'ta' ? 'வசூல்' : 'Collect'}</span>
                        </button>
                      )}
                      {l.status !== 'closed' && can('communications', 'create') && (
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => onOpenQuickReminder(l.id)}
                          aria-label={lang === 'ta' ? 'நினைவூட்டல்' : 'Remind'}
                          title={lang === 'ta' ? 'நினைவூட்டல்' : 'Send Reminder'}
                        >
                          <MessageSquare size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {!loading && loans.length > 0 && (
            <div className="card" style={{ padding: '4px 12px' }}>
              <Pagination
                page={page}
                totalPages={totalPages}
                total={loans.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>

        {/* Right: Sticky Detail Panel (Full-screen on mobile when open) */}
        <div
          className={`split-detail ${
            mobileDetailOpen ? 'split-detail-mobile-fullscreen' : 'split-detail-pane-desktop-hidden'
          }`}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm mobile-detail-back"
            onClick={() => setMobileDetailOpen(false)}
          >
            <ArrowLeft size={15} />
            <span className="tamil-text">{lang === 'ta' ? 'கடன்களுக்குத் திரும்பு' : 'Back to Loans'}</span>
          </button>

          {detailLoading ? (
            <div className="stack stack-gap-4">
              <Skeleton height={28} width="45%" />
              <Skeleton height={16} width="65%" />
              <div className="grid-12">
                <div className="col-4"><Skeleton height={76} radius={12} /></div>
                <div className="col-4"><Skeleton height={76} radius={12} /></div>
                <div className="col-4"><Skeleton height={76} radius={12} /></div>
              </div>
              <Skeleton height={220} radius={12} />
            </div>
          ) : !selectedLoanDetail ? (
            <EmptyState
              icon={FileSpreadsheet}
              title={lang === 'ta' ? 'கடன் விவரம்' : 'Select a loan'}
              description={
                lang === 'ta'
                  ? 'விவரங்களைப் பார்க்க இடதுபுறத்தில் உள்ள கடனைத் தேர்ந்தெடுக்கவும்.'
                  : 'Choose a loan from the list to inspect its repayment schedule and payment history.'
              }
            />
          ) : (
            <div className="stack stack-gap-4">
              {/* Detail Header */}
              <div className="row row-between row-wrap row-gap-3" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row row-gap-2 row-wrap">
                    <h2 className="page-title" style={{ fontSize: 'var(--fs-xl)' }}>
                      {selectedLoanDetail.loan.loan_number}
                    </h2>
                    <span className={`badge badge-dot badge-${selectedLoanDetail.loan.status}`}>
                      {t.status[selectedLoanDetail.loan.status] || selectedLoanDetail.loan.status}
                    </span>
                  </div>
                  <div className="font-semibold text-md tamil-text" style={{ marginTop: 4 }}>
                    {selectedLoanDetail.loan.customer_name}
                  </div>
                  <div className="row row-wrap row-gap-2 muted text-sm" style={{ marginTop: 6 }}>
                    <span className="chip">{selectedLoanDetail.loan.loan_type}</span>
                    {selectedLoanDetail.loan.customer_phone && (
                      <span className="chip">
                        <Phone size={12} />
                        {selectedLoanDetail.loan.customer_phone}
                      </span>
                    )}
                    <span className="chip">
                      <Calendar size={12} />
                      {lang === 'ta' ? 'வழங்கப்பட்டது' : 'Disbursed'}{' '}
                      {String(selectedLoanDetail.loan.disbursement_date).slice(0, 10)}
                    </span>
                  </div>
                </div>

                <div className="row row-gap-2 row-wrap">
                  {(() => {
                    const isLocked = ['approved', 'agreement', 'disbursed', 'active', 'closed'].includes(
                      selectedLoanDetail.loan.pipeline_stage || selectedLoanDetail.loan.status
                    );
                    const canEditPreApproval = !isLocked && can('loans', 'edit') && !isAuditor && !isCollectionAgent;
                    const canAnnotateLocked = isLocked && isManagerOrAdmin && !isAuditor;
                    return (
                      <>
                        {isLocked && (
                          <span
                            className="pill-meta"
                            title={lang === 'ta' ? 'ஒப்புதல் அளிக்கப்பட்ட விதிமுறைகள் பூட்டப்பட்டுள்ளன' : 'Approved terms are locked'}
                          >
                            <Lock size={12} />
                            {lang === 'ta' ? 'விதிமுறைகள் பூட்டப்பட்டன' : 'Approved terms are locked'}
                          </span>
                        )}
                        {(canEditPreApproval || canAnnotateLocked) && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => {
                              const ln = selectedLoanDetail.loan;
                              setEditLoanModal(ln);
                              setEditLoanForm({
                                principal_amount: String(ln.principal_amount || ''),
                                interest_rate: String(ln.interest_rate || ''),
                                tenure_months: String(ln.tenure_months || ''),
                                loan_type: ln.loan_type || '',
                                notes: ln.collateral_note || '',
                              });
                              setEditLoanError('');
                            }}
                          >
                            <Pencil size={15} />
                            {isLocked
                              ? (lang === 'ta' ? 'குறிப்பு திருத்து' : 'Edit Notes')
                              : (lang === 'ta' ? 'கடன் திருத்து' : 'Edit Loan')}
                          </button>
                        )}
                      </>
                    );
                  })()}
                  {selectedLoanDetail.loan.status !== 'closed' && can('payments', 'create') && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onOpenRecordPayment(selectedLoanDetail.loan.id)}
                    >
                      <IndianRupee size={15} />
                      {t.actions.recordPayment}
                    </button>
                  )}
                  {selectedLoanDetail.loan.status !== 'closed' && can('communications', 'create') && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onOpenQuickReminder(selectedLoanDetail.loan.id)}
                    >
                      <MessageSquare size={15} />
                      {lang === 'ta' ? 'நினைவூட்டல்' : 'Remind'}
                    </button>
                  )}
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="grid-12">
                <div className="col-4 stat-tile">
                  <div className="stat-tile-label">{lang === 'ta' ? 'அசல் நிலுவை' : 'Principal Outstanding'}</div>
                  <AnimatedMoney
                    amount={selectedLoanDetail.loan.principal_outstanding}
                    status={selectedLoanDetail.loan.status}
                    className="stat-tile-value"
                  />
                  <div className="muted text-xs">
                    {lang === 'ta' ? 'வழங்கப்பட்டது' : 'of'} {formatINR(selectedLoanDetail.loan.principal_amount)}
                  </div>
                </div>
                <div className="col-4 stat-tile">
                  <div className="stat-tile-label">{lang === 'ta' ? 'வட்டி நிலுவை' : 'Interest Outstanding'}</div>
                  <AnimatedMoney
                    amount={selectedLoanDetail.loan.interest_outstanding}
                    status={selectedLoanDetail.loan.status}
                    className="stat-tile-value"
                  />
                  <div className="muted text-xs">
                    {selectedLoanDetail.loan.interest_rate}%{' '}
                    {selectedLoanDetail.loan.rate_period === 'monthly' ? '/ month' : 'p.a.'}
                  </div>
                </div>
                <div className="col-4 stat-tile">
                  <div className="stat-tile-label">{lang === 'ta' ? 'மொத்த நிலுவை' : 'Total Outstanding'}</div>
                  <AnimatedMoney
                    amount={selectedLoanDetail.loan.total_outstanding}
                    status={selectedLoanDetail.loan.status}
                    className="stat-tile-value"
                  />
                  <div className="muted text-xs">
                    EMI: {formatINR(selectedLoanDetail.loan.emi_amount)}/mo
                  </div>
                </div>
              </div>

              {/* Detail Sub-tabs */}
              <div className="row row-between row-wrap row-gap-2">
                <SegmentedControl options={detailTabOptions} value={detailTab} onChange={setDetailTab} />
              </div>

              <DirectionalPanel panelKey={detailTab} direction={detailTabDirection}>
              {detailTab === 'schedule' && (
                <div
                  className="table-wrap"
                  style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}
                >
                  <table className="table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{lang === 'ta' ? 'தேதி' : 'Due Date'}</th>
                        <th className="num-right">{lang === 'ta' ? 'அசல்' : 'Principal'}</th>
                        <th className="num-right">{lang === 'ta' ? 'வட்டி' : 'Interest'}</th>
                        <th className="num-right">{lang === 'ta' ? 'மொத்த தவணை' : 'Total EMI'}</th>
                        <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedLoanDetail.schedule || []).map((row) => (
                        <tr key={row.id}>
                          <td className="tabular">{row.installment_no}</td>
                          <td className="tabular">{String(row.due_date).slice(0, 10)}</td>
                          <td className="num-right">{formatINR(row.principal_due)}</td>
                          <td className="num-right">{formatINR(row.interest_due)}</td>
                          <td className="num-right cell-strong">{formatINR(row.total_due)}</td>
                          <td>
                            <span className={`badge badge-dot badge-${row.status}`}>
                              {t.status[row.status] || row.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {detailTab === 'payments' && (
                <div
                  className="table-wrap"
                  style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}
                >
                  {(selectedLoanDetail.payments || []).length === 0 ? (
                    <EmptyState icon={IndianRupee} title={lang === 'ta' ? 'வசூல் பதிவுகள் இல்லை' : 'No payments recorded yet'} />
                  ) : (
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{lang === 'ta' ? 'தேதி' : 'Date'}</th>
                          <th>{lang === 'ta' ? 'முறை' : 'Mode'}</th>
                          <th className="num-right">{lang === 'ta' ? 'தொகை' : 'Amount'}</th>
                          <th>{lang === 'ta' ? 'குறிப்பு' : 'Reference'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedLoanDetail.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="tabular">{String(p.payment_date || p.created_at).slice(0, 10)}</td>
                            <td>
                              <span className="chip">{p.payment_mode}</span>
                            </td>
                            <td className="num-right">
                              <Money amount={p.amount_paid} tone="received" className="font-semibold" />
                            </td>
                            <td className="muted">{p.receipt_number || p.notes || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {detailTab === 'comms' && (
                <div className="stack stack-gap-2">
                  {(selectedLoanDetail.communications || []).length === 0 ? (
                    <EmptyState icon={MessageSquare} title={lang === 'ta' ? 'தொடர்பு வரலாறு இல்லை' : 'No communication logs yet'} />
                  ) : (
                    selectedLoanDetail.communications.map((c) => (
                      <div key={c.id} className="list-item">
                        <div className="row row-between row-gap-2">
                          <span className="chip">{c.channel}</span>
                          <span className="text-xs muted tabular">{String(c.created_at).slice(0, 10)}</span>
                        </div>
                        <div className="text-sm tamil-text" style={{ marginTop: 6 }}>
                          {c.message}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
              </DirectionalPanel>
            </div>
          )}
        </div>
      </div>

      {/* Edit Loan / Notes Modal */}
      {editLoanModal && (
          <ModalPortal>
        <div className="modal-backdrop" onClick={() => setEditLoanModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            {(() => {
              const isLocked = ['approved', 'agreement', 'disbursed', 'active', 'closed'].includes(
                editLoanModal.pipeline_stage || editLoanModal.status
              );
              return (
                <>
                  <div className="modal-header">
                    <div>
                      <h2 className="modal-title tamil-text">
                        {isLocked
                          ? (lang === 'ta' ? 'கடன் குறிப்பு திருத்து' : 'Edit Loan Notes')
                          : (lang === 'ta' ? 'கடன் விவரம் திருத்து' : 'Edit Pre-Approval Loan')}
                      </h2>
                      <div className="modal-subtitle">{editLoanModal.loan_number}</div>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setEditLoanModal(null)}>
                      <X size={16} />
                    </button>
                  </div>
                  <form onSubmit={handleSaveLoanEdit}>
                    {editLoanError && (
                      <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                        <AlertTriangle size={16} />
                        <span>{editLoanError}</span>
                      </div>
                    )}
                    {isLocked && (
                      <div className="alert alert-info" style={{ marginBottom: 12 }}>
                        <Lock size={15} />
                        <span className="text-sm">
                          {lang === 'ta'
                            ? 'ஒப்புதல் அளிக்கப்பட்ட அசல், வட்டி மற்றும் தவணை விதிமுறைகள் பூட்டப்பட்டுள்ளன.'
                            : 'Approved principal, interest rate, and tenure terms are locked.'}
                        </span>
                      </div>
                    )}
                    <div className="grid-12" style={{ gap: 12, marginBottom: 14 }}>
                      {!isLocked && (
                        <>
                          <div className="col-6 form-group">
                            <label className="form-label">{lang === 'ta' ? 'அசல் (₹)' : 'Principal (₹)'}</label>
                            <input
                              type="number"
                              className="input"
                              required
                              min={1000}
                              value={editLoanForm.principal_amount}
                              onChange={(e) => setEditLoanForm({ ...editLoanForm, principal_amount: e.target.value })}
                            />
                          </div>
                          <div className="col-6 form-group">
                            <label className="form-label">{lang === 'ta' ? 'வட்டி விகிதம் (%)' : 'Interest Rate (%)'}</label>
                            <input
                              type="number"
                              step="0.1"
                              className="input"
                              required
                              min={0}
                              value={editLoanForm.interest_rate}
                              onChange={(e) => setEditLoanForm({ ...editLoanForm, interest_rate: e.target.value })}
                            />
                          </div>
                          <div className="col-6 form-group">
                            <label className="form-label">{lang === 'ta' ? 'கால அளவு (மாதங்கள்)' : 'Tenure (Months)'}</label>
                            <input
                              type="number"
                              className="input"
                              required
                              min={1}
                              value={editLoanForm.tenure_months}
                              onChange={(e) => setEditLoanForm({ ...editLoanForm, tenure_months: e.target.value })}
                            />
                          </div>
                          <div className="col-6 form-group">
                            <label className="form-label">{lang === 'ta' ? 'கடன் வகை' : 'Purpose / Type'}</label>
                            <input
                              className="input"
                              value={editLoanForm.loan_type}
                              onChange={(e) => setEditLoanForm({ ...editLoanForm, loan_type: e.target.value })}
                            />
                          </div>
                        </>
                      )}
                      <div className="col-12 form-group">
                        <label className="form-label">{lang === 'ta' ? 'குறிப்புகள்' : 'Notes / Collateral Note'}</label>
                        <input
                          className="input"
                          value={editLoanForm.notes}
                          onChange={(e) => setEditLoanForm({ ...editLoanForm, notes: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="modal-footer">
                      <button type="button" className="btn btn-secondary" onClick={() => setEditLoanModal(null)} disabled={savingLoanEdit}>
                        {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                      </button>
                      <button type="submit" className="btn btn-primary" disabled={savingLoanEdit}>
                        {savingLoanEdit ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : (lang === 'ta' ? 'சேமி' : 'Save Changes')}
                      </button>
                    </div>
                  </form>
                </>
              );
            })()}
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
