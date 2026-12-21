import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Receipt, Plus, Inbox, Download, RotateCcw, X, AlertCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { translations } from '../i18n/translations';
import { useWorkspace, canPerformWrite } from '../context/WorkspaceContext';
import { Pagination, EmptyState, Skeleton, SegmentedControl, Money, AnimatedMoney, SortableHeader } from './ui';
import { generatePaymentReceiptPDF } from '../utils/pdfReceipt';
import ModalPortal from './ModalPortal';
import useFlipList from '../motion/useFlipList';
import { nextSort, sortRows } from '../hooks/useSortableData';

const PAGE_SIZE = 10;
const SORT_ACCESSORS = {
  receipt_number: (p) => p.receipt_number,
  loan_number: (p) => p.loan_number,
  customer_name: (p) => p.customer_name,
  payment_date: (p) => String(p.payment_date || ''),
  payment_mode: (p) => p.payment_mode,
  status: (p) => p.status,
  principal: (p) => Number(p.allocation_principal ?? p.principal_component ?? 0),
  interest: (p) => Number(p.allocation_interest ?? p.interest_component ?? 0),
  amount: (p) => Number(p.amount ?? 0),
};
const REVERSE_ROLES = new Set(['business_owner', 'branch_manager', 'super_admin', 'platform_super_admin']);

function computeRemainingBalance(p) {
  const pOut = Math.max(0, Number(p.principal_amount || 0) - Number(p.principal_paid || 0));
  const iOut = Math.max(0, Number(p.total_interest || 0) - Number(p.interest_paid || 0));
  return +(pOut + iOut).toFixed(2);
}

