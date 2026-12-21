import React, { useMemo, useState, useEffect } from 'react';
import {
  IndianRupee,
  AlertTriangle,
  CheckCircle2,
  CalendarClock,
  MessageSquare,
  ArrowUpRight,
  TrendingUp,
  Activity,
  UserPlus,
  ClipboardCheck,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { formatINR, translations } from '../i18n/translations';
import { useWorkspace } from '../context/WorkspaceContext';
import { INR, Money, AnimatedINR, AnimatedMoney, Skeleton, EmptyState, LineChart, DonutChart, Sparkline } from './ui';
import ReorderList from '../motion/ReorderList';

export default function DashboardView({
  data,
  lang,
  onOpenQuickReminder,
  onNavigate,
  onOpenRecordPayment,
  onOpenCreateLoan,
  onOpenAddCustomer,
}) {
  const { can, user, organization, approvalLimit } = useWorkspace();
  const t = translations[lang];
  const roleSlug = user?.role || '';
  const isAgent = roleSlug === 'collection_agent';
  const isOfficer = roleSlug === 'loan_officer';
  const isManager = roleSlug === 'branch_manager';
  const isAuditor = roleSlug === 'auditor';

  const [roleLoans, setRoleLoans] = useState([]);
  const [pendingKycCustomers, setPendingKycCustomers] = useState([]);
  const [routeOrder, setRouteOrder] = useState([]);
  const routeStorageKey = isAgent && user?.id && organization?.id
    ? `financepro:route-order:${organization.id}:${user.id}`
    : '';

  useEffect(() => {
    const source = (data?.upcoming_dues || []).slice(0, 8);
    if (!routeStorageKey) {
      setRouteOrder([]);
      return;
    }
    let saved = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(routeStorageKey) || '[]');
      if (Array.isArray(parsed)) saved = parsed.map(String);
    } catch {
      saved = [];
    }
    const currentIds = new Set(source.map((d) => String(d.id)));
    const kept = saved.filter((id, index) => currentIds.has(id) && saved.indexOf(id) === index);
    const missing = source.map((d) => String(d.id)).filter((id) => !kept.includes(id));
    setRouteOrder([...kept, ...missing]);
  }, [data, routeStorageKey]);

  useEffect(() => {
    if (!isOfficer && !isManager) return;
    apiFetch('/loans')
      .then((rows) => setRoleLoans(Array.isArray(rows) ? rows : []))
      .catch(() => {});
    if (isOfficer) {
      apiFetch('/customers')
        .then((rows) =>
          setPendingKycCustomers(
            (Array.isArray(rows) ? rows : []).filter((c) => (c.kyc_status || 'pending') === 'pending')
          )
        )
        .catch(() => {});
    }
  }, [isOfficer, isManager]);

  const pendingApplications = useMemo(
    () =>
      roleLoans.filter((l) =>
        ['enquiry', 'application', 'document_collection', 'verification', 'review'].includes(
          l.pipeline_stage || l.status
        )
      ),
    [roleLoans]
  );

  const greetingText = useMemo(() => {
    const hour = new Date().getHours();
    const displayName =
      user?.name || user?.role || organization?.name || (lang === 'ta' ? 'பயனர்' : 'User');
    if (hour >= 5 && hour < 12) {
      return lang === 'ta' ? `காலை வணக்கம், ${displayName}` : `Good morning, ${displayName}`;
    }
    if (hour >= 12 && hour < 17) {
      return lang === 'ta' ? `மதிய வணக்கம், ${displayName}` : `Good afternoon, ${displayName}`;
    }
    return lang === 'ta' ? `மாலை வணக்கம், ${displayName}` : `Good evening, ${displayName}`;
  }, [lang, user, organization]);

  // Portfolio trend (synthesized from recent payments to keep logic-free & no mock schema changes)
  const collectionTrend = useMemo(() => {
    if (!data?.recent_payments) return [0];
    const pts = data.recent_payments
      .slice(0, 7)
      .map((p) => Number(p.amount || 0))
      .reverse();
    return pts.length ? pts : [0];
  }, [data]);

  if (!data) {
    return (
      <div className="grid-12">
        <div className="col-12 page-header">
          <div className="stack stack-gap-2">
            <Skeleton width={220} height={26} />
            <Skeleton width={360} height={14} />
          </div>
          <Skeleton width={150} height={36} radius={8} />
        </div>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="col-3 card kpi-card" style={{ height: 150 }}>
            <Skeleton width="55%" height={12} />
            <Skeleton width="75%" height={28} />
            <Skeleton width="65%" height={12} />
          </div>
        ))}
        <div className="col-8 card" style={{ height: 300 }}>
          <Skeleton width="100%" height="100%" radius={10} />
        </div>
        <div className="col-4 card" style={{ height: 300 }}>
          <Skeleton width="100%" height="100%" radius={10} />
        </div>
      </div>
    );
  }

  const { kpis, upcoming_dues, recent_payments, pending_promises } = data;
  const duesById = new Map(upcoming_dues.slice(0, 8).map((d) => [String(d.id), d]));
  const orderedRouteIds = Array.from(
    new Set([
      ...routeOrder.filter((id) => duesById.has(id)),
      ...Array.from(duesById.keys()),
    ])
  );

  const collectedPct = kpis.total_disbursed
    ? Math.round((kpis.total_collected / kpis.total_disbursed) * 100)
    : 0;
  const overduePct = kpis.total_outstanding
    ? Math.round((kpis.overdue_amount / kpis.total_outstanding) * 100)
    : 0;
  const expectedCollections = upcoming_dues.reduce((acc, d) => acc + Number(d.total_due || 0), 0);

  // Donut: loan status mix
  const statusDonut = [
    { label: t.status.active, value: kpis.active_loans, color: 'var(--success)' },
    { label: t.status.overdue, value: kpis.overdue_loans, color: 'var(--danger)' },
    { label: t.status.closed, value: kpis.closed_loans, color: 'var(--text-muted)' },
  ].filter((d) => d.value > 0);

  return (
    <div className="grid-12">
      <div className="col-12 page-header">
        <div style={{ minWidth: 0 }}>
          <h2
            className="tamil-text"
            style={{
              margin: 0,
              fontSize: 20,
              fontWeight: 600,
              lineHeight: 1.3,
              letterSpacing: '-0.015em',
              color: 'var(--text-primary)',
            }}
          >
            {greetingText}
          </h2>
          <p
            className="tamil-text"
            style={{
              margin: '2px 0 0',
              fontSize: 13,
              color: 'var(--text-secondary)',
            }}
          >
            {lang === 'ta'
              ? 'இன்றைய கடன் மற்றும் வசூல் நிலவரம்'
              : 'Here’s today’s lending & collection overview'}
          </p>
        </div>
        {!isAuditor && (can('customers', 'create') || can('payments', 'create') || (can('loans', 'create') && !isAgent)) && (
          <div className="page-actions">
            {can('customers', 'create') && !isAgent && (
              <button className="btn btn-secondary" onClick={onOpenAddCustomer}>
                <UserPlus size={15} strokeWidth={1.7} />
                {t.actions.addCustomer}
              </button>
            )}
            {can('payments', 'create') && (
              <button className={isAgent ? 'btn btn-primary' : 'btn btn-secondary'} onClick={() => onOpenRecordPayment(null)}>
                <IndianRupee size={15} strokeWidth={1.7} />
                {t.actions.recordPayment}
              </button>
            )}
            {can('loans', 'create') && !isAgent && (
              <button className="btn btn-primary" onClick={onOpenCreateLoan} data-magnetic>
                <span style={{ fontSize: 16, lineHeight: 0 }}>+</span>{' '}
                {isOfficer ? (lang === 'ta' ? 'புதிய விண்ணப்பம்' : 'New Application') : t.actions.createLoan}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Role-Specific Priority Section: Collection Agent Route */}
      {isAgent && (
        <div className="col-12 card">
          <div className="card-header">
            <div>
              <h3 className="card-title tamil-text">
                <CalendarClock size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'இன்றைய வசூல் வழித்தடம்' : "Today's Collection Route"}
              </h3>
              <div className="card-subtitle tamil-text">
                {lang === 'ta'
                  ? 'ஒதுக்கப்பட்ட நிலுவை மற்றும் இன்றைய தவணை கணக்குகள்.'
                  : 'Assigned overdue & upcoming accounts ready for 1-tap collection.'}
              </div>
            </div>
            <span className="pill-meta pill-meta-warning">{upcoming_dues.length} {lang === 'ta' ? 'கணக்குகள்' : 'accounts'}</span>
          </div>
          {upcoming_dues.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title={lang === 'ta' ? 'இன்று நிலுவைகள் இல்லை' : 'All assigned collections are up to date'}
            />
          ) : (
            <ReorderList
              ids={orderedRouteIds}
              itemsById={duesById}
              label={lang === 'ta' ? 'வசூல் வரிசை உருப்படி' : 'Collection route item'}
              onReorder={(next) => {
                const valid = next.filter((id) => duesById.has(id));
                setRouteOrder(valid);
                if (routeStorageKey) {
                  try { localStorage.setItem(routeStorageKey, JSON.stringify(valid)); } catch { /* storage unavailable */ }
                }
              }}
              renderItem={(due) => (
                <div className="list-item row row-between row-wrap row-gap-3" style={{ flex: 1 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="cell-strong tamil-text">{due.customer_name}</div>
                    <div className="cell-sub">
                      {due.loan_number} • {due.customer_phone} • {String(due.due_date).slice(0, 10)}
                    </div>
                  </div>
                  <div className="row row-gap-2 row-wrap">
                    <Money amount={due.total_due} status={due.status} className="font-bold text-md" />
                    {can('payments', 'create') && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onOpenRecordPayment(due.loan_id)}
                      >
                        <IndianRupee size={14} />
                        {lang === 'ta' ? 'வசூல் பதிவு' : 'Record Payment'}
                      </button>
                    )}
                    {can('communications', 'create') && (
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => onOpenQuickReminder(due.loan_id)}
                      >
                        <MessageSquare size={14} />
                        {lang === 'ta' ? 'நினைவூட்டல்' : 'Remind'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            />
          )}
        </div>
      )}

      {/* Role-Specific Priority Section: Loan Officer Originations & Pending KYC */}
      {isOfficer && (
        <>
          <div className="col-6 card">
            <div className="card-header">
              <h3 className="card-title tamil-text">
                <ClipboardCheck size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'நிலுவை விண்ணப்பங்கள்' : 'Pending Applications'} ({pendingApplications.length})
              </h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('loans')}>
                {lang === 'ta' ? 'கடன்கள்' : 'Open Loans'} <ArrowUpRight size={14} />
              </button>
            </div>
            {pendingApplications.length === 0 ? (
              <EmptyState icon={CheckCircle2} title={lang === 'ta' ? 'நிலுவை விண்ணப்பங்கள் இல்லை' : 'No pending applications'} />
            ) : (
              <div className="stack stack-gap-2">
                {pendingApplications.slice(0, 5).map((l) => (
                  <div key={l.id} className="list-item row row-between row-gap-2">
                    <div>
                      <div className="cell-strong">{l.customer_name}</div>
                      <div className="cell-sub">{l.loan_number} • {l.pipeline_stage || l.status}</div>
                    </div>
                    <Money amount={l.principal_amount} tone="outstanding" className="font-semibold" />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="col-6 card">
            <div className="card-header">
              <h3 className="card-title tamil-text">
                <ShieldAlert size={18} style={{ color: 'var(--warning)' }} />
                {lang === 'ta' ? 'KYC நிலுவை வாடிக்கையாளர்கள்' : 'Pending KYC Queue'} ({pendingKycCustomers.length})
              </h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('customers')}>
                {lang === 'ta' ? 'வாடிக்கையாளர்கள்' : 'Open Customers'} <ArrowUpRight size={14} />
              </button>
            </div>
            {pendingKycCustomers.length === 0 ? (
              <EmptyState icon={CheckCircle2} title={lang === 'ta' ? 'அனைத்து KYC சரிபார்க்கப்பட்டது' : 'All KYC checks completed'} />
            ) : (
              <div className="stack stack-gap-2">
                {pendingKycCustomers.slice(0, 5).map((c) => (
                  <div key={c.id} className="list-item row row-between row-gap-2">
                    <div>
                      <div className="cell-strong">{c.full_name}</div>
                      <div className="cell-sub">{c.customer_code} • {c.phone}</div>
                    </div>
                    <span className="badge badge-dot badge-pending">{lang === 'ta' ? 'KYC நிலுவை' : 'Pending KYC'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Role-Specific Priority Section: Branch Manager Pending Approvals */}
      {isManager && (
        <div className="col-12 card">
          <div className="card-header">
            <div>
              <h3 className="card-title tamil-text">
                <ClipboardCheck size={18} style={{ color: 'var(--primary)' }} />
                {lang === 'ta' ? 'கிளை ஒப்புதல் நிலுவைகள்' : 'Pending Branch Approvals'} ({pendingApplications.length})
              </h3>
              <div className="card-subtitle tabular">
                {lang === 'ta' ? 'உங்கள் ஒப்புதல் வரம்பு:' : 'Your approval limit:'} {formatINR(approvalLimit)}
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('loans')}>
              {lang === 'ta' ? 'கடன்கள்' : 'Review Queue'} <ArrowUpRight size={14} />
            </button>
          </div>
          {pendingApplications.length === 0 ? (
            <EmptyState icon={CheckCircle2} title={lang === 'ta' ? 'ஒப்புதல் நிலுவைகள் இல்லை' : 'No pending loan approvals'} />
          ) : (
            <div className="stack stack-gap-2">
              {pendingApplications.slice(0, 5).map((l) => {
                const exceedsLimit = Number(l.principal_amount || 0) > Number(approvalLimit || 0);
                return (
                  <div key={l.id} className="list-item row row-between row-wrap row-gap-2">
                    <div>
                      <div className="cell-strong">{l.customer_name}</div>
                      <div className="cell-sub">{l.loan_number} • {l.pipeline_stage || l.status}</div>
                    </div>
                    <div className="row row-gap-2">
                      {exceedsLimit && (
                        <span className="badge badge-pending">
                          {lang === 'ta' ? 'வரம்புக்கு மேல் — உரிமையாளருக்கு அனுப்புக' : 'Exceeds Limit — Escalate to Owner'}
                        </span>
                      )}
                      <Money amount={l.principal_amount} tone="outstanding" className="font-semibold" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* KPI row */}
      <div className="col-3 card kpi-card" data-spotlight>
        <div className="kpi-head">
          <div>
            <div className="kpi-label">{lang === 'ta' ? 'வழங்கப்பட்ட அசல்' : 'Principal Disbursed'}</div>
            <div className="kpi-value"><AnimatedINR amount={kpis.total_disbursed} animateOnMount /></div>
          </div>
          <div className="kpi-icon"><IndianRupee size={17} strokeWidth={1.8} /></div>
        </div>
        <div className="split-row">
          <div className="split-item">
            <span className="split-label">{lang === 'ta' ? 'அசல் நிலுவை' : 'Principal Out'}</span>
            <Money amount={kpis.principal_outstanding} tone="outstanding" className="split-value" />
          </div>
          <div className="split-item">
            <span className="split-label">{lang === 'ta' ? 'வட்டி நிலுவை' : 'Interest Out'}</span>
            <Money amount={kpis.interest_outstanding} tone="outstanding" className="split-value" />
          </div>
        </div>
      </div>

      <div className="col-3 card kpi-card" data-spotlight>
        <div className="kpi-head">
          <div>
            <div className="kpi-label">{t.kpis.totalCollected}</div>
            <div className="kpi-value">
              <AnimatedMoney amount={kpis.total_collected} tone="received" decimals animateOnMount />
            </div>
          </div>
          <div className="kpi-icon success"><CheckCircle2 size={17} strokeWidth={1.8} /></div>
        </div>
        <div className="kpi-bar-track">
          <div className="kpi-bar-fill" style={{ width: `${Math.min(100, collectedPct)}%`, background: 'var(--text-muted)' }} />
        </div>
        <div className="kpi-foot">
          <span className="delta delta-up"><TrendingUp size={11} /> {collectedPct}%</span>
          <span>{kpis.closed_loans} {lang === 'ta' ? 'முடிந்தன' : 'closed'} • {kpis.active_loans} {lang === 'ta' ? 'செயலில்' : 'active'}</span>
        </div>
      </div>

      <div className="col-3 card kpi-card" data-spotlight>
        <div className="kpi-head">
          <div>
            <div className="kpi-label">{t.kpis.overdueAmount}</div>
            <div className="kpi-value">
              <AnimatedMoney amount={kpis.overdue_amount} tone="overdue" decimals animateOnMount />
            </div>
          </div>
          <div className={`kpi-icon ${kpis.overdue_amount > 0 ? 'danger' : 'neutral'}`}>
            <AlertTriangle size={17} strokeWidth={1.8} />
          </div>
        </div>
        <div className="kpi-bar-track">
          <div className="kpi-bar-fill" style={{ width: `${Math.min(100, overduePct)}%`, background: 'var(--text-muted)' }} />
        </div>
        <div className="kpi-foot">
          {kpis.overdue_loans} {lang === 'ta' ? 'கணக்குகள்' : 'accounts'} • {kpis.overdue_installments} EMIs
        </div>
      </div>

      <div className="col-3 card kpi-card" data-spotlight>
        <div className="kpi-head">
          <div>
            <div className="kpi-label">{lang === 'ta' ? 'எதிர்பார்க்கப்படும் வசூல்' : 'Expected Collections'}</div>
            <div className="kpi-value"><AnimatedMoney amount={expectedCollections} tone="outstanding" decimals animateOnMount /></div>
          </div>
          <div className="kpi-icon"><CalendarClock size={17} strokeWidth={1.8} /></div>
        </div>
        <Sparkline data={collectionTrend} width={220} height={36} color="var(--primary)" />
        <div className="kpi-foot">
          {upcoming_dues.length} {lang === 'ta' ? 'தவணைகள்' : 'dues'} • {kpis.total_customers} {t.kpis.customers}
        </div>
      </div>

      {/* Collection trend chart */}
      <div className="col-8 card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <Activity size={18} style={{ color: 'var(--primary)' }} />
              {lang === 'ta' ? 'சமீபத்திய வசூல் போக்கு' : 'Recent Collection Trend'}
            </h3>
            <div className="card-subtitle">
              {lang === 'ta' ? 'கடைசி வசூல்களின் தொகை' : 'Latest recorded repayments'}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('payments')}>
            {lang === 'ta' ? 'அனைத்தும்' : 'View All'} <ArrowUpRight size={14} />
          </button>
        </div>
        <LineChart
          labels={recent_payments.slice(0, 7).reverse().map((p) => String(p.payment_date || '').slice(5, 10))}
          series={[{ name: lang === 'ta' ? 'வசூல்' : 'Collected', color: 'var(--primary)', data: collectionTrend }]}
          height={220}
          formatValue={(v) => '₹' + (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
        />
      </div>

      {/* Loan status donut */}
      <div className="col-4 card">
        <div className="card-header">
          <h3 className="card-title">
            <TrendingUp size={18} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'கடன் நிலை பகிர்வு' : 'Loan Status Mix'}
          </h3>
        </div>
        <div style={{ padding: '8px 0' }}>
          <DonutChart
            data={statusDonut}
            centerValue={String(kpis.total_loans || 0)}
            centerLabel={lang === 'ta' ? 'மொத்த கடன்கள்' : 'Total Loans'}
          />
        </div>
      </div>

      {/* Actionable dues queue */}
      <div className="col-8 card card-flush">
        <div className="card-header" style={{ margin: 0, padding: 'var(--space-5) var(--space-5) var(--space-3)' }}>
          <div>
            <h3 className="card-title">
              {lang === 'ta' ? 'நிலுவை & வரவிருக்கும் தவணைகள்' : 'Actionable Dues & Overdue Queue'}
            </h3>
            <div className="card-subtitle">
              {lang === 'ta'
                ? 'வாடிக்கையாளருக்கு உடனடி தமிழ்/ஆங்கில நினைவூட்டல் அனுப்பவும்'
                : 'Send instant English/Tamil reminders directly from the queue'}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('loans')}>
            {lang === 'ta' ? 'அனைத்து கடன்கள்' : 'View All Loans'} <ArrowUpRight size={14} />
          </button>
        </div>
        <div className="table-wrap desktop-table-only">
          <table className="table">
            <thead>
              <tr>
                <th>{lang === 'ta' ? 'கடன் / வாடிக்கையாளர்' : 'Loan / Borrower'}</th>
                <th>{lang === 'ta' ? 'தேதி' : 'Due Date'}</th>
                <th className="num-right">{lang === 'ta' ? 'அசல் + வட்டி' : 'Principal + Interest'}</th>
                <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                <th>{lang === 'ta' ? 'தொடர்பு' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              {upcoming_dues.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div className="cell-strong">{d.loan_number}</div>
                    <div className="cell-sub tamil-text">
                      {lang === 'ta' && d.tamil_name ? d.tamil_name : d.full_name}
                    </div>
                  </td>
                  <td className="tabular">{String(d.due_date).slice(0, 10)}</td>
                  <td className="num-right">
                    <Money amount={d.total_due} status={d.status} className="cell-strong" />
                    <div className="cell-sub tabular">
                      P: {formatINR(d.principal_due)} | I: {formatINR(d.interest_due)}
                    </div>
                  </td>
                  <td>
                    <span className={`badge badge-dot badge-${d.status}`}>
                      {t.status[d.status] || d.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary btn-sm nowrap"
                      title={t.actions.sendReminder}
                      onClick={() => onOpenQuickReminder(d.loan_id, d.status === 'overdue' ? 'firm' : 'polite')}
                    >
                      <MessageSquare size={14} strokeWidth={1.7} />
                      <span>{lang === 'ta' ? 'நினைவூட்டு' : 'Remind'}</span>
                    </button>
                  </td>
                </tr>
              ))}
              {upcoming_dues.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState title={lang === 'ta' ? 'அனைத்து தவணைகளும் சரியாக உள்ளன!' : 'All installments are up to date!'} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-card-list" style={{ padding: '0 var(--space-4) var(--space-4)' }}>
          {upcoming_dues.length === 0 ? (
            <EmptyState title={lang === 'ta' ? 'அனைத்து தவணைகளும் சரியாக உள்ளன!' : 'All installments are up to date!'} />
          ) : (
            upcoming_dues.map((d) => (
              <div key={`m-due-${d.id}`} className="list-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 6 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="cell-strong">{d.loan_number}</div>
                    <div className="cell-sub tamil-text">{lang === 'ta' && d.tamil_name ? d.tamil_name : d.full_name}</div>
                  </div>
                  <span className={`badge badge-dot badge-${d.status}`}>{t.status[d.status] || d.status}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 6, borderTop: '1px solid var(--border-inner)' }}>
                  <div>
                    <Money amount={d.total_due} status={d.status} className="cell-strong" />
                    <div className="cell-sub tabular">{String(d.due_date).slice(0, 10)}</div>
                  </div>
                  <button
                    className="btn btn-secondary btn-sm nowrap"
                    onClick={() => onOpenQuickReminder(d.loan_id, d.status === 'overdue' ? 'firm' : 'polite')}
                  >
                    <MessageSquare size={14} strokeWidth={1.7} />
                    <span>{lang === 'ta' ? 'நினைவூட்டு' : 'Remind'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right column: promises + recent payments */}
      <div className="col-4 stack stack-gap-4">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <CalendarClock size={18} style={{ color: 'var(--primary)' }} />
              {lang === 'ta' ? 'பணம் செலுத்தும் வாக்குறுதிகள்' : 'Promise-to-Pay Follow-ups'}
            </h3>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('communications')}>
              {lang === 'ta' ? 'மையம்' : 'Hub'}
            </button>
          </div>
          {pending_promises.length === 0 ? (
            <p className="muted text-sm">{lang === 'ta' ? 'நிலுவை வாக்குறுதிகள் இல்லை.' : 'No pending payment promises.'}</p>
          ) : (
            <div className="stack stack-gap-3">
              {pending_promises.map((p) => (
                <div key={p.id} className={`list-item ${p.status === 'pending' ? 'warning' : ''}`}>
                  <div className="row row-between">
                    <span className="font-semibold text-md tamil-text">
                      {lang === 'ta' && p.tamil_name ? p.tamil_name : p.full_name}
                    </span>
                    <Money amount={p.promised_amount} status={p.status || 'pending'} className="font-semibold" />
                  </div>
                  <div className="row row-between" style={{ marginTop: 6 }}>
                    <span className="muted text-sm">{p.loan_number}</span>
                    <span className="badge badge-pending">{lang === 'ta' ? 'தேதி' : 'Due'} {String(p.promised_date).slice(0, 10)}</span>
                  </div>
                  {p.notes && <div className="muted text-sm" style={{ marginTop: 4 }}>{p.notes}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">{lang === 'ta' ? 'சமீபத்திய வசூல்' : 'Recent Collections'}</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('payments')}>
              {lang === 'ta' ? 'அனைத்தும்' : 'All'}
            </button>
          </div>
          <div className="stack stack-gap-3">
            {recent_payments.map((pay) => (
              <div key={pay.id} className="row row-between" style={{ paddingBottom: 12, borderBottom: '1px solid var(--border-inner)' }}>
                <div className="stack" style={{ gap: 2 }}>
                  <div className="font-semibold text-md">{pay.full_name}</div>
                  <div className="muted text-xs">
                    {pay.receipt_number} • {pay.payment_mode} • {String(pay.payment_date).slice(0, 10)}
                  </div>
                </div>
                <Money amount={pay.amount} tone="received" prefix="+" className="font-semibold" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
