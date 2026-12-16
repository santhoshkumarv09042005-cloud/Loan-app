import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Eye, IndianRupee, MessageSquare, X, FileSpreadsheet, Inbox } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, formatINRParts, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { SegmentedControl, Pagination, EmptyState, Skeleton, INR, Money } from './ui';

const PAGE_SIZE = 8;

export default function LoansView({
  lang,
  onOpenCreateLoan,
  onOpenRecordPayment,
  onOpenQuickReminder,
  refreshKey,
}) {
  const { can } = useWorkspace();
  const t = translations[lang];
  const [loans, setLoans] = useState([]);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedLoanDetail, setSelectedLoanDetail] = useState(null);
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
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(id) {
    const data = await apiFetch(`/loans/${id}`);
    setSelectedLoanDetail(data);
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

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div>
          <h1 className="page-title tamil-text">{t.nav.loans}</h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'அனைத்து கடன் கணக்குகள், வட்டி விகிதங்கள் மற்றும் தவணை அட்டவணை.'
              : 'Manage active, overdue, and closed loans with separated Principal & Interest tracking.'}
          </p>
        </div>
        {can('loans', 'create') && (
          <div className="page-actions">
            <button className="btn btn-primary" onClick={onOpenCreateLoan}>
              <Plus size={16} strokeWidth={2} />
              {t.actions.createLoan}
            </button>
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="col-12 card card-flush">
        <div className="table-toolbar">
          <SegmentedControl options={filterOptions} value={status} onChange={setStatus} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadLoans(search);
            }}
            className="row row-gap-2 grow"
            style={{ minWidth: 240, maxWidth: 380 }}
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
        </div>

        {/* Desktop table */}
        <div className="table-wrap desktop-table-only">
          <table className="table">
            <thead>
              <tr>
                <th>Loan #</th>
                <th>{lang === 'ta' ? 'வாடிக்கையாளர்' : 'Borrower'}</th>
                <th>{lang === 'ta' ? 'வட்டி விகிதம்' : 'Rate & Type'}</th>
                <th className="num-right">{lang === 'ta' ? 'அசல் நிலுவை' : 'Principal Out.'}</th>
                <th className="num-right">{lang === 'ta' ? 'வட்டி நிலுவை' : 'Interest Out.'}</th>
                <th className="num-right">{lang === 'ta' ? 'மொத்த நிலுவை' : 'Total Out.'}</th>
                <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                <th>{lang === 'ta' ? 'செயல்கள்' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 8 }).map((__, j) => (
                      <td key={j}><Skeleton height={16} /></td>
                    ))}
                  </tr>
                ))
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState icon={Inbox} title={lang === 'ta' ? 'கடன்கள் இல்லை' : 'No loans match the filter'} />
                  </td>
                </tr>
              ) : (
                paged.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="cell-strong">{l.loan_number}</div>
                      <div className="cell-sub">{l.loan_type}</div>
                    </td>
                    <td>
                      <div className="cell-strong">{l.customer_name}</div>
                      {l.customer_tamil_name && (
                        <div className="cell-sub tamil-text">{l.customer_tamil_name}</div>
                      )}
                    </td>
                    <td>
                      <div className="tabular font-medium">
                        {l.interest_rate}% {l.rate_period === 'monthly' ? '/ month' : 'p.a.'}
                      </div>
                      <div className="cell-sub" style={{ textTransform: 'capitalize' }}>
                        {l.interest_type} • {l.tenure_months}m
                      </div>
                    </td>
                    <td className="num-right font-medium">
                      <Money amount={l.principal_outstanding} status={l.status} decimals />
                    </td>
                    <td className="num-right font-medium">
                      <Money amount={l.interest_outstanding} status={l.status} decimals />
                    </td>
                    <td className="num-right cell-strong">
                      <Money amount={l.total_outstanding} status={l.status} />
                    </td>
                    <td>
                      <span className={`badge badge-dot badge-${l.status}`}>
                        {t.status[l.status] || l.status}
                      </span>
                    </td>
                    <td>
                      <div className="row row-gap-2">
                        <button className="btn btn-secondary btn-sm btn-icon" onClick={() => openDetail(l.id)} title={lang === 'ta' ? 'அட்டவணை பார்' : 'View Schedule'}>
                          <Eye size={14} />
                        </button>
                        {l.status !== 'closed' && (
                          <>
                            <button
                              className="btn btn-secondary btn-sm btn-icon"
                              onClick={() => onOpenRecordPayment(l.id)}
                              title={t.actions.recordPayment}
                            >
                              <IndianRupee size={14} />
                            </button>
                            <button
                              className="btn btn-secondary btn-sm btn-icon"
                              onClick={() => onOpenQuickReminder(l.id, l.status === 'overdue' ? 'firm' : 'polite')}
                              title={t.actions.sendReminder}
                            >
                              <MessageSquare size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="mobile-card-list" style={{ padding: 'var(--space-4)' }}>
          {loading && Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card" style={{ padding: 14 }}><Skeleton height={60} radius={8} /></div>
          ))}
          {!loading && paged.length === 0 && (
            <EmptyState icon={Inbox} title={lang === 'ta' ? 'கடன்கள் இல்லை' : 'No loans match the filter'} />
          )}
          {!loading && paged.map((l) => (
            <div key={`m-${l.id}`} className="card" style={{ padding: 14 }}>
              <div className="row row-between" style={{ alignItems: 'flex-start', marginBottom: 10 }}>
                <div>
                  <div className="cell-strong text-md">{l.customer_name}</div>
                  <div className="cell-sub">{l.loan_number} • {l.customer_phone}</div>
                </div>
                <span className={`badge badge-dot badge-${l.status}`}>{t.status[l.status] || l.status}</span>
              </div>
              <div className="row row-between" style={{ padding: '8px 0', borderTop: '1px solid var(--border-inner)', borderBottom: '1px solid var(--border-inner)', marginBottom: 10 }}>
                <span className="muted text-sm">{lang === 'ta' ? 'மொத்த நிலுவை' : 'Total Outstanding'}</span>
                <Money amount={l.total_outstanding} status={l.status} className="font-semibold text-lg" />
              </div>
              <div className="row row-gap-2">
                <button className="btn btn-sm btn-secondary grow" onClick={() => openDetail(l.id)}>
                  <Eye size={14} /> {lang === 'ta' ? 'விவரம்' : 'View'}
                </button>
                {l.status !== 'closed' && can('payments', 'create') && (
                  <button className="btn btn-sm btn-primary grow" onClick={() => onOpenRecordPayment(l.id)}>
                    <IndianRupee size={14} /> {lang === 'ta' ? 'வசூல்' : 'Collect'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {!loading && loans.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={loans.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>

      {/* Loan detail modal */}
      {selectedLoanDetail && (
        <div className="modal-backdrop" onClick={() => setSelectedLoanDetail(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">
                  <FileSpreadsheet size={20} style={{ color: 'var(--primary)', verticalAlign: '-4px', marginRight: 6 }} />
                  {selectedLoanDetail.loan.loan_number}
                </h2>
                <div className="modal-subtitle tamil-text">{selectedLoanDetail.loan.customer_name}</div>
                <div className="muted text-sm" style={{ marginTop: 2 }}>
                  {selectedLoanDetail.loan.loan_type} • {lang === 'ta' ? 'வழங்கப்பட்ட தேதி' : 'Disbursed'} {String(selectedLoanDetail.loan.disbursement_date).slice(0, 10)}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm btn-icon" onClick={() => setSelectedLoanDetail(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="grid-12" style={{ marginBottom: 20 }}>
              <div className="col-4 callout">
                <div className="split-label">{lang === 'ta' ? 'அசல் நிலுவை' : 'Principal Outstanding'}</div>
                <div className="tabular text-xl font-bold text-primary-accent" style={{ margin: '4px 0' }}>
                  {formatINR(selectedLoanDetail.loan.principal_outstanding)}
                </div>
                <div className="muted text-xs">
                  {lang === 'ta' ? 'வழங்கப்பட்டது' : 'of'} {formatINR(selectedLoanDetail.loan.principal_amount)}
                </div>
              </div>
              <div className="col-4 callout callout-warning">
                <div className="split-label">{lang === 'ta' ? 'வட்டி நிலுவை' : 'Interest Outstanding'}</div>
                <div className="tabular text-xl font-bold text-warning" style={{ margin: '4px 0' }}>
                  {formatINR(selectedLoanDetail.loan.interest_outstanding)}
                </div>
                <div className="muted text-xs">
                  {selectedLoanDetail.loan.interest_rate}% {selectedLoanDetail.loan.rate_period === 'monthly' ? '/ month' : 'p.a.'}
                </div>
              </div>
              <div className="col-4 callout callout-neutral">
                <div className="split-label">{lang === 'ta' ? 'மொத்த நிலுவை' : 'Total Outstanding'}</div>
                <div className="tabular text-xl font-bold" style={{ margin: '4px 0' }}>
                  {formatINR(selectedLoanDetail.loan.total_outstanding)}
                </div>
                <div className="muted text-xs">
                  EMI: {formatINR(selectedLoanDetail.loan.emi_amount)}/mo
                </div>
              </div>
            </div>

            <h3 className="text-lg" style={{ margin: '0 0 10px' }}>
              {lang === 'ta' ? 'திருப்பிச் செலுத்தும் அட்டவணை' : 'Repayment Schedule'}
            </h3>
            <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{lang === 'ta' ? 'தேதி' : 'Due Date'}</th>
                    <th>{lang === 'ta' ? 'அசல்' : 'Principal'}</th>
                    <th>{lang === 'ta' ? 'வட்டி' : 'Interest'}</th>
                    <th>{lang === 'ta' ? 'மொத்த தவணை' : 'Total EMI'}</th>
                    <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedLoanDetail.schedule.map((row) => (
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
          </div>
        </div>
      )}
    </div>
  );
}
