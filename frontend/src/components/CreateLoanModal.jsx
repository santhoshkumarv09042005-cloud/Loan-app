import React, { useState, useEffect } from 'react';
import { X, FileSpreadsheet } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR } from '../i18n/translations';

export default function CreateLoanModal({ onClose, onCreated, lang = 'en' }) {
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [loanType, setLoanType] = useState('Business Working Capital');
  const [principal, setPrincipal] = useState(200000);
  const [rate, setRate] = useState(18);
  const [ratePeriod, setRatePeriod] = useState('annual');
  const [interestType, setInterestType] = useState('reducing');
  const [tenure, setTenure] = useState(12);
  const [disbursementDate, setDisbursementDate] = useState(new Date().toISOString().slice(0, 10));
  const [collateral, setCollateral] = useState('');
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch('/customers').then((rows) => {
      setCustomers(rows);
      if (rows[0]) setCustomerId(String(rows[0].id));
    });
  }, []);

  useEffect(() => {
    if (!principal || !tenure) return;
    apiFetch('/loans/preview', {
      method: 'POST',
      body: JSON.stringify({
        principal_amount: Number(principal),
        interest_rate: Number(rate),
        rate_period: ratePeriod,
        interest_type: interestType,
        tenure_months: Number(tenure),
        disbursement_date: disbursementDate,
      }),
    })
      .then(setPreview)
      .catch(() => {});
  }, [principal, rate, ratePeriod, interestType, tenure, disbursementDate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/loans', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: Number(customerId),
          loan_type: loanType,
          principal_amount: Number(principal),
          interest_rate: Number(rate),
          rate_period: ratePeriod,
          interest_type: interestType,
          tenure_months: Number(tenure),
          disbursement_date: disbursementDate,
          collateral_note: collateral,
        }),
      });
      onCreated();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <FileSpreadsheet size={20} style={{ color: 'var(--primary)', verticalAlign: '-4px', marginRight: 6 }} />
              {lang === 'ta' ? 'புதிய கடன் உருவாக்கு' : 'Create New Loan'}
            </h2>
          </div>
          <button className="btn btn-secondary btn-sm btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-6 form-group">
              <label className="form-label">Borrower *</label>
              <select className="select" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 form-group">
              <label className="form-label">Loan Type</label>
              <input className="input" value={loanType} onChange={(e) => setLoanType(e.target.value)} />
            </div>

            <div className="col-4 form-group">
              <label className="form-label">Principal Amount (₹) *</label>
              <input type="number" className="input tabular" value={principal} onChange={(e) => setPrincipal(e.target.value)} required min={1000} />
            </div>
            <div className="col-4 form-group">
              <label className="form-label">Interest Rate (%)</label>
              <input type="number" step="0.1" className="input tabular" value={rate} onChange={(e) => setRate(e.target.value)} required />
            </div>
            <div className="col-4 form-group">
              <label className="form-label">Rate Period</label>
              <select className="select" value={ratePeriod} onChange={(e) => setRatePeriod(e.target.value)}>
                <option value="annual">% p.a.</option>
                <option value="monthly">% / month</option>
              </select>
            </div>

            <div className="col-4 form-group">
              <label className="form-label">Interest Method</label>
              <select className="select" value={interestType} onChange={(e) => setInterestType(e.target.value)}>
                <option value="reducing">Reducing Balance</option>
                <option value="flat">Flat Rate</option>
              </select>
            </div>
            <div className="col-4 form-group">
              <label className="form-label">Tenure (Months) *</label>
              <input type="number" className="input tabular" value={tenure} onChange={(e) => setTenure(e.target.value)} required min={1} max={120} />
            </div>
            <div className="col-4 form-group">
              <label className="form-label">Disbursement Date</label>
              <input type="date" className="input" value={disbursementDate} onChange={(e) => setDisbursementDate(e.target.value)} />
            </div>

            <div className="col-12 form-group">
              <label className="form-label">Collateral / Security Note</label>
              <input className="input" value={collateral} onChange={(e) => setCollateral(e.target.value)} placeholder="e.g., Shop lease, gold pledge, PDCs" />
            </div>
          </div>

          {preview && (
            <div className="callout" style={{ marginBottom: 16 }}>
              <div className="split-row">
                <div className="split-item">
                  <span className="split-label">Calculated EMI</span>
                  <span className="split-value tabular text-primary-accent text-lg">{formatINR(preview.emi_amount)}/mo</span>
                </div>
                <div className="split-item">
                  <span className="split-label">Total Interest</span>
                  <span className="split-value tabular text-warning">{formatINR(preview.total_interest)}</span>
                </div>
                <div className="split-item">
                  <span className="split-label">Total Payable</span>
                  <span className="split-value tabular">{formatINR(preview.total_payable)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating Loan...' : 'Disburse & Generate Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
