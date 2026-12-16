import React, { useState, useEffect } from 'react';
import { Search, UserPlus, ShieldCheck, ShieldAlert, Phone, MapPin, X, Users, Inbox } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { Skeleton, EmptyState, ProgressBar, Money } from './ui';

export default function CustomersView({ lang, refreshKey, onCustomerCreated }) {
  const { can } = useWorkspace();
  const t = translations[lang];
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({
    full_name: '',
    tamil_name: '',
    phone: '',
    whatsapp_number: '',
    city: 'Chennai',
    address: '',
    kyc_type: 'Aadhaar',
    kyc_number: '',
    kyc_verified: true,
    preferred_language: 'ta',
    notes: '',
  });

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

  async function handleCreate(e) {
    e.preventDefault();
    await apiFetch('/customers', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({
      full_name: '',
      tamil_name: '',
      phone: '',
      whatsapp_number: '',
      city: 'Chennai',
      address: '',
      kyc_type: 'Aadhaar',
      kyc_number: '',
      kyc_verified: true,
      preferred_language: 'ta',
      notes: '',
    });
    loadCustomers();
    if (onCustomerCreated) onCustomerCreated();
  }

  async function openDetail(id) {
    const data = await apiFetch(`/customers/${id}`);
    setDetail(data);
  }

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div>
          <h1 className="page-title tamil-text">{t.nav.customers}</h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'வாடிக்கையாளர் சுயவிவரம், KYC நிலை மற்றும் நம்பகத்தன்மை மதிப்பெண்.'
              : 'Borrower directory, KYC verification, trust scores & 360° ledger.'}
          </p>
        </div>
        {can('customers', 'create') && (
          <div className="page-actions">
            <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
              <UserPlus size={16} strokeWidth={2} />
              {t.actions.addCustomer}
            </button>
          </div>
        )}
      </div>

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
          {!loading && (
            <span className="pill-meta">
              {customers.length} {lang === 'ta' ? 'வாடிக்கையாளர்கள்' : 'customers'}
            </span>
          )}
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
              <span className={`badge ${c.kyc_verified ? 'badge-paid' : 'badge-warning'}`}>
                {c.kyc_verified ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
                {c.kyc_verified ? (lang === 'ta' ? 'KYC சரி' : 'KYC Verified') : (lang === 'ta' ? 'KYC நிலுவை' : 'Pending KYC')}
              </span>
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
                  {c.trust_score}/100
                </div>
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <ProgressBar
                value={c.trust_score}
                max={100}
                color="var(--text-muted)"
                height={3}
              />
            </div>
          </div>
        ))
      )}

      {/* Add Customer Modal */}
      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">
                  <UserPlus size={20} style={{ color: 'var(--primary)', verticalAlign: '-4px', marginRight: 6 }} />
                  {t.actions.addCustomer}
                </h2>
              </div>
              <button className="btn btn-secondary btn-sm btn-icon" onClick={() => setShowAdd(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="grid-12" style={{ gap: 12 }}>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'பெயர் (ஆங்கிலம்) *' : 'Full Name (English) *'}</label>
                  <input className="input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label tamil-text">பெயர் (Tamil Name)</label>
                  <input className="input tamil-text" value={form.tamil_name} onChange={(e) => setForm({ ...form, tamil_name: e.target.value })} />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'தொலைபேசி எண் *' : 'Phone Number *'}</label>
                  <input className="input" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'WhatsApp எண்' : 'WhatsApp Number'}</label>
                  <input className="input" value={form.whatsapp_number} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} placeholder={lang === 'ta' ? 'காலியாக இருந்தால் தொலைபேசி எண்' : 'Same as phone if blank'} />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'நகரம்' : 'City'}</label>
                  <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'விருப்ப மொழி' : 'Preferred Language'}</label>
                  <select className="select" value={form.preferred_language} onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}>
                    <option value="ta">Tamil (தமிழ்)</option>
                    <option value="en">English</option>
                    <option value="bilingual">Bilingual (EN + TA)</option>
                  </select>
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'KYC வகை' : 'KYC Type'}</label>
                  <select className="select" value={form.kyc_type} onChange={(e) => setForm({ ...form, kyc_type: e.target.value })}>
                    <option value="Aadhaar">Aadhaar</option>
                    <option value="PAN">PAN</option>
                    <option value="Voter ID">Voter ID</option>
                  </select>
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'KYC எண்' : 'KYC Number'}</label>
                  <input className="input" value={form.kyc_number} onChange={(e) => setForm({ ...form, kyc_number: e.target.value })} />
                </div>
                <div className="col-12 form-group">
                  <label className="form-label">{lang === 'ta' ? 'முகவரி' : 'Address'}</label>
                  <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>{lang === 'ta' ? 'ரத்து' : 'Cancel'}</button>
                <button type="submit" className="btn btn-primary">{lang === 'ta' ? 'சேமி' : 'Save Customer'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer 360 Ledger Modal */}
      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{detail.customer.full_name}</h2>
                <div className="modal-subtitle tamil-text">
                  {detail.customer.tamil_name} • {detail.customer.customer_code} • {detail.customer.phone}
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
