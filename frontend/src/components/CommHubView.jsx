import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  PhoneCall,
  Send,
  Copy,
  Check,
  CalendarClock,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Inbox,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { EmptyState } from './ui';

export default function CommHubView({ lang, preselectedLoanId, preselectedTone, refreshKey, onDataChanged }) {
  const t = translations[lang];
  const [loans, setLoans] = useState([]);
  const [comms, setComms] = useState([]);
  const [promises, setPromises] = useState([]);

  const [selectedLoanId, setSelectedLoanId] = useState(preselectedLoanId || '');
  const [tone, setTone] = useState(preselectedTone || 'polite');
  const [msgLang, setMsgLang] = useState('bilingual');
  const [channel, setChannel] = useState('WhatsApp');
  const [outcome, setOutcome] = useState('Sent');
  const [messageText, setMessageText] = useState('');
  const [waUrl, setWaUrl] = useState('');
  const [breakdown, setBreakdown] = useState(null);
  const [copied, setCopied] = useState(false);

  const [promisedAmount, setPromisedAmount] = useState('');
  const [promisedDate, setPromisedDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadAll();
  }, [refreshKey]);

  useEffect(() => {
    if (preselectedLoanId) setSelectedLoanId(String(preselectedLoanId));
    if (preselectedTone) setTone(preselectedTone);
  }, [preselectedLoanId, preselectedTone]);

  useEffect(() => {
    if (selectedLoanId) {
      generateMessage(selectedLoanId, tone, msgLang);
    }
  }, [selectedLoanId, tone, msgLang]);

  async function loadAll() {
    const [loansData, commData] = await Promise.all([
      apiFetch('/loans'),
      apiFetch('/communications'),
    ]);
    const activeOrOverdue = loansData.filter((l) => l.status !== 'closed');
    setLoans(loansData);
    setComms(commData.communications);
    setPromises(commData.promises);
    if (!selectedLoanId && activeOrOverdue.length > 0) {
      setSelectedLoanId(String(activeOrOverdue[0].id));
    }
  }

  async function generateMessage(loanId, selectedTone, selectedLang) {
    try {
      const res = await apiFetch('/communications/generate', {
        method: 'POST',
        body: JSON.stringify({
          loan_id: Number(loanId),
          tone: selectedTone,
          language: selectedLang,
        }),
      });
      setMessageText(res.message);
      setWaUrl(res.whatsapp_url);
      setBreakdown(res.breakdown);
      setPromisedAmount(String(Math.round(res.breakdown.totalDue || 0)));
    } catch {
      // ignore if loan not found
    }
  }

  async function handleLogCommunication(e) {
    e.preventDefault();
    const loan = loans.find((l) => String(l.id) === String(selectedLoanId));
    if (!loan || !messageText.trim()) return;

    setSaving(true);
    try {
      await apiFetch('/communications', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: loan.customer_id,
          loan_id: loan.id,
          channel,
          direction: channel === 'Phone Call' ? 'outbound' : 'outbound',
          language: msgLang,
          tone,
          message_text: messageText,
          outcome,
          promised_amount: outcome === 'Promise to Pay' ? Number(promisedAmount) : undefined,
          promised_date: outcome === 'Promise to Pay' ? promisedDate : undefined,
        }),
      });
      await loadAll();
      if (onDataChanged) onDataChanged();
    } finally {
      setSaving(false);
    }
  }

  async function updatePromiseStatus(id, status) {
    await apiFetch(`/communications/promises/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
    if (onDataChanged) onDataChanged();
  }

  function handleCopy() {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const pendingCount = promises.filter((p) => p.status === 'pending').length;

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div>
          <h1 className="page-title tamil-text">
            {lang === 'ta' ? 'இருமொழி வாடிக்கையாளர் தொடர்பு மையம்' : 'Bilingual Communication Hub & Promise Tracker'}
          </h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'தமிழ் & ஆங்கிலத்தில் உடனடி WhatsApp/SMS நினைவூட்டல்கள், அழைப்புப் பதிவு மற்றும் பணம் செலுத்தும் வாக்குறுதி கண்காணிப்பு.'
              : 'Generate instant English / Tamil WhatsApp & SMS reminders, log call outcomes, and track Promise-to-Pay commitments.'}
          </p>
        </div>
        <div className="page-actions">
          <span className="pill-meta pill-meta-warning">{pendingCount} {lang === 'ta' ? 'நிலுவை வாக்குறுதிகள்' : 'pending promises'}</span>
        </div>
      </div>

      {/* Left: Smart Bilingual Reminder Studio */}
      <div className="col-7 card">
        <div className="card-header">
          <h3 className="card-title">
            <MessageSquare size={18} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'ஸ்மார்ட் நினைவூட்டல் உருவாக்கி' : 'Smart Bilingual Reminder Studio'}
          </h3>
          {breakdown && (
            <span className="badge badge-upcoming tabular">
              {lang === 'ta' ? 'நிலுவை' : 'Due'}: {formatINR(breakdown.totalDue)} (P: {formatINR(breakdown.principalDue)} + I: {formatINR(breakdown.interestDue)})
            </span>
          )}
        </div>

        <form onSubmit={handleLogCommunication}>
          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'கடன் / வாடிக்கையாளர் தேர்வு' : 'Select Loan / Borrower'}</label>
              <select
                className="select"
                value={selectedLoanId}
                onChange={(e) => setSelectedLoanId(e.target.value)}
              >
                {loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.loan_number} — {l.customer_name} ({l.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="col-3 form-group">
              <label className="form-label">{lang === 'ta' ? 'செய்தி தொனி' : 'Message Tone'}</label>
              <select className="select" value={tone} onChange={(e) => setTone(e.target.value)}>
                <option value="polite">{lang === 'ta' ? 'மரியாதை நினைவூட்டல்' : 'Polite Reminder'}</option>
                <option value="firm">{lang === 'ta' ? 'உறுதியான நிலுவை' : 'Firm Overdue'}</option>
                <option value="final">{lang === 'ta' ? 'இறுதி அறிவிப்பு' : 'Final Notice'}</option>
                <option value="receipt">{lang === 'ta' ? 'வசூல் நன்றி' : 'Payment Thanks'}</option>
              </select>
            </div>

            <div className="col-3 form-group">
              <label className="form-label">{lang === 'ta' ? 'மொழி' : 'Language'}</label>
              <select className="select" value={msgLang} onChange={(e) => setMsgLang(e.target.value)}>
                <option value="bilingual">Bilingual (EN + தமிழ்)</option>
                <option value="ta">Tamil Only (தமிழ்)</option>
                <option value="en">English Only</option>
              </select>
            </div>

            <div className="col-12 form-group">
              <label className="form-label">{lang === 'ta' ? 'உருவாக்கப்பட்ட செய்தி (அனுப்பும் முன் திருத்தலாம்)' : 'Generated Message (Editable before sending)'}</label>
              <textarea
                className="textarea tamil-text"
                rows={4}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
              />
            </div>

            <div className="col-4 form-group">
              <label className="form-label">{lang === 'ta' ? 'தடம்' : 'Channel'}</label>
              <select className="select" value={channel} onChange={(e) => setChannel(e.target.value)}>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Phone Call">{lang === 'ta' ? 'தொலைபேசி அழைப்பு' : 'Phone Call'}</option>
                <option value="SMS">SMS</option>
                <option value="In-Person">{lang === 'ta' ? 'நேரடி சந்திப்பு' : 'In-Person Visit'}</option>
              </select>
            </div>

            <div className="col-8 form-group">
              <label className="form-label">{lang === 'ta' ? 'தொடர்பு விளைவு' : 'Communication Outcome'}</label>
              <select className="select" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                <option value="Sent">{lang === 'ta' ? 'நினைவூட்டல் அனுப்பப்பட்டது' : 'Sent Reminder'}</option>
                <option value="Promise to Pay">{lang === 'ta' ? 'பணம் செலுத்த வாக்குறுதி' : 'Promise to Pay (Schedule Follow-up)'}</option>
                <option value="Requested Extension">{lang === 'ta' ? 'நீட்டிப்பு கோரியது' : 'Requested Extension'}</option>
                <option value="No Answer">{lang === 'ta' ? 'பதில் இல்லை' : 'No Answer / Switched Off'}</option>
                <option value="Paid">{lang === 'ta' ? 'செலுத்தியதாக உறுதி' : 'Confirmed Paid'}</option>
              </select>
            </div>

            {outcome === 'Promise to Pay' && (
              <>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'வாக்களித்த தொகை (₹)' : 'Promised Amount (₹)'}</label>
                  <input
                    type="number"
                    className="input tabular"
                    value={promisedAmount}
                    onChange={(e) => setPromisedAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6 form-group">
                  <label className="form-label">{lang === 'ta' ? 'வாக்களித்த தேதி' : 'Promised Date'}</label>
                  <input
                    type="date"
                    className="input"
                    value={promisedDate}
                    onChange={(e) => setPromisedDate(e.target.value)}
                    required
                  />
                </div>
              </>
            )}
          </div>

          <div className="row row-gap-3 row-wrap" style={{ marginTop: 8 }}>
            <a
              href={waUrl || '#'}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={16} />
              {lang === 'ta' ? 'WhatsApp மூலம் அனுப்பு' : 'Send via WhatsApp'}
            </a>
            <button type="button" className="btn btn-secondary" onClick={handleCopy}>
              {copied ? <Check size={16} style={{ color: 'var(--success)' }} /> : <Copy size={16} />}
              {copied ? (lang === 'ta' ? 'நகலெடுக்கப்பட்டது!' : 'Copied!') : (lang === 'ta' ? 'உரை நகலெடு' : 'Copy Text')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Send size={16} />
              {saving ? (lang === 'ta' ? 'பதிவு செய்யப்படுகிறது...' : 'Logging...') : (lang === 'ta' ? 'தொடர்பு பதிவு' : 'Log Communication')}
            </button>
          </div>
        </form>
      </div>

      {/* Right: Promise-to-Pay Tracker */}
      <div className="col-5 card">
        <div className="card-header">
          <h3 className="card-title">
            <CalendarClock size={18} style={{ color: 'var(--warning)' }} />
            {lang === 'ta' ? 'வாக்குறுதி கண்காணிப்பு' : 'Promise-to-Pay Tracker'}
          </h3>
          <span className="badge badge-pending">{pendingCount} {lang === 'ta' ? 'நிலுவை' : 'Pending'}</span>
        </div>

        <div className="stack stack-gap-3" style={{ maxHeight: 440, overflowY: 'auto' }}>
          {promises.length === 0 && (
            <EmptyState icon={Inbox} title={lang === 'ta' ? 'வாக்குறுதிகள் இல்லை' : 'No promise-to-pay commitments recorded'} />
          )}
          {promises.map((p) => (
            <div key={p.id} className={`list-item ${p.status === 'pending' ? 'warning' : ''}`}>
              <div className="row row-between">
                <strong className="tamil-text">{lang === 'ta' && p.customer_tamil_name ? p.customer_tamil_name : p.customer_name}</strong>
                <span className={`badge badge-${p.status}`}>{t.status[p.status] || p.status}</span>
              </div>
              <div className="tabular text-sm font-semibold" style={{ marginTop: 4 }}>
                {p.loan_number} • {formatINR(p.promised_amount)} • {lang === 'ta' ? 'தேதி' : 'Due'} {String(p.promised_date).slice(0, 10)}
              </div>
              {p.notes && <div className="muted text-sm" style={{ marginTop: 4 }}>{p.notes}</div>}
              {p.status === 'pending' && (
                <div className="row row-gap-2" style={{ marginTop: 10 }}>
                  <button className="btn btn-sm btn-secondary" onClick={() => updatePromiseStatus(p.id, 'fulfilled')}>
                    <CheckCircle2 size={14} style={{ color: 'var(--success)' }} /> {lang === 'ta' ? 'நிறைவேற்றப்பட்டது' : 'Mark Fulfilled'}
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => updatePromiseStatus(p.id, 'broken')}>
                    <XCircle size={14} style={{ color: 'var(--danger)' }} /> {lang === 'ta' ? 'மீறப்பட்டது' : 'Broken'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom: Communication Timeline */}
      <div className="col-12 card card-flush">
        <div className="card-header" style={{ margin: 0, padding: 'var(--space-5) var(--space-5) var(--space-3)' }}>
          <h3 className="card-title">
            <PhoneCall size={18} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'தொடர்பு தணிக்கை காலக்கெடு' : 'Communication Audit Timeline'}
          </h3>
          <span className="pill-meta">{comms.length} {lang === 'ta' ? 'பதிவுகள்' : 'entries'}</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{lang === 'ta' ? 'தேதி' : 'Date'}</th>
                <th>{lang === 'ta' ? 'வாடிக்கையாளர்' : 'Borrower'}</th>
                <th>Loan #</th>
                <th>{lang === 'ta' ? 'தடம்' : 'Channel'}</th>
                <th>{lang === 'ta' ? 'விளைவு' : 'Outcome'}</th>
                <th>{lang === 'ta' ? 'செய்தி / அழைப்பு குறிப்புகள்' : 'Message / Call Notes'}</th>
                <th>{lang === 'ta' ? 'ஊழியர்' : 'Staff'}</th>
              </tr>
            </thead>
            <tbody>
              {comms.map((cm) => (
                <tr key={cm.id}>
                  <td className="tabular nowrap">{String(cm.created_at).slice(0, 10)}</td>
                  <td>
                    <div className="cell-strong">{cm.customer_name}</div>
                    {cm.customer_tamil_name && <div className="cell-sub tamil-text">{cm.customer_tamil_name}</div>}
                  </td>
                  <td className="font-medium">{cm.loan_number || '—'}</td>
                  <td><span className="badge badge-upcoming">{cm.channel}</span></td>
                  <td><span className="badge badge-partially_paid">{cm.outcome}</span></td>
                  <td className="tamil-text" style={{ maxWidth: 420 }}>{cm.message_text}</td>
                  <td className="muted">{cm.staff_name}</td>
                </tr>
              ))}
              {comms.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState icon={Inbox} title={lang === 'ta' ? 'தொடர்புகள் இல்லை' : 'No communications logged'} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
