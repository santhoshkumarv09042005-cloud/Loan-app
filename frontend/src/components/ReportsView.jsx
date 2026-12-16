import React, { useState, useEffect } from 'react';
import { Download, BarChart3, AlertTriangle, FileText, Inbox } from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { DonutChart, BarChart, EmptyState, Skeleton } from './ui';

const STATUS_COLORS = {
  active: 'var(--success)',
  overdue: 'var(--danger)',
  closed: 'var(--text-muted)',
};

const MODE_COLORS = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--info)', 'var(--danger)'];

export default function ReportsView({ lang }) {
  const { can } = useWorkspace();
  const t = translations[lang];
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    apiFetch('/reports/portfolio')
      .then(setReport)
      .catch((err) => setError(err.message || 'Failed to load reports'));
  }, []);

  async function handleExportCsv() {
    setError(null);
    setExporting(true);
    try {
      const csv = await apiFetch('/reports/export-csv');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'financepro-loan-ledger.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  }

  if (error) {
    return (
      <div className="card">
        <div className="alert alert-danger"><AlertTriangle size={18} />{error}</div>
      </div>
    );
  }
  if (!report) {
    return (
      <div className="grid-12">
        <div className="col-12 page-header">
          <Skeleton width={160} height={26} />
          <Skeleton width={130} height={36} radius={8} />
        </div>
        <div className="col-6 card"><Skeleton height={180} radius={8} /></div>
        <div className="col-6 card"><Skeleton height={180} radius={8} /></div>
        <div className="col-12 card"><Skeleton height={220} radius={8} /></div>
      </div>
    );
  }

  const totalLoans = report.by_status.reduce((s, r) => s + r.count, 0);
  const statusDonut = report.by_status.map((s) => ({
    label: t.status[s.status] || s.status,
    value: s.count,
    color: STATUS_COLORS[s.status] || 'var(--text-muted)',
  }));

  const modeBar = report.by_payment_mode.map((m, i) => ({
    label: m.payment_mode,
    value: m.total_amount,
    color: MODE_COLORS[i % MODE_COLORS.length],
  }));

  const totalCollected = report.by_payment_mode.reduce((s, m) => s + Number(m.total_amount || 0), 0);

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div>
          <h1 className="page-title tamil-text">{t.nav.reports}</h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'கடன் போர்ட்ஃபோலியோ ஆரோக்கியம், வசூல் முறை பகிர்வு, மற்றும் நிலுவை aging ஏற்றுமதி.'
              : 'Portfolio health, payment channel mix, and overdue aging export.'}
          </p>
        </div>
        {can('reports', 'export') && (
          <div className="page-actions">
            <button className="btn btn-primary" onClick={handleExportCsv} disabled={exporting}>
              <Download size={16} strokeWidth={2} />
              {exporting ? (lang === 'ta' ? 'ஏற்றுமதி...' : 'Exporting...') : t.actions.exportCsv}
            </button>
          </div>
        )}
      </div>

      {/* Summary tiles */}
      <div className="col-3 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'மொத்த கடன்கள்' : 'Total Loans'}</span>
        <span className="stat-tile-value">{totalLoans}</span>
      </div>
      <div className="col-3 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'மொத்த வசூல்' : 'Total Collected'}</span>
        <span className="stat-tile-value text-success">{formatINR(totalCollected)}</span>
      </div>
      <div className="col-3 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'நிலுவை கணக்குகள்' : 'Overdue Accounts'}</span>
        <span className="stat-tile-value text-danger">{report.overdue_accounts.length}</span>
      </div>
      <div className="col-3 stat-tile">
        <span className="stat-tile-label">{lang === 'ta' ? 'வசூல் முறைகள்' : 'Payment Modes'}</span>
        <span className="stat-tile-value">{report.by_payment_mode.length}</span>
      </div>

      {/* Status donut */}
      <div className="col-6 card">
        <div className="card-header">
          <h3 className="card-title">
            <BarChart3 size={18} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'கடன் நிலை வாரியான போர்ட்ஃபோலியோ' : 'Portfolio by Loan Status'}
          </h3>
        </div>
        <div style={{ padding: '8px 0' }}>
          <DonutChart data={statusDonut} centerValue={String(totalLoans)} centerLabel={lang === 'ta' ? 'கடன்கள்' : 'Loans'} />
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <thead>
              <tr>
                <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                <th className="num-right">{lang === 'ta' ? 'கடன்கள்' : 'Loans'}</th>
                <th className="num-right">{lang === 'ta' ? 'அசல்' : 'Principal Out.'}</th>
                <th className="num-right">{lang === 'ta' ? 'வட்டி' : 'Interest Out.'}</th>
              </tr>
            </thead>
            <tbody>
              {report.by_status.map((s) => (
                <tr key={s.status}>
                  <td><span className={`badge badge-dot badge-${s.status}`}>{t.status[s.status] || s.status}</span></td>
                  <td className="num-right cell-strong">{s.count}</td>
                  <td className="num-right tabular">{formatINR(s.principal_outstanding)}</td>
                  <td className="num-right tabular">{formatINR(s.interest_outstanding)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mode bar chart */}
      <div className="col-6 card">
        <div className="card-header">
          <h3 className="card-title">
            <BarChart3 size={18} style={{ color: 'var(--success)' }} />
            {lang === 'ta' ? 'வசூல் முறை வாரியான சேகரிப்பு' : 'Collections by Payment Mode'}
          </h3>
        </div>
        {modeBar.length > 0 ? (
          <div style={{ padding: '8px 0' }}>
            <BarChart
              data={modeBar}
              height={200}
              formatValue={(v) => '₹' + (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
            />
          </div>
        ) : (
          <EmptyState icon={Inbox} title={lang === 'ta' ? 'தரவு இல்லை' : 'No data'} />
        )}
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <thead>
              <tr>
                <th>{lang === 'ta' ? 'முறை' : 'Mode'}</th>
                <th className="num-right">{lang === 'ta' ? 'பரிவர்த்தனைகள்' : 'Txns'}</th>
                <th className="num-right">{lang === 'ta' ? 'மொத்த வசூல்' : 'Total Collected'}</th>
              </tr>
            </thead>
            <tbody>
              {report.by_payment_mode.map((m) => (
                <tr key={m.payment_mode}>
                  <td><span className="badge badge-upcoming">{m.payment_mode}</span></td>
                  <td className="num-right tabular">{m.count}</td>
                  <td className="num-right cell-strong text-success">{formatINR(m.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Overdue accounts */}
      <div className="col-12 card card-flush">
        <div className="card-header" style={{ margin: 0, padding: 'var(--space-5) var(--space-5) var(--space-3)' }}>
          <h3 className="card-title">
            <AlertTriangle size={18} style={{ color: 'var(--danger)' }} />
            {lang === 'ta' ? 'கவனம் தேவையான நிலுவை கணக்குகள்' : 'Overdue Accounts Requiring Attention'}
          </h3>
          <span className="pill-meta pill-meta-warning">{report.overdue_accounts.length} {lang === 'ta' ? 'கணக்குகள்' : 'accounts'}</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Loan #</th>
                <th>{lang === 'ta' ? 'வாடிக்கையாளர்' : 'Borrower'}</th>
                <th>{lang === 'ta' ? 'தொலைபேசி' : 'Phone'}</th>
                <th>{lang === 'ta' ? 'நகரம்' : 'City'}</th>
                <th>{lang === 'ta' ? 'அடுத்த தவணை தேதி' : 'Next Due Date'}</th>
                <th className="num-right">{lang === 'ta' ? 'அசல்' : 'Principal Out.'}</th>
                <th className="num-right">{lang === 'ta' ? 'வட்டி' : 'Interest Out.'}</th>
              </tr>
            </thead>
            <tbody>
              {report.overdue_accounts.map((o) => (
                <tr key={o.loan_number}>
                  <td className="cell-strong">{o.loan_number}</td>
                  <td>
                    <div className="cell-strong">{o.full_name}</div>
                    {o.tamil_name && <div className="cell-sub tamil-text">{o.tamil_name}</div>}
                  </td>
                  <td className="tabular">{o.phone}</td>
                  <td>{o.city}</td>
                  <td className="tabular text-danger font-semibold">{String(o.next_due_date).slice(0, 10)}</td>
                  <td className="num-right tabular">{formatINR(o.principal_outstanding)}</td>
                  <td className="num-right tabular">{formatINR(o.interest_outstanding)}</td>
                </tr>
              ))}
              {report.overdue_accounts.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState icon={FileText} title={lang === 'ta' ? 'நிலுவை கணக்குகள் இல்லை!' : 'No overdue accounts!'} />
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
