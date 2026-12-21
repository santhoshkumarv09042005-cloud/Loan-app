import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Download, FileText, FileSpreadsheet, AlertTriangle, Inbox } from 'lucide-react';
import { apiFetch, getToken, getActiveManagedOrg } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { DonutChart, BarChart, EmptyState, Skeleton, SegmentedControl, Money, AnimatedMoney, AnimatedNumber, SortableHeader } from './ui';
import DirectionalPanel from '../motion/DirectionalPanel';
import useDirectionalTabs from '../hooks/useDirectionalTabs';
import useFlipList from '../motion/useFlipList';
import { nextSort, sortRows } from '../hooks/useSortableData';
import { generateReportPDF } from '../utils/pdfReport';

const STATUS_COLORS = {
  active: 'var(--success)',
  overdue: 'var(--danger)',
  closed: 'var(--text-muted)',
};
const MODE_COLORS = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--info)', 'var(--danger)'];
const TAB_ORDER = ['collections', 'overdue', 'portfolio'];
const EMPTY_ROWS = [];
const COLLECTION_SORT = {
  receipt_number: (r) => r.receipt_number,
  payment_date: (r) => String(r.payment_date || ''),
  loan_number: (r) => r.loan_number,
  customer_name: (r) => r.customer_name,
  payment_mode: (r) => r.payment_mode,
  status: (r) => r.status,
  agent_name: (r) => r.agent_name || '',
  amount: (r) => Number(r.amount || 0),
};
const OVERDUE_SORT = {
  loan_number: (r) => r.loan_number,
  customer_name: (r) => r.customer_name,
  phone: (r) => r.phone || '',
  agent_name: (r) => r.agent_name || '',
  days_past_due: (r) => Number(r.days_past_due || 0),
  overdue_amount: (r) => Number(r.overdue_amount || 0),
};

