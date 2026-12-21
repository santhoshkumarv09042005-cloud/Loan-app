import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Users,
  UserCheck,
  FileSpreadsheet,
  Plus,
  ArrowRight,
  Activity,
  Layers,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { Skeleton, EmptyState } from './ui';
import ExpandingActionButton from '../motion/ExpandingActionButton';
import AnimatedNumber from '../motion/AnimatedNumber';

export default function PlatformDashboardView({
  lang = 'en',
  onNavigateOrganizations,
  onOpenCreateOrganization,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/organizations')
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const orgs = data?.organizations || [];
  const totals = data?.totals || {
    organizations_count: orgs.length,
    active_orgs_count: orgs.filter((o) => o.status !== 'suspended').length,
    suspended_orgs_count: orgs.filter((o) => o.status === 'suspended').length,
    staff_count: 0,
    customers_count: 0,
    active_loans_count: 0,
  };
  const recentActivity = data?.recent_activity || [];

  const modeCounts = useMemo(() => {
    const counts = { solo: 0, small: 0, medium: 0, enterprise: 0 };
    for (const o of orgs) {
      if (counts[o.operating_mode] !== undefined) counts[o.operating_mode] += 1;
    }
    return counts;
  }, [orgs]);

  if (loading) {
    return (
      <div className="grid-12">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="col-3 card" style={{ height: 110 }}>
            <Skeleton height={16} width="50%" />
            <div style={{ marginTop: 12 }}><Skeleton height={28} width="35%" /></div>
          </div>
        ))}
        <div className="col-6 card" style={{ height: 220 }}><Skeleton height={160} /></div>
        <div className="col-6 card" style={{ height: 220 }}><Skeleton height={160} /></div>
      </div>
    );
  }

  return (
    <div className="grid-12">
      {/* Quick CTAs */}
      <div className="col-12 row row-between row-wrap row-gap-3">
        <div>
          <div className="text-lg font-semibold tamil-text">
            {lang === 'ta' ? 'தள மேலாண்மை சுருக்கம்' : 'Atriowings Platform Overview'}
          </div>
          <div className="text-sm muted">
            {lang === 'ta'
              ? 'அனைத்து கடன் நிறுவனங்கள், பயனர்கள் மற்றும் செயல்பாடுகள்'
              : 'Cross-organization metrics, mode distribution, and recent platform activity'}
          </div>
        </div>
        <div className="row row-gap-2 row-wrap">
          <button type="button" className="btn btn-secondary" onClick={onNavigateOrganizations}>
            {lang === 'ta' ? 'அனைத்து நிறுவனங்களும்' : 'View All Organizations'} <ArrowRight size={15} />
          </button>
          <ExpandingActionButton
            icon={Plus}
            label={lang === 'ta' ? 'புதிய நிறுவனம் உருவாக்கு' : 'Create Organization & Business Admin'}
            onClick={onOpenCreateOrganization}
          />
        </div>
      </div>

      {/* Top 4 Platform KPI Cards */}
      <div className="col-3 stat-tile" data-spotlight>
        <span className="stat-tile-label">
          <Building2 size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
          {lang === 'ta' ? 'நிறுவனங்கள்' : 'Organizations'}
        </span>
        <AnimatedNumber className="stat-tile-value" value={totals.organizations_count} format={(v) => Math.round(v).toLocaleString('en-IN')} />
      </div>
      <div className="col-3 stat-tile" data-spotlight>
        <span className="stat-tile-label">
          <UserCheck size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
          {lang === 'ta' ? 'மொத்த பணியாளர்கள்' : 'Total Staff'}
        </span>
        <AnimatedNumber className="stat-tile-value" value={totals.staff_count} format={(v) => Math.round(v).toLocaleString('en-IN')} />
      </div>
      <div className="col-3 stat-tile" data-spotlight>
        <span className="stat-tile-label">
          <Users size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
          {lang === 'ta' ? 'மொத்த வாடிக்கையாளர்கள்' : 'Total Customers'}
        </span>
        <AnimatedNumber className="stat-tile-value" value={totals.customers_count} format={(v) => Math.round(v).toLocaleString('en-IN')} />
      </div>
      <div className="col-3 stat-tile" data-spotlight>
        <span className="stat-tile-label">
          <FileSpreadsheet size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
          {lang === 'ta' ? 'செயலில் கடன்கள்' : 'Active Loans'}
        </span>
        <AnimatedNumber className="stat-tile-value" value={totals.active_loans_count} format={(v) => Math.round(v).toLocaleString('en-IN')} />
      </div>

      {/* Mode Breakdown & Active vs Suspended Summary */}
      <div className="col-5 card">
        <div className="card-header">
          <h3 className="card-title tamil-text">
            <Layers size={17} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'இயக்க முறை & நிலை பிரிவு' : 'Mode Breakdown & Status'}
          </h3>
        </div>
        <div className="stack stack-gap-3">
          <div className="row row-between" style={{ paddingBottom: 10, borderBottom: '1px solid var(--border-inner)' }}>
            <span className="text-sm muted">{lang === 'ta' ? 'செயலில் / நிறுத்தப்பட்டது' : 'Active vs Suspended'}</span>
            <div className="row row-gap-2">
              <span className="badge badge-dot badge-active">{totals.active_orgs_count} Active</span>
              <span className="badge badge-dot badge-overdue">{totals.suspended_orgs_count} Suspended</span>
            </div>
          </div>
          {[
            { id: 'solo', label: 'Solo Lender', count: modeCounts.solo },
            { id: 'small', label: 'Small Business', count: modeCounts.small },
            { id: 'medium', label: 'Medium Business', count: modeCounts.medium },
            { id: 'enterprise', label: 'Enterprise', count: modeCounts.enterprise },
          ].map((m) => (
            <div key={m.id} className="row row-between">
              <span className="text-sm font-medium">{m.label}</span>
              <span className="pill-meta tabular">{m.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Platform Activity */}
      <div className="col-7 card">
        <div className="card-header">
          <h3 className="card-title tamil-text">
            <Activity size={17} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'சமீபத்திய தள செயல்பாடுகள்' : 'Recent Platform Activity'}
          </h3>
        </div>
        {recentActivity.length === 0 ? (
          <EmptyState icon={Activity} title={lang === 'ta' ? 'செயல்பாடுகள் இல்லை' : 'No recent platform activity'} />
        ) : (
          <div className="stack stack-gap-2">
            {recentActivity.map((act) => (
              <div key={act.id} className="list-item row row-between row-wrap row-gap-2">
                <div>
                  <div className="row row-gap-2">
                    <span className="chip" style={{ fontSize: 11 }}>{act.organization_name || `Org #${act.organization_id}`}</span>
                    <strong className="text-sm">{act.action}</strong>
                  </div>
                  <div className="cell-sub" style={{ marginTop: 3 }}>
                    {act.actor_name || 'System'} • {act.resource_type}
                    {act.resource_id ? ` #${act.resource_id}` : ''}
                    {act.reason ? ` — ${act.reason}` : ''}
                  </div>
                </div>
                <span className="text-xs muted tabular">{new Date(act.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