export default function PaymentsView({ lang, refreshKey, onOpenRecordPayment, onDataChanged }) {
  const { workspace, activeManagedOrg, isReadOnlyMode, can } = useWorkspace();
  const t = translations[lang] || translations.en;
  const pt = t.payments;

  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('all');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ key: null, dir: 'asc' });
  const [localRefresh, setLocalRefresh] = useState(0);

  // Reverse modal state
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseError, setReverseError] = useState('');
  const [reversing, setReversing] = useState(false);

  const loadPayments = useCallback(() => {
    setLoading(true);
    apiFetch('/payments')
      .then(setPayments)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments, refreshKey, localRefresh]);

  const userRole = workspace?.user?.is_super_admin
    ? 'super_admin'
    : workspace?.user?.role || '';
  const canReverse =
    REVERSE_ROLES.has(userRole) &&
    can('payments', 'reverse') &&
    !isReadOnlyMode &&
    canPerformWrite(workspace?.user, activeManagedOrg);

  const canCreatePayment =
    can('payments', 'create') &&
    !isReadOnlyMode &&
    canPerformWrite(workspace?.user, activeManagedOrg);

  const modes = useMemo(() => {
    const set = new Set(payments.map((p) => p.payment_mode).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [payments]);

  const filtered = useMemo(
    () => (mode === 'all' ? payments : payments.filter((p) => p.payment_mode === mode)),
    [payments, mode]
  );

  const sorted = useMemo(() => sortRows(filtered, sort, SORT_ACCESSORS), [filtered, sort]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paged = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const { capture, register } = useFlipList(paged, (p) => p.id);

  function handleSort(column) {
    capture();
    setSort((prev) => nextSort(prev, column, column === 'payment_date' || column === 'amount' ? 'desc' : 'asc'));
    setPage(1);
  }

  // Only completed payments count toward collected totals
  const completedPayments = useMemo(
    () => payments.filter((p) => p.status !== 'reversed'),
    [payments]
  );
  const totalCollected = completedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalPrincipal = completedPayments.reduce(
    (s, p) => s + Number(p.allocation_principal ?? p.principal_component ?? 0),
    0
  );
  const totalInterest = completedPayments.reduce(
    (s, p) => s + Number(p.allocation_interest ?? p.interest_component ?? 0),
    0
  );

  const modeOptions = modes.map((m) => ({
    value: m,
    label: m === 'all' ? pt.allModes : m,
  }));

  async function handleDownloadPdf(p) {
    await generatePaymentReceiptPDF({
      payment: p,
      organizationName: p.organization_name || workspace?.organization?.name || 'FinancePro',
      loanNumber: p.loan_number,
      customerName: p.customer_name,
      customerTamilName: p.customer_tamil_name,
      customerPhone: p.phone,
      collectorName: p.collector_name || 'Staff',
      remainingBalance: computeRemainingBalance(p),
    });
  }

  function openReverseModal(p) {
    setReverseTarget(p);
    setReverseReason('');
    setReverseError('');
  }

  async function handleConfirmReverse(e) {
    e.preventDefault();
    const trimmed = reverseReason.trim();
    if (trimmed.length < 5) {
      setReverseError(pt.reverseReasonError);
      return;
    }
    setReversing(true);
    setReverseError('');
    try {
      await apiFetch(`/payments/${reverseTarget.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: trimmed }),
      });
      setReverseTarget(null);
      if (onDataChanged) {
        onDataChanged();
      } else {
        setLocalRefresh((k) => k + 1);
      }
    } catch (err) {
      setReverseError(err.message || 'Failed to reverse payment');
    } finally {
      setReversing(false);
    }
  }

  const trimmedReverseLen = reverseReason.trim().length;
  const reverseBeforeBal = reverseTarget ? computeRemainingBalance(reverseTarget) : 0;
  const reverseAfterBal = reverseTarget
    ? +(
        reverseBeforeBal +
        Number(reverseTarget.allocation_principal ?? reverseTarget.principal_component ?? 0) +
        Number(reverseTarget.allocation_interest ?? reverseTarget.interest_component ?? 0)
      ).toFixed(2)
    : 0;

  return (
    <div className="grid-12">
      {/* Summary tiles */}
      <div className="col-4 stat-tile">
        <span className="stat-tile-label">{pt.totalCollected}</span>
        <AnimatedMoney amount={totalCollected} tone="received" className="stat-tile-value" />
      </div>
      <div className="col-4 stat-tile">
        <span className="stat-tile-label">{pt.principalComponent}</span>
        <AnimatedMoney amount={totalPrincipal} tone="received" className="stat-tile-value" />
      </div>
      <div className="col-4 stat-tile">
        <span className="stat-tile-label">{pt.interestComponent}</span>
        <AnimatedMoney amount={totalInterest} tone="received" className="stat-tile-value" />
      </div>

      <div className="col-12 card card-flush">
        <div className="table-toolbar">
          {modeOptions.length > 1 && (
            <SegmentedControl
              options={modeOptions}
              value={mode}
              onChange={(v) => {
                setMode(v);
                setPage(1);
              }}
            />
          )}
          <div className="row row-gap-2 row-wrap" style={{ marginLeft: 'auto' }}>
            <span className="pill-meta">
              {filtered.length} {pt.transactions}
            </span>
            {canCreatePayment && (
              <button className="btn btn-primary" onClick={() => onOpenRecordPayment()}>
                <Plus size={16} strokeWidth={2} />
                {t.actions.recordPayment}
              </button>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="table-wrap desktop-only">
          <table className="table">
            <thead>
              <tr>
                <SortableHeader label="Receipt #" column="receipt_number" sort={sort} onSort={handleSort} />
                <SortableHeader label="Loan #" column="loan_number" sort={sort} onSort={handleSort} />
                <SortableHeader label={pt.borrowerCol} column="customer_name" sort={sort} onSort={handleSort} />
                <SortableHeader label={pt.dateCol} column="payment_date" sort={sort} onSort={handleSort} />
                <SortableHeader label={pt.modeCol} column="payment_mode" sort={sort} onSort={handleSort} />
                <SortableHeader label={pt.statusCol} column="status" sort={sort} onSort={handleSort} />
                <SortableHeader label={pt.principal} column="principal" sort={sort} onSort={handleSort} alignRight />
                <SortableHeader label={pt.interest} column="interest" sort={sort} onSort={handleSort} alignRight />
                <SortableHeader label={pt.totalPaidCol} column="amount" sort={sort} onSort={handleSort} alignRight />
                <th className="num-right">{pt.actionsCol}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 10 }).map((__, j) => (
                      <td key={j}><Skeleton height={16} /></td>
                    ))}
                  </tr>
                ))
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState icon={Inbox} title={pt.noPayments} />
                  </td>
                </tr>
              ) : (
                paged.map((p) => {
                  const isReversed = p.status === 'reversed';
                  const tone = isReversed ? 'muted' : 'received';
                  const strikeStyle = isReversed ? { textDecoration: 'line-through' } : undefined;
                  return (
                    <tr key={p.id} ref={(node) => register(p.id, node)} className="flip-row">
                      <td className="cell-strong">
                        <span className="row row-gap-2">
                          <Receipt size={14} style={{ color: isReversed ? 'var(--text-muted)' : 'var(--primary)' }} />
                          {p.receipt_number}
                        </span>
                      </td>
                      <td className="font-medium">{p.loan_number}</td>
                      <td>
                        <div className="cell-strong">{p.customer_name}</div>
                        {p.customer_tamil_name && (
                          <div className="cell-sub tamil-text">{p.customer_tamil_name}</div>
                        )}
                      </td>
                      <td className="tabular">{String(p.payment_date).slice(0, 10)}</td>
                      <td>
                        <span className="badge badge-soft">{p.payment_mode}</span>
                        {p.reference_no && (
                          <div className="cell-sub mono" style={{ marginTop: 2 }}>{p.reference_no}</div>
                        )}
                      </td>
                      <td>
                        {isReversed ? (
                          <span
                            className="badge badge-closed"
                            title={p.reversal_reason || ''}
                          >
                            {t.status.reversed}
                          </span>
                        ) : (
                          <span className="badge badge-paid">{t.status.completed}</span>
                        )}
                        {isReversed && p.reversal_reason && (
                          <div className="cell-sub" style={{ maxWidth: 160, marginTop: 2 }} title={p.reversal_reason}>
                            {p.reversal_reason}
                          </div>
                        )}
                      </td>
                      <td className="num-right font-medium" style={strikeStyle}>
                        <Money amount={p.allocation_principal ?? p.principal_component} tone={tone} decimals />
                      </td>
                      <td className="num-right font-medium" style={strikeStyle}>
                        <Money amount={p.allocation_interest ?? p.interest_component} tone={tone} decimals />
                      </td>
                      <td className="num-right cell-strong" style={strikeStyle}>
                        <Money amount={p.amount} tone={tone} decimals />
                      </td>
                      <td className="num-right">
                        <div className="row row-gap-1" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleDownloadPdf(p)}
                            title={pt.downloadPdf}
                            aria-label={`${pt.downloadPdf} ${p.receipt_number}`}
                          >
                            <Download size={14} />
                          </button>
                          {!isReversed && canReverse && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openReverseModal(p)}
                              title={pt.reverse}
                              aria-label={`${pt.reverse} ${p.receipt_number}`}
                            >
                              <RotateCcw size={14} />
                              {pt.reverse}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List (360px friendly) */}
        <div className="mobile-only" style={{ padding: 12 }}>
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="audit-mobile-card" style={{ marginBottom: 10 }}>
                <Skeleton height={48} />
              </div>
            ))
          ) : paged.length === 0 ? (
            <EmptyState icon={Inbox} title={pt.noPayments} />
          ) : (
            paged.map((p) => {
              const isReversed = p.status === 'reversed';
              const tone = isReversed ? 'muted' : 'received';
              const strikeStyle = isReversed ? { textDecoration: 'line-through' } : undefined;
              return (
                <div key={p.id} className="audit-mobile-card" style={{ marginBottom: 10 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <span className="cell-strong">{p.receipt_number}</span>
                    {isReversed ? (
                      <span className="badge badge-closed" title={p.reversal_reason || ''}>
                        {t.status.reversed}
                      </span>
                    ) : (
                      <span className="badge badge-paid">{t.status.completed}</span>
                    )}
                  </div>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <div>
                      <div className="cell-strong">{p.customer_name}</div>
                      <div className="cell-sub">{p.loan_number} • {String(p.payment_date).slice(0, 10)} • {p.payment_mode}</div>
                    </div>
                    <div style={{ textAlign: 'right', ...strikeStyle }}>
                      <Money amount={p.amount} tone={tone} decimals className="cell-strong" />
                    </div>
                  </div>
                  {isReversed && p.reversal_reason && (
                    <div className="cell-sub" style={{ marginBottom: 8 }}>
                      {pt.reversedReason}: {p.reversal_reason}
                    </div>
                  )}
                  <div className="row row-gap-2" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleDownloadPdf(p)}
                    >
                      <Download size={14} />
                      PDF
                    </button>
                    {!isReversed && canReverse && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openReverseModal(p)}
                      >
                        <RotateCcw size={14} />
                        {pt.reverse}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {!loading && filtered.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={sorted.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>

      {/* Reverse Payment Confirmation Modal */}
      {reverseTarget && (
          <ModalPortal>
        <div
          className="modal-backdrop"
          onClick={() => !reversing && setReverseTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{pt.reverseTitle}</h2>
                <div className="modal-subtitle">
                  {reverseTarget.receipt_number} • {reverseTarget.loan_number}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-icon"
                onClick={() => setReverseTarget(null)}
                disabled={reversing}
                aria-label={pt.cancel}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmReverse}>
              <div className="callout callout-neutral" style={{ marginBottom: 14 }}>
                <div className="form-label" style={{ marginBottom: 8 }}>{pt.balanceImpact}</div>
                <div className="split-row">
                  <div className="split-item">
                    <span className="split-label">{pt.balanceBefore}</span>
                    <Money amount={reverseBeforeBal} tone="outstanding" decimals className="split-value" />
                  </div>
                  <div className="split-item">
                    <span className="split-label">{pt.balanceAfter}</span>
                    <Money amount={reverseAfterBal} tone="overdue" decimals className="split-value" />
                  </div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="rev-reason">{pt.reverseReasonLabel}</label>
                <textarea
                  id="rev-reason"
                  className="textarea"
                  rows={3}
                  value={reverseReason}
                  onChange={(e) => {
                    setReverseReason(e.target.value);
                    setReverseError('');
                  }}
                  placeholder={pt.reverseReasonPlaceholder}
                  required
                />
                {reverseReason.length > 0 && trimmedReverseLen < 5 && (
                  <div className="cell-sub" style={{ color: 'var(--money-overdue)', marginTop: 4 }}>
                    {pt.reverseReasonError}
                  </div>
                )}
              </div>

              {reverseError && (
                <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                  <AlertCircle size={16} />
                  <span>{reverseError}</span>
                </div>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReverseTarget(null)}
                  disabled={reversing}
                >
                  {pt.cancel}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={reversing || trimmedReverseLen < 5}
                >
                  {reversing ? pt.reversing : pt.confirmReverse}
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
