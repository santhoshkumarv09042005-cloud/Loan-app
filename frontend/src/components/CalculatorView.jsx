import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, TrendingUp, Clock } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR } from '../i18n/translations';
import { SegmentedControl, DonutChart } from './ui';

export default function CalculatorView({ lang }) {
  const [principal, setPrincipal] = useState(300000);
  const [rate, setRate] = useState(18);
  const [ratePeriod, setRatePeriod] = useState('annual');
  const [interestType, setInterestType] = useState('reducing');
  const [tenure, setTenure] = useState(12);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      apiFetch('/loans/preview', {
        method: 'POST',
        body: JSON.stringify({
          principal_amount: Number(principal),
          interest_rate: Number(rate),
          rate_period: ratePeriod,
          interest_type: interestType,
          tenure_months: Number(tenure),
        }),
      })
        .then(setResult)
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [principal, rate, ratePeriod, interestType, tenure]);

  const donut = useMemo(() => {
    if (!result) return [];
    return [
      { label: lang === 'ta' ? 'அசல்' : 'Principal', value: Number(principal), color: 'var(--primary)' },
      { label: lang === 'ta' ? 'வட்டி' : 'Interest', value: Number(result.total_interest), color: 'var(--warning)' },
    ];
  }, [result, principal, lang]);

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div>
          <h1 className="page-title tamil-text">
            {lang === 'ta' ? 'கடன் EMI & வட்டி கணிப்பான்' : 'Interactive EMI & Interest Simulator'}
          </h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'கடன் வழங்குவதற்கு முன் Reducing Balance vs Flat Interest அட்டவணையை ஒப்பிடுக.'
              : 'Compare Reducing Balance vs Flat Interest schedules before disbursing a loan.'}
          </p>
        </div>
      </div>

      <div className="col-5 card">
        <div className="card-header">
          <h3 className="card-title">
            <Calculator size={18} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'கடன் அளவுருக்கள்' : 'Loan Parameters'}
          </h3>
        </div>

        <div className="form-group">
          <label className="form-label">{lang === 'ta' ? 'அசல் தொகை (₹)' : 'Principal Amount (₹)'}</label>
          <input type="number" className="input tabular" value={principal} onChange={(e) => setPrincipal(e.target.value)} min={1000} step={5000} />
        </div>

        <div className="grid-12" style={{ gap: 12 }}>
          <div className="col-6 form-group">
            <label className="form-label">{lang === 'ta' ? 'வட்டி விகிதம் (%)' : 'Interest Rate (%)'}</label>
            <input type="number" step="0.1" className="input tabular" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div className="col-6 form-group">
            <label className="form-label">{lang === 'ta' ? 'விகித காலம்' : 'Rate Period'}</label>
            <select className="select" value={ratePeriod} onChange={(e) => setRatePeriod(e.target.value)}>
              <option value="annual">% p.a. (Annual)</option>
              <option value="monthly">% / month (Monthly)</option>
            </select>
          </div>
          <div className="col-6 form-group">
            <label className="form-label">{lang === 'ta' ? 'கணக்கீட்டு முறை' : 'Calculation Method'}</label>
            <select className="select" value={interestType} onChange={(e) => setInterestType(e.target.value)}>
              <option value="reducing">Reducing Balance</option>
              <option value="flat">Flat Rate</option>
            </select>
          </div>
          <div className="col-6 form-group">
            <label className="form-label">{lang === 'ta' ? 'காலம் (மாதங்கள்)' : 'Tenure (Months)'}</label>
            <input type="number" className="input tabular" value={tenure} onChange={(e) => setTenure(e.target.value)} min={1} max={120} />
          </div>
        </div>

        {result && (
          <div className="callout" style={{ marginTop: 16 }}>
            <div className="split-label">{lang === 'ta' ? 'மாதாந்திர தவணை (EMI)' : 'Monthly EMI'}</div>
            <div className="tabular text-4xl font-bold text-primary-accent" style={{ margin: '4px 0 12px' }}>
              {formatINR(result.emi_amount)}
            </div>
            <div className="split-row">
              <div className="split-item">
                <span className="split-label">{lang === 'ta' ? 'அசல்' : 'Principal'}</span>
                <span className="split-value tabular">{formatINR(principal)}</span>
              </div>
              <div className="split-item">
                <span className="split-label">{lang === 'ta' ? 'மொத்த வட்டி' : 'Total Interest'}</span>
                <span className="split-value tabular text-warning">{formatINR(result.total_interest)}</span>
              </div>
              <div className="split-item">
                <span className="split-label">{lang === 'ta' ? 'மொத்த செலுத்தத்தக்கது' : 'Total Payable'}</span>
                <span className="split-value tabular">{formatINR(result.total_payable)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="col-7 stack stack-gap-4">
        {result && (
          <div className="card">
            <div className="card-header no-border" style={{ marginBottom: 8 }}>
              <h3 className="card-title">
                <TrendingUp size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'அசல் vs வட்டி பகிர்வு' : 'Principal vs Interest Split'}
              </h3>
            </div>
            <DonutChart
              data={donut}
              centerValue={formatINR(result.total_payable)}
              centerLabel={lang === 'ta' ? 'மொத்தம்' : 'Total'}
            />
          </div>
        )}

        <div className="card card-flush">
          <div className="card-header" style={{ margin: 0, padding: 'var(--space-5) var(--space-5) var(--space-3)' }}>
            <h3 className="card-title">
              <Clock size={18} style={{ color: 'var(--primary)' }} />
              {lang === 'ta' ? 'மாதாந்திர தவணை அட்டவணை' : 'Month-by-Month Amortization Schedule'}
            </h3>
          </div>
          <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{lang === 'ta' ? 'தேதி' : 'Due Date'}</th>
                  <th className="num-right">{lang === 'ta' ? 'அசல்' : 'Principal'}</th>
                  <th className="num-right">{lang === 'ta' ? 'வட்டி' : 'Interest'}</th>
                  <th className="num-right">{lang === 'ta' ? 'மொத்த தவணை' : 'Total EMI'}</th>
                </tr>
              </thead>
              <tbody>
                {(result?.schedule || []).map((row) => (
                  <tr key={row.installment_no}>
                    <td className="tabular">{row.installment_no}</td>
                    <td className="tabular">{row.due_date}</td>
                    <td className="num-right tabular text-primary-accent font-semibold">{formatINR(row.principal_due)}</td>
                    <td className="num-right tabular text-warning font-semibold">{formatINR(row.interest_due)}</td>
                    <td className="num-right tabular cell-strong">{formatINR(row.total_due)}</td>
                  </tr>
                ))}
                {(!result || !result.schedule || result.schedule.length === 0) && (
                  <tr>
                    <td colSpan={5} className="muted text-center" style={{ padding: 24 }}>
                      {lang === 'ta' ? 'அட்டவணையைப் பெற மதிப்புகளை உள்ளிடவும்' : 'Enter values to see the schedule'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
