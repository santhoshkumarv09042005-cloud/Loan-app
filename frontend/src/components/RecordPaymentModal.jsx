import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Copy, Check, IndianRupee } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR } from '../i18n/translations';

export default function RecordPaymentModal({ preselectedLoanId, onClose, onRecorded, lang = 'en' }) {
  const [loans, setLoans] = useState([]);
  const [loanId, setLoanId] = useState(preselectedLoanId ? String(preselectedLoanId) : '');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('UPI');
  const [refNo, setRefNo] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch('/loans').then((rows) => {
      const openLoans = rows.filter((l) => l.status !== 'closed');
      setLoans(openLoans);
      const initial = preselectedLoanId
        ? openLoans.find((l) => String(l.id) === String(preselectedLoanId))
        : openLoans[0];
      if (initial) {
        setLoanId(String(initial.id));
        setAmount(String(Math.round(Number(initial.emi_amount))));
      }
    });
  }, [preselectedLoanId]);

  function handleLoanChange(id) {
    setLoanId(id);
    const found = loans.find((l) => String(l.id) === String(id));
    if (found) setAmount(String(Math.round(Number(found.emi_amount))));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          loan_id: Number(loanId),
          amount: Number(amount),
          payment_mode: mode,
          reference_no: refNo,
          payment_date: payDate,
          notes,
        }),
      });
      setReceipt(res);
      onRecorded();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <IndianRupee size={20} style={{ color: 'var(--primary)', verticalAlign: '-4px', marginRight: 6 }} />
              {receipt
                ? (lang === 'ta' ? 'இருமொழி வசூல் ரசீது' : 'Bilingual Payment Receipt')
                : (lang === 'ta' ? 'தவணை பதிவு செய்' : 'Record Payment')}
            </h2>
          </div>
          <button className="btn btn-secondary btn-sm btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        {!receipt ? (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">{lang === 'ta' ? 'செயலில் உள்ள கடன் தேர்வு *' : 'Select Active / Overdue Loan *'}</label>
              <select className="select" value={loanId} onChange={(e) => handleLoanChange(e.target.value)} required>
                {loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.loan_number} — {l.customer_name} (Out: {formatINR(l.total_outstanding)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid-12" style={{ gap: 12 }}>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'பெறப்பட்ட தொகை (₹) *' : 'Amount Received (₹) *'}</label>
                <input type="number" className="input tabular" value={amount} onChange={(e) => setAmount(e.target.value)} required min={1} />
              </div>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'வசூல் முறை' : 'Payment Mode'}</label>
                <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="UPI">UPI</option>
                  <option value="Cash">{lang === 'ta' ? 'பணம்' : 'Cash'}</option>
                  <option value="NEFT">NEFT / IMPS</option>
                  <option value="Cheque">{lang === 'ta' ? 'காசோலை' : 'Cheque'}</option>
                </select>
              </div>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'தேதி' : 'Payment Date'}</label>
                <input type="date" className="input" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </div>
              <div className="col-6 form-group">
                <label className="form-label">{lang === 'ta' ? 'UTR / குறிப்பு எண்' : 'UTR / Reference No.'}</label>
                <input className="input" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="e.g., UPI/6301198223" />
              </div>
              <div className="col-12 form-group">
                <label className="form-label">{lang === 'ta' ? 'குறிப்புகள்' : 'Notes'}</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={lang === 'ta' ? 'விரும்பினால் குறிப்பு' : 'Optional collection note'} />
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>{lang === 'ta' ? 'ரத்து' : 'Cancel'}</button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting
                  ? (lang === 'ta' ? 'பதிவு செய்யப்படுகிறது...' : 'Recording...')
                  : (lang === 'ta' ? 'சேமி & ரசீது உருவாக்கு' : 'Save Payment & Generate Receipt')}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="alert alert-success" style={{ marginBottom: 16 }}>
              <CheckCircle2 size={20} />
              <div>
                <strong>{lang === 'ta' ? 'வசூல் பதிவாகியது!' : 'Payment Recorded!'}</strong>{' '}
                {lang === 'ta' ? 'ரசீது' : 'Receipt'} <strong>{receipt.payment.receipt_number}</strong>
              </div>
            </div>

            <div className="callout callout-neutral" style={{ marginBottom: 16 }}>
              <div className="split-row">
                <div className="split-item">
                  <span className="split-label">{lang === 'ta' ? 'அசல் வரவு' : 'Principal Credited'}</span>
                  <span className="split-value tabular text-primary-accent">{formatINR(receipt.payment.principal_component)}</span>
                </div>
                <div className="split-item">
                  <span className="split-label">{lang === 'ta' ? 'வட்டி வரவு' : 'Interest Credited'}</span>
                  <span className="split-value tabular text-warning">{formatINR(receipt.payment.interest_component)}</span>
                </div>
                <div className="split-item">
                  <span className="split-label">{lang === 'ta' ? 'மீதமுள்ள அசல்' : 'Remaining Principal'}</span>
                  <span className="split-value tabular">{formatINR(receipt.remaining_principal)}</span>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">{lang === 'ta' ? 'பகிரக்கூடிய இருமொழி ரசீது (English + தமிழ்)' : 'Shareable Bilingual Receipt (English + தமிழ்)'}</label>
              <textarea className="textarea tamil-text" readOnly rows={4} value={receipt.bilingual_receipt} />
            </div>

            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => {
                  navigator.clipboard.writeText(receipt.bilingual_receipt);
                  setCopied(true);
                }}
              >
                {copied ? <Check size={16} style={{ color: 'var(--success)' }} /> : <Copy size={16} />}
                {copied ? (lang === 'ta' ? 'நகலெடுக்கப்பட்டது!' : 'Copied Receipt!') : (lang === 'ta' ? 'ரசீது நகலெடு' : 'Copy Bilingual Receipt')}
              </button>
              <button className="btn btn-primary" onClick={onClose}>{lang === 'ta' ? 'முடிந்தது' : 'Done'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
