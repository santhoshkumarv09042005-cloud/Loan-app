import React, { useState, useEffect, useMemo } from 'react';
import { IndianRupee, Receipt, Plus, Inbox } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, formatINRParts, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { Pagination, EmptyState, Skeleton, SegmentedControl, Money } from './ui';

const PAGE_SIZE = 10;

export default function PaymentsView({ lang, refreshKey, onOpenRecordPayment }) {
  const { can } = useWorkspace();
  const t = translations[lang];
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setLoading(true);
    apiFetch('/payments')
      .then(setPayments)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const modes = useMemo(() => {
    const set = new Set(payments.map((p) => p.payment_mode).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [payments]);

  const filtered = useMemo(
    () => (mode === 'all' ? payments : payments.filter((p) => p.payment_mode === mode)),
    [payments, mode]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totalCollected = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalPrincipal = payments.reduce((s, p) => s + Number(p.principal_component || 0), 0);
  const totalInterest = payments.reduce((s, p) => s + Number(p.interest_component || 0), 0);

  const modeOptions = modes.map((m) => ({
    value: m,
    label: m === 'all' ? (lang === 'ta' ? 'அனைத்தும்' : 'All Modes') : m,
  }));

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div>
          <h1 className="page-title tamil-text">{t.nav.payments}</h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'அசல் மற்றும் வட்டி பிரிவுடன் கூடிய அனைத்து வசூல் ரசீதுகள்.'
              : 'All recorded repayments with automatic Principal & Interest allocation.'}
          </p>
        </div>
        {can('payments', 'create') && (
          <div className="page-actions">
            <button className="btn btn-primary" onClick={() => onOpenRecordPayment()}>
              <Plus size={16} strokeWidth={2} />
              {t.actions.recordPayment}
            </button>
          </div>
        )}
      </div>

      {/* Summary tiles */}
      <div className="col-4 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'மொத்த வசூல்' : 'Total Collected'}</span>
        <Money amount={totalCollected} tone="received" className="stat-tile-value" />
      </div>
      <div className="col-4 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'அசல் பகுதி' : 'Principal Component'}</span>
        <Money amount={totalPrincipal} tone="received" className="stat-tile-value" />
      </div>
      <div className="col-4 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'வட்டி பகுதி' : 'Interest Component'}</span>
        <Money amount={totalInterest} tone="received" className="stat-tile-value" />
      </div>

      <div className="col-12 card card-flush">
        <div className="table-toolbar">
          {modeOptions.length > 1 && <SegmentedControl options={modeOptions} value={mode} onChange={(v) => { setMode(v); setPage(1); }} />}
          <span className="pill-meta">{filtered.length} {lang === 'ta' ? 'பரிவர்த்தனைகள்' : 'transactions'}</span>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Receipt #</th>
                <th>Loan #</th>
                <th>{lang === 'ta' ? 'வாடிக்கையாளர்' : 'Borrower'}</th>
                <th>{lang === 'ta' ? 'தேதி' : 'Date'}</th>
                <th>{lang === 'ta' ? 'முறை / குறிப்பு' : 'Mode / Ref'}</th>
                <th className="num-right">{lang === 'ta' ? 'அசல்' : 'Principal'}</th>
                <th className="num-right">{lang === 'ta' ? 'வட்டி' : 'Interest'}</th>
                <th className="num-right">{lang === 'ta' ? 'மொத்தம்' : 'Total Paid'}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 8 }).map((__, j) => (
                      <td key={j}><Skeleton height={16} /></td>
                    ))}
                  </tr>
                ))
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState icon={Inbox} title={lang === 'ta' ? 'வசூல்கள் இல்லை' : 'No payments recorded yet'} />
                  </td>
                </tr>
              ) : (
                paged.map((p) => (
                  <tr key={p.id}>
                    <td className="cell-strong">
                      <span className="row row-gap-2">
                        <Receipt size={14} style={{ color: 'var(--primary)' }} /> {p.receipt_number}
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
                      <span className="badge badge-upcoming">{p.payment_mode}</span>
                      {p.reference_no && <div className="cell-sub mono" style={{ marginTop: 2 }}>{p.reference_no}</div>}
                    </td>
                    <td className="num-right font-medium">
                      <Money amount={p.principal_component} tone="received" decimals />
                    </td>
                    <td className="num-right font-medium">
                      <Money amount={p.interest_component} tone="received" decimals />
                    </td>
                    <td className="num-right cell-strong">
                      <Money amount={p.amount} tone="received" decimals />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
