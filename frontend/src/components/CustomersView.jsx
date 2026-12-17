import React, { useState, useEffect } from 'react';
import { Search, UserPlus, ShieldCheck, ShieldAlert, Phone, MapPin, X, Users, Inbox } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { Skeleton, EmptyState, ProgressBar, Money } from './ui';

export default function CustomersView({ lang, refreshKey, onOpenAddCustomer }) {
  const { can } = useWorkspace();
  const t = translations[lang];
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);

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
              <button className="btn btn-secondary btn-sm btn-icon" onClick={() => setDetail(null)}><X size={16} /></button>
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
    </div>
  );
}