function downloadCsvWithBom(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsView({ lang, refreshKey }) {
  const { workspace, can } = useWorkspace();
  const t = translations[lang] || translations.en;
  const rt = t.reports;

  const [tab, setTab, tabDirection] = useDirectionalTabs('collections', TAB_ORDER);
  const [collectionSort, setCollectionSort] = useState({ key: null, dir: 'asc' });
  const [overdueSort, setOverdueSort] = useState({ key: null, dir: 'asc' });
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [agentId, setAgentId] = useState('');
  const [mode, setMode] = useState('all');

  const [agents, setAgents] = useState([]);
  const [collectionsData, setCollectionsData] = useState(null);
  const [overdueData, setOverdueData] = useState(null);
  const [portfolioData, setPortfolioData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    apiFetch('/users')
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.users || [];
        setAgents(list);
      })
      .catch(() => {
        // Optional agent filter list
      });
  }, []);

  const loadTab = useCallback(() => {
    setLoading(true);
    setError(null);
    if (tab === 'collections') {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from_date', fromDate);
      if (toDate) qs.set('to_date', toDate);
      if (agentId) qs.set('agent_id', agentId);
      if (mode && mode !== 'all') qs.set('mode', mode);
      apiFetch(`/reports/collections?${qs.toString()}`)
        .then(setCollectionsData)
        .catch((err) => setError(err.message || 'Failed to load collections report'))
        .finally(() => setLoading(false));
    } else if (tab === 'overdue') {
      const qs = new URLSearchParams();
      if (asOfDate) qs.set('as_of_date', asOfDate);
      if (agentId) qs.set('agent_id', agentId);
      apiFetch(`/reports/overdue?${qs.toString()}`)
        .then(setOverdueData)
        .catch((err) => setError(err.message || 'Failed to load overdue report'))
        .finally(() => setLoading(false));
    } else {
      apiFetch('/reports/portfolio')
        .then(setPortfolioData)
        .catch((err) => setError(err.message || 'Failed to load portfolio report'))
        .finally(() => setLoading(false));
    }
  }, [tab, fromDate, toDate, asOfDate, agentId, mode]);

  useEffect(() => {
    loadTab();
  }, [loadTab, refreshKey]);

  const canExport = can('reports', 'export');
  const orgName = workspace?.organization?.name || 'FinancePro';

  async function handleExportCsv() {
    setExporting(true);
    try {
      if (tab === 'collections' && collectionsData) {
        downloadCsvWithBom(
          'financepro-collections-report.csv',
          ['Receipt #', 'Date', 'Loan #', 'Borrower', 'Tamil Name', 'Mode', 'Status', 'Agent', 'Amount'],
          collectionsData.rows.map((r) => [
            r.receipt_number,
            String(r.payment_date).slice(0, 10),
            r.loan_number,
            r.customer_name,
            r.customer_tamil_name || '',
            r.payment_mode,
            r.status,
            r.agent_name || '',
            r.amount,
          ])
        );
      } else if (tab === 'overdue' && overdueData) {
        downloadCsvWithBom(
          'financepro-overdue-report.csv',
          ['Loan #', 'Borrower', 'Tamil Name', 'Phone', 'Agent', 'Overdue Installments', 'Earliest Due', 'DPD', 'Overdue Amount'],
          overdueData.rows.map((r) => [
            r.loan_number,
            r.customer_name,
            r.customer_tamil_name || '',
            r.phone,
            r.agent_name,
            r.overdue_installments,
            r.earliest_due_date || '',
            r.days_past_due,
            r.overdue_amount,
          ])
        );
      } else {
        const csv = await apiFetch('/reports/export-csv');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'financepro-loan-ledger.csv';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setError(err.message || 'PDF export failed');
    } finally {
      setExporting(false);
    }
  }

  async function handleExportXlsx() {
    setExporting(true);
    setError(null);
    try {
      const token = getToken();
      const managedOrg = getActiveManagedOrg();
      const headers = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(managedOrg?.id ? { 'X-Organization-Id': String(managedOrg.id) } : {}),
      };
      const res = await fetch('/api/reports/export-xlsx', { headers });
      if (!res.ok) {
        let msg = 'Failed to export Excel';
        try {
          const d = await res.json();
          if (d?.error) msg = d.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const cd = res.headers.get('content-disposition') || '';
      const match = /filename="([^"]+)"/.exec(cd);
      const filename = match?.[1] || `financepro-loan-ledger-${new Date().toISOString().slice(0, 10)}.xlsx`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Excel export failed');
    } finally {
      setExporting(false);
    }
  }

  async function handleExportPdf() {
    setExporting(true);
    try {
      if (tab === 'collections') {
        const qs = new URLSearchParams();
        if (fromDate) qs.set('from_date', fromDate);
        if (toDate) qs.set('to_date', toDate);
        if (agentId) qs.set('agent_id', agentId);
        if (mode && mode !== 'all') qs.set('mode', mode);
        const token = getToken();
        const managedOrg = getActiveManagedOrg();
        const headers = {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(managedOrg?.id ? { 'X-Organization-Id': String(managedOrg.id) } : {}),
        };
        const res = await fetch(`/api/reports/collections.pdf?${qs.toString()}`, { headers });
        if (!res.ok) {
          let msg = 'Failed to export Collections PDF';
          try {
            const d = await res.json();
            if (d?.error) msg = d.error;
          } catch {
            // ignore
          }
          throw new Error(msg);
        }
        const cd = res.headers.get('content-disposition') || '';
        const match = /filename="([^"]+)"/.exec(cd);
        const filename = match?.[1] || 'financepro-collections-report.pdf';
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      } else if (tab === 'overdue' && overdueData) {
        const s = overdueData.summary;
        await generateReportPDF({
          organizationName: orgName,
          reportTitle: 'Overdue Aging Report',
          dateRangeLabel: `As of ${overdueData.as_of_date}`,
          summaryItems: [
            { label: 'Overdue Loans', value: String(s.overdue_loans_count) },
            { label: 'Total Overdue', value: formatINR(s.total_overdue_amount) },
          ],
          columns: [
            { key: 'loan', label: 'Loan #', weight: 1.0 },
            { key: 'borrower', label: 'Borrower', weight: 1.4 },
            { key: 'phone', label: 'Phone', weight: 0.9 },
            { key: 'agent', label: 'Agent', weight: 1.0 },
            { key: 'dpd', label: 'DPD', weight: 0.5, align: 'right' },
            { key: 'amount', label: 'Overdue', weight: 0.9, align: 'right' },
          ],
          rows: overdueData.rows.map((r) => ({
            loan: r.loan_number,
            borrower: r.customer_name,
            phone: r.phone,
            agent: r.agent_name,
            dpd: `${r.days_past_due}d`,
            amount: formatINR(r.overdue_amount),
          })),
          filename: 'financepro-overdue-report.pdf',
        });
      } else if (tab === 'portfolio' && portfolioData) {
        const s = portfolioData.summary || {};
        await generateReportPDF({
          organizationName: orgName,
          reportTitle: 'Portfolio Summary Report',
          dateRangeLabel: `As of ${new Date().toISOString().slice(0, 10)}`,
          summaryItems: [
            { label: 'Total Disbursed', value: formatINR(s.total_disbursed) },
            { label: 'Total Collected', value: formatINR(s.total_collected) },
            { label: 'Out. Principal', value: formatINR(s.total_outstanding_principal) },
            { label: 'Efficiency', value: `${s.collection_efficiency_pct || 0}%` },
          ],
          columns: [
            { key: 'status', label: 'Loan Status', weight: 1.2 },
            { key: 'count', label: 'Loans', weight: 0.7, align: 'right' },
            { key: 'pOut', label: 'Principal Out.', weight: 1.1, align: 'right' },
            { key: 'iOut', label: 'Interest Out.', weight: 1.1, align: 'right' },
          ],
          rows: (portfolioData.by_status || []).map((st) => ({
            status: st.status,
            count: st.count,
            pOut: formatINR(st.principal_outstanding),
            iOut: formatINR(st.interest_outstanding),
          })),
          filename: 'financepro-portfolio-report.pdf',
        });
      }
    } catch (err) {
      setError(err.message || 'PDF export failed');
    } finally {
      setExporting(false);
    }
  }

  async function handleExportXlsx() {
    setExporting(true);
    setError(null);
    try {
      const token = getToken();
      const managedOrg = getActiveManagedOrg();
      const headers = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(managedOrg?.id ? { 'X-Organization-Id': String(managedOrg.id) } : {}),
      };
      const res = await fetch('/api/reports/export-xlsx', { headers });
      if (!res.ok) {
        let msg = 'Failed to export Excel';
        try {
          const d = await res.json();
          if (d?.error) msg = d.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const cd = res.headers.get('content-disposition') || '';
      const match = /filename="([^"]+)"/.exec(cd);
      const filename = match?.[1] || `financepro-loan-ledger-${new Date().toISOString().slice(0, 10)}.xlsx`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Excel export failed');
    } finally {
      setExporting(false);
    }
  }

  const collectionRows = collectionsData?.rows || EMPTY_ROWS;
  const overdueRows = overdueData?.rows || EMPTY_ROWS;
  const sortedCollections = useMemo(
    () => sortRows(collectionRows, collectionSort, COLLECTION_SORT),
    [collectionRows, collectionSort]
  );
  const sortedOverdue = useMemo(
    () => sortRows(overdueRows, overdueSort, OVERDUE_SORT),
    [overdueRows, overdueSort]
  );
  const colFlip = useFlipList(sortedCollections, (r) => r.id);
  const overdueFlip = useFlipList(sortedOverdue, (r) => r.loan_id);

  function changeCollectionSort(column) {
    colFlip.capture();
    setCollectionSort((prev) => nextSort(prev, column, column === 'amount' || column === 'payment_date' ? 'desc' : 'asc'));
  }
  function changeOverdueSort(column) {
    overdueFlip.capture();
    setOverdueSort((prev) => nextSort(prev, column, column === 'overdue_amount' || column === 'days_past_due' ? 'desc' : 'asc'));
  }

  const tabOptions = [
    { value: 'collections', label: rt.collectionsTab },
    { value: 'overdue', label: rt.overdueTab },
    { value: 'portfolio', label: rt.portfolioTab },
  ];

  return (
    <div className="grid-12">
      {/* Tabs & Export Actions */}
      <div className="col-12 card">
        <div className="row row-gap-2 row-wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <SegmentedControl options={tabOptions} value={tab} onChange={setTab} />
          {canExport && (
            <div className="row row-gap-2 row-wrap">
              <button type="button" className="btn btn-primary" onClick={handleExportXlsx} disabled={exporting || loading}>
                <FileSpreadsheet size={16} />
                {rt.exportXlsx}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleExportPdf} disabled={exporting || loading}>
                <FileText size={16} />
                {rt.exportPdf}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleExportCsv} disabled={exporting || loading}>
                <Download size={16} />
                {rt.exportCsv}
              </button>
            </div>
          )}
        </div>

        {/* Filters */}
        {tab !== 'portfolio' && (
          <div className="row row-gap-2 row-wrap" style={{ marginTop: 14 }}>
            {tab === 'collections' && (
              <>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="rep-from">{t.cashbook.fromDate}</label>
                  <input id="rep-from" type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="rep-to">{t.cashbook.toDate}</label>
                  <input id="rep-to" type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="rep-mode">{t.payments.modeLabel}</label>
                  <select id="rep-mode" className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
                    <option value="all">{rt.allModes}</option>
                    <option value="cash">{rt.cashMode}</option>
                    <option value="upi">{rt.upiMode}</option>
                    <option value="bank">{rt.bankMode}</option>
                  </select>
                </div>
              </>
            )}
            {tab === 'overdue' && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="rep-asof">{rt.asOfDate}</label>
                <input id="rep-asof" type="date" className="input" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} />
              </div>
            )}
            {agents.length > 0 && (
              <div className="form-group" style={{ marginBottom: 0, minWidth: 170 }}>
                <label className="form-label" htmlFor="rep-agent">{t.cashbook.agent}</label>
                <select id="rep-agent" className="select" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                  <option value="">{t.cashbook.allAgents}</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="col-12 card">
          <div className="alert alert-danger"><AlertTriangle size={18} />{error}</div>
        </div>
      )}

      {loading ? (
        <div className="col-12 card"><Skeleton height={220} /></div>
      ) : (
        <DirectionalPanel
          panelKey={tab}
          direction={tabDirection}
          className="col-12 grid-12"
          innerClassName="col-12 grid-12"
        >
          {tab === 'collections' && collectionsData ? (
        <>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.totalCollected}</span>
            <AnimatedMoney amount={collectionsData.summary.total_collected} tone="received" decimals className="stat-tile-value" />
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.cashMode}</span>
            <AnimatedMoney amount={collectionsData.by_mode.cash} tone="received" decimals className="stat-tile-value" />
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.upiMode}</span>
            <AnimatedMoney amount={collectionsData.by_mode.upi} tone="received" decimals className="stat-tile-value" />
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.totalReversed}</span>
            <AnimatedMoney amount={collectionsData.summary.total_reversed} tone="muted" decimals className="stat-tile-value" />
          </div>

          <div className="col-12 card card-flush">
            <div className="table-wrap desktop-only">
              <table className="table">
                <thead>
                  <tr>
                    <SortableHeader label="Receipt #" column="receipt_number" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label={t.payments.dateCol} column="payment_date" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label="Loan #" column="loan_number" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label={t.payments.borrowerCol} column="customer_name" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label={t.payments.modeLabel} column="payment_mode" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label={t.payments.statusCol} column="status" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label={t.cashbook.agent} column="agent_name" sort={collectionSort} onSort={changeCollectionSort} />
                    <SortableHeader label={t.payments.totalPaidCol} column="amount" sort={collectionSort} onSort={changeCollectionSort} alignRight />
                  </tr>
                </thead>
                <tbody>
                  {sortedCollections.length === 0 ? (
                    <tr><td colSpan={8}><EmptyState icon={Inbox} title={t.payments.noPayments} /></td></tr>
                  ) : (
                    sortedCollections.map((r) => (
                      <tr key={r.id} ref={(node) => colFlip.register(r.id, node)} className="flip-row">
                        <td className="cell-strong">{r.receipt_number}</td>
                        <td className="tabular">{String(r.payment_date).slice(0, 10)}</td>
                        <td>{r.loan_number}</td>
                        <td>
                          <div className="cell-strong">{r.customer_name}</div>
                          {r.customer_tamil_name && <div className="cell-sub tamil-text">{r.customer_tamil_name}</div>}
                        </td>
                        <td><span className="badge badge-soft">{r.payment_mode}</span></td>
                        <td>
                          <span className={`badge ${r.status === 'reversed' ? 'badge-closed' : 'badge-paid'}`}>
                            {t.status[r.status] || r.status}
                          </span>
                        </td>
                        <td>{r.agent_name || '—'}</td>
                        <td className="num-right cell-strong">
                          <Money amount={r.amount} tone={r.status === 'reversed' ? 'muted' : 'received'} decimals />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mobile-only" style={{ padding: 12 }}>
              {sortedCollections.map((r) => (
                <div key={r.id} className="audit-mobile-card" style={{ marginBottom: 10 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="cell-strong">{r.receipt_number}</span>
                    <Money amount={r.amount} tone={r.status === 'reversed' ? 'muted' : 'received'} decimals className="cell-strong" />
                  </div>
                  <div className="cell-sub">{r.customer_name} • {r.payment_mode} • {String(r.payment_date).slice(0, 10)}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : tab === 'overdue' && overdueData ? (
        <>
          <div className="col-6 stat-tile">
            <span className="stat-tile-label">{rt.overdueLoans}</span>
            <AnimatedNumber className="stat-tile-value" value={overdueData.summary.overdue_loans_count} format={(v) => Math.round(v).toLocaleString('en-IN')} />
          </div>
          <div className="col-6 stat-tile">
            <span className="stat-tile-label">{rt.totalOverdue}</span>
            <AnimatedMoney amount={overdueData.summary.total_overdue_amount} tone="overdue" decimals className="stat-tile-value" />
          </div>

          <div className="col-12 card card-flush">
            <div className="table-wrap desktop-only">
              <table className="table">
                <thead>
                  <tr>
                    <SortableHeader label="Loan #" column="loan_number" sort={overdueSort} onSort={changeOverdueSort} />
                    <SortableHeader label={t.payments.borrowerCol} column="customer_name" sort={overdueSort} onSort={changeOverdueSort} />
                    <SortableHeader label="Phone" column="phone" sort={overdueSort} onSort={changeOverdueSort} />
                    <SortableHeader label={t.cashbook.agent} column="agent_name" sort={overdueSort} onSort={changeOverdueSort} />
                    <SortableHeader label={rt.dpd} column="days_past_due" sort={overdueSort} onSort={changeOverdueSort} alignRight />
                    <SortableHeader label={rt.totalOverdue} column="overdue_amount" sort={overdueSort} onSort={changeOverdueSort} alignRight />
                  </tr>
                </thead>
                <tbody>
                  {sortedOverdue.length === 0 ? (
                    <tr><td colSpan={6}><EmptyState icon={Inbox} title="No overdue accounts" /></td></tr>
                  ) : (
                    sortedOverdue.map((r) => (
                      <tr key={r.loan_id} ref={(node) => overdueFlip.register(r.loan_id, node)} className="flip-row">
                        <td className="cell-strong">{r.loan_number}</td>
                        <td>
                          <div className="cell-strong">{r.customer_name}</div>
                          {r.customer_tamil_name && <div className="cell-sub tamil-text">{r.customer_tamil_name}</div>}
                        </td>
                        <td className="tabular">{r.phone}</td>
                        <td>{r.agent_name}</td>
                        <td className="num-right tabular"><span className="badge badge-overdue">{r.days_past_due} {rt.days}</span></td>
                        <td className="num-right cell-strong">
                          <Money amount={r.overdue_amount} tone="overdue" decimals />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mobile-only" style={{ padding: 12 }}>
              {sortedOverdue.map((r) => (
                <div key={r.loan_id} className="audit-mobile-card" style={{ marginBottom: 10 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="cell-strong">{r.loan_number}</span>
                    <span className="badge badge-overdue">{r.days_past_due} {rt.days}</span>
                  </div>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="cell-sub">{r.customer_name} • {r.phone}</span>
                    <Money amount={r.overdue_amount} tone="overdue" decimals className="cell-strong" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : portfolioData ? (
        <>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.activeLoans} / {rt.closedLoans}</span>
            <span className="stat-tile-value tabular">
              {portfolioData.summary?.active_loans_count ?? 0} / {portfolioData.summary?.closed_loans_count ?? 0}
            </span>
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.totalDisbursed}</span>
            <AnimatedMoney amount={portfolioData.summary?.total_disbursed ?? 0} tone="outstanding" className="stat-tile-value" />
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.totalCollected}</span>
            <AnimatedMoney amount={portfolioData.summary?.total_collected ?? 0} tone="received" className="stat-tile-value" />
          </div>
          <div className="col-3 stat-tile">
            <span className="stat-tile-label">{rt.collectionEfficiency}</span>
            <span className="stat-tile-value tabular">{portfolioData.summary?.collection_efficiency_pct ?? 0}%</span>
          </div>

          <div className="col-4 stat-tile">
            <span className="stat-tile-label">{rt.outstandingPrincipal}</span>
            <AnimatedMoney amount={portfolioData.summary?.total_outstanding_principal ?? 0} tone="outstanding" decimals className="stat-tile-value" />
          </div>
          <div className="col-4 stat-tile">
            <span className="stat-tile-label">{rt.outstandingInterest}</span>
            <AnimatedMoney amount={portfolioData.summary?.total_outstanding_interest ?? 0} tone="outstanding" decimals className="stat-tile-value" />
          </div>
          <div className="col-4 stat-tile">
            <span className="stat-tile-label">{rt.outstandingPenalty}</span>
            <AnimatedMoney
              amount={portfolioData.summary?.total_outstanding_penalty ?? 0}
              tone={(portfolioData.summary?.total_outstanding_penalty ?? 0) > 0 ? 'overdue' : 'muted'}
              decimals
              className="stat-tile-value"
            />
          </div>

          <div className="col-6 card">
            <div className="card-header">
              <div className="card-title">{lang === 'ta' ? 'நிலை வாரியான கடன் பிரிவு' : 'Portfolio by Status'}</div>
            </div>
            <DonutChart
              segments={portfolioData.by_status.map((s) => ({
                label: t.status[s.status] || s.status,
                value: s.count,
                color: STATUS_COLORS[s.status] || 'var(--text-muted)',
              }))}
              centerValue={portfolioData.by_status.reduce((s, r) => s + r.count, 0)}
              centerLabel={lang === 'ta' ? 'கடன்கள்' : 'Loans'}
            />
          </div>

          <div className="col-6 card">
            <div className="card-header">
              <div className="card-title">{lang === 'ta' ? 'வசூல் முறை வாரியாக' : 'Collections by Mode'}</div>
            </div>
            <BarChart
              items={portfolioData.by_payment_mode.map((m, i) => ({
                label: m.payment_mode,
                value: m.total_amount,
                color: MODE_COLORS[i % MODE_COLORS.length],
              }))}
              formatValue={formatINR}
            />
          </div>
        </>
      ) : null}
        </DirectionalPanel>
      )}
    </div>
  );
}
