import React, { useState, useEffect, useMemo } from 'react';
import { Search, RefreshCw, AlertTriangle, Inbox, ArrowRight, Shield } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { Pagination, EmptyState, Skeleton, SortableHeader } from './ui';
import useFlipList from '../motion/useFlipList';
import { nextSort, sortRows } from '../hooks/useSortableData';

const PAGE_SIZE = 15;
const SORT_ACCESSORS = {
  created_at: (l) => new Date(l.created_at).getTime() || 0,
  actor_name: (l) => l.actor_name || '',
  action: (l) => l.action || '',
  resource_type: (l) => l.resource_type || '',
  reason: (l) => l.reason || '',
};

function formatRoleLabel(role = '') {
  const r = String(role || '').toLowerCase();
  if (r === 'platform_super_admin' || r === 'super_admin') return 'Super Admin';
  if (r === 'business_owner') return 'Business Owner';
  if (r === 'branch_manager') return 'Branch Manager';
  if (r === 'loan_officer') return 'Loan Officer';
  if (r === 'collection_agent') return 'Collection Agent';
  if (r === 'auditor') return 'Auditor';
  return r
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function getActionMeta(action = '', lang = 'en') {
  const a = String(action || '').toLowerCase();
  const humanize = (raw) =>
    String(raw || '')
      .replace(/[._]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');

  if (a === 'support_access_started') {
    return { label: lang === 'ta' ? 'ஆதரவு அணுகல் தொடங்கியது' : 'Support Access Started', cls: 'badge-info', raw: action };
  }
  if (a === 'support_access_revoked') {
    return { label: lang === 'ta' ? 'ஆதரவு அணுகல் ரத்து' : 'Support Access Revoked', cls: 'badge-overdue', raw: action };
  }
  if (a === 'organization.onboard') {
    return { label: lang === 'ta' ? 'நிறுவனம் இணைக்கப்பட்டது' : 'Organization Onboarded', cls: 'badge-active', raw: action };
  }
  if (a === 'user.login') {
    return { label: lang === 'ta' ? 'பயனர் உள்நுழைவு' : 'User Login', cls: 'badge-info', raw: action };
  }
  if (a.includes('deleted')) {
    return { label: lang === 'ta' ? 'நீக்கப்பட்டது' : humanize(action), cls: 'badge-overdue', raw: action };
  }
  if (a.includes('deactivated') || a.includes('rejected') || a.includes('revoked')) {
    return { label: lang === 'ta' ? 'முடக்கப்பட்டது' : humanize(action), cls: 'badge-overdue', raw: action };
  }
  if (a.includes('reactivated') || a.includes('approved')) {
    return { label: a.includes('approved') ? (lang === 'ta' ? 'ஒப்புதல்' : humanize(action)) : (lang === 'ta' ? 'செயல்படுத்தப்பட்டது' : humanize(action)), cls: 'badge-active', raw: action };
  }
  if (a.includes('updated') || a.includes('stage')) {
    return { label: lang === 'ta' ? 'திருத்தப்பட்டது' : humanize(action), cls: 'badge-pending', raw: action };
  }
  if (a.includes('created') || a.includes('provisioned') || a.includes('recorded')) {
    return { label: lang === 'ta' ? 'உருவாக்கப்பட்டது' : humanize(action), cls: 'badge-info', raw: action };
  }
  return { label: humanize(action), cls: 'badge-info', raw: action };
}

function formatDiffVal(v) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'object') return JSON.stringify(v);
  const str = String(v);
  return str.length > 36 ? str.slice(0, 33) + '…' : str;
}

export default function AuditLogsView({ lang = 'en' }) {
  const { user, organization } = useWorkspace();
  const [logs, setLogs] = useState([]);
  const [supportSessions, setSupportSessions] = useState([]);
  const [revokingSession, setRevokingSession] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ key: null, dir: 'desc' });

  const canManageSupportSessions =
    Boolean(organization?.id) &&
    (user?.role === 'business_owner' || (user?.is_super_admin && user?.acting_as_org));

  async function fetchLogs() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch('/audit-logs?limit=200');
      setLogs(Array.isArray(data) ? data : []);
      if (canManageSupportSessions) {
        try {
          const sessRes = await apiFetch(`/organizations/${organization.id}/support-access`);
          setSupportSessions(sessRes.sessions || []);
        } catch {
          setSupportSessions([]);
        }
      }
    } catch (err) {
      setError(err.status === 403 ? 'Access denied: missing audit:view permission' : err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRevokeSupportAccess() {
    if (!organization?.id) return;
    setRevokingSession(true);
    try {
      await apiFetch(`/organizations/${organization.id}/support-access/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Revoked by Business Owner from Audit Logs' }),
      });
      await fetchLogs();
    } finally {
      setRevokingSession(false);
    }
  }

  useEffect(() => {
    fetchLogs();
  }, [organization?.id]);

  const resourceTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.resource_type).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = actionFilter.trim().toLowerCase();
    return logs.filter((l) => {
      if (resourceFilter !== 'all' && l.resource_type !== resourceFilter) return false;
      if (
        q &&
        !`${l.action} ${l.actor_name || ''} ${l.actor_email || ''} ${l.actor_role || ''} ${l.reason || ''} ${l.resource_type || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, actionFilter, resourceFilter]);

  const sorted = useMemo(() => sortRows(filtered, sort, SORT_ACCESSORS), [filtered, sort]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paged = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const { capture, register } = useFlipList(paged, (log) => log.id);

  function handleSort(column) {
    capture();
    setSort((prev) => nextSort(prev, column, column === 'created_at' ? 'desc' : 'asc'));
    setPage(1);
  }

  return (
    <div className="stack stack-gap-4">
      {canManageSupportSessions && supportSessions.length > 0 && (
        <div className="card">
          <div className="row row-between row-wrap row-gap-2" style={{ marginBottom: 10 }}>
            <div className="row row-gap-2">
              <Shield size={16} style={{ color: 'var(--primary)' }} />
              <strong className="text-sm tamil-text">
                {lang === 'ta' ? 'Super Admin ஆதரவு அணுகல் அமர்வுகள்' : 'Super Admin Support Access Sessions'}
              </strong>
            </div>
            {supportSessions.some((s) => !s.revoked_at && new Date(s.expires_at).getTime() > Date.now()) && (
              <button
                type="button"
                className="btn btn-xs btn-danger"
                disabled={revokingSession}
                onClick={handleRevokeSupportAccess}
              >
                {revokingSession
                  ? (lang === 'ta' ? 'ரத்து செய்கிறது...' : 'Revoking...')
                  : (lang === 'ta' ? 'செயலில் உள்ள அணுகலை ரத்து செய்' : 'Revoke Active Access')}
              </button>
            )}
          </div>
          <div className="stack stack-gap-2">
            {supportSessions.slice(0, 5).map((s) => {
              const isRevoked = Boolean(s.revoked_at);
              const isExpired = !isRevoked && new Date(s.expires_at).getTime() <= Date.now();
              const isActive = !isRevoked && !isExpired;
              return (
                <div key={s.id} className="list-item" style={{ padding: '8px 10px' }}>
                  <div className="row row-between row-wrap row-gap-2">
                    <div className="text-sm">
                      <strong>{s.super_admin_name || s.super_admin_email}</strong>{' '}
                      <span className="pill-meta" style={{ marginLeft: 4 }}>
                        {s.scope === 'full_support' ? 'Full Support' : 'Read-Only'}
                      </span>
                      <div className="text-xs muted" style={{ marginTop: 2 }}>{s.reason}</div>
                    </div>
                    <div className="row row-gap-2">
                      <span className={`badge badge-dot ${isActive ? 'badge-active' : isRevoked ? 'badge-overdue' : 'badge-pending'}`}>
                        {isActive ? 'Active' : isRevoked ? 'Revoked' : 'Expired'}
                      </span>
                      <span className="text-xs muted tabular">
                        {new Date(s.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="card card-flush">
        <div className="table-toolbar audit-filter-bar">
          <div className="search-input-wrap grow" style={{ maxWidth: 360 }}>
            <Search size={15} />
            <input
              className="input"
              placeholder={lang === 'ta' ? 'செயல், பயனர் அல்லது காரணம் தேடு...' : 'Filter by action, actor, role, or reason...'}
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="select"
            style={{ width: 200 }}
            value={resourceFilter}
            onChange={(e) => {
              setResourceFilter(e.target.value);
              setPage(1);
            }}
          >
            {resourceTypes.map((rt) => (
              <option key={rt} value={rt}>
                {rt === 'all' ? (lang === 'ta' ? 'அனைத்து வளங்களும்' : 'All Resources') : rt}
              </option>
            ))}
          </select>
          <div className="row row-between row-gap-2 row-wrap" style={{ marginLeft: 'auto' }}>
            <span className="pill-meta">{filtered.length} {lang === 'ta' ? 'பதிவுகள்' : 'entries'}</span>
            <button className="btn btn-secondary" onClick={fetchLogs} disabled={loading}>
              <RefreshCw size={15} />
              {lang === 'ta' ? 'புதுப்பி' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger" style={{ margin: 'var(--space-4)' }}>
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div style={{ padding: 32 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ marginBottom: 12 }}><Skeleton height={18} /></div>
            ))}
          </div>
        ) : paged.length === 0 ? (
          <EmptyState icon={Inbox} title={lang === 'ta' ? 'தணிக்கை பதிவுகள் இல்லை.' : 'No audit log entries match your filter.'} />
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="table-wrap desktop-only">
              <table className="data-table">
                <thead>
                  <tr>
                    <SortableHeader label={lang === 'ta' ? 'நேரம்' : 'Timestamp'} column="created_at" sort={sort} onSort={handleSort} style={{ padding: '12px 16px', whiteSpace: 'nowrap' }} />
                    <SortableHeader label={lang === 'ta' ? 'பயனர்' : 'Who'} column="actor_name" sort={sort} onSort={handleSort} style={{ padding: '12px 16px', minWidth: 180 }} />
                    <SortableHeader label={lang === 'ta' ? 'செயல்' : 'Action'} column="action" sort={sort} onSort={handleSort} style={{ padding: '12px 16px', minWidth: 170 }} />
                    <SortableHeader label={lang === 'ta' ? 'இலக்கு' : 'Target'} column="resource_type" sort={sort} onSort={handleSort} style={{ padding: '12px 16px', whiteSpace: 'nowrap' }} />
                    <th style={{ padding: '12px 16px', minWidth: 140 }}>{lang === 'ta' ? 'மாற்றங்கள்' : 'What Changed'}</th>
                    <SortableHeader label={lang === 'ta' ? 'காரணம்' : 'Reason'} column="reason" sort={sort} onSort={handleSort} style={{ padding: '12px 16px', minWidth: 200, maxWidth: 280 }} />
                  </tr>
                </thead>
                <tbody>
                  {paged.map((log) => {
                    const meta = getActionMeta(log.action, lang);
                    const changeEntries = log.changes && typeof log.changes === 'object' ? Object.entries(log.changes) : [];
                    const roleText = log.actor_role ? formatRoleLabel(log.actor_role) : null;
                    const showRawCode = meta.raw && meta.label.toLowerCase() !== meta.raw.toLowerCase();
                    return (
                      <tr key={log.id} ref={(node) => register(log.id, node)} className="flip-row">
                        <td className="text-sm tabular" style={{ padding: '14px 16px', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          {new Date(log.created_at).toLocaleString('en-IN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td style={{ padding: '14px 16px', minWidth: 180 }}>
                          <div className="row row-gap-2" style={{ flexWrap: 'wrap' }}>
                            <span className="font-medium text-sm">{log.actor_name || 'System'}</span>
                            {roleText && (
                              <span className="pill-meta" style={{ fontSize: 12 }}>{roleText}</span>
                            )}
                          </div>
                          {log.actor_email && <div className="cell-sub">{log.actor_email}</div>}
                        </td>
                        <td style={{ padding: '14px 16px', minWidth: 170 }}>
                          <span className={`badge badge-dot ${meta.cls}`} title={meta.raw}>
                            {meta.label}
                          </span>
                          {showRawCode && (
                            <div className="cell-sub mono" style={{ fontSize: 12, marginTop: 3 }}>
                              {log.action}
                            </div>
                          )}
                        </td>
                        <td className="text-sm" style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                          <span className="chip">
                            {log.resource_type}
                            {log.resource_id ? ` #${log.resource_id}` : ''}
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px', minWidth: 140, maxWidth: 280 }}>
                          {changeEntries.length === 0 ? (
                            <span className="muted text-xs">—</span>
                          ) : (
                            <div className="row row-wrap" style={{ gap: 4 }}>
                              {changeEntries.map(([field, diff]) => (
                                <span key={field} className="chip" style={{ fontSize: 12, padding: '2px 8px' }}>
                                  <strong>{field}:</strong>{' '}
                                  {diff?.changed ? (
                                    <span>{lang === 'ta' ? 'மாற்றப்பட்டது' : 'Changed'}</span>
                                  ) : (
                                    <>
                                      <span className="muted">{formatDiffVal(diff?.before)}</span>
                                      <ArrowRight size={11} />
                                      <span>{formatDiffVal(diff?.after)}</span>
                                    </>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="text-sm" style={{ padding: '14px 16px', minWidth: 200, maxWidth: 280, whiteSpace: 'normal', wordBreak: 'break-word' }}>
                          {log.reason ? (
                            <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                              {log.reason}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="mobile-only audit-mobile-list">
              {paged.map((log) => {
                const meta = getActionMeta(log.action, lang);
                const changeEntries = log.changes && typeof log.changes === 'object' ? Object.entries(log.changes) : [];
                const roleText = log.actor_role ? formatRoleLabel(log.actor_role) : null;
                const showRawCode = meta.raw && meta.label.toLowerCase() !== meta.raw.toLowerCase();
                return (
                  <div key={log.id} className="audit-mobile-card">
                    <div className="row row-between row-wrap row-gap-2">
                      <span className={`badge badge-dot ${meta.cls}`}>{meta.label}</span>
                      <span className="text-xs muted tabular">
                        {new Date(log.created_at).toLocaleString('en-IN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                    {showRawCode && (
                      <div className="text-xs muted mono">{log.action}</div>
                    )}
                    <div>
                      <div className="row row-gap-2 row-wrap">
                        <strong className="text-sm">{log.actor_name || 'System'}</strong>
                        {roleText && <span className="pill-meta" style={{ fontSize: 12 }}>{roleText}</span>}
                      </div>
                      {log.actor_email && <div className="text-xs muted">{log.actor_email}</div>}
                    </div>
                    <div className="row row-gap-2 row-wrap">
                      <span className="chip" style={{ fontSize: 12 }}>
                        {log.resource_type}
                        {log.resource_id ? ` #${log.resource_id}` : ''}
                      </span>
                    </div>
                    {changeEntries.length > 0 && (
                      <div className="row row-wrap" style={{ gap: 4 }}>
                        {changeEntries.map(([field, diff]) => (
                          <span key={field} className="chip" style={{ fontSize: 12, padding: '2px 8px' }}>
                            <strong>{field}:</strong>{' '}
                            {diff?.changed ? (
                              <span>{lang === 'ta' ? 'மாற்றப்பட்டது' : 'Changed'}</span>
                            ) : (
                              <>
                                <span className="muted">{formatDiffVal(diff?.before)}</span>
                                <ArrowRight size={11} />
                                <span>{formatDiffVal(diff?.after)}</span>
                              </>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                    {log.reason && (
                      <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                        <span className="muted">{lang === 'ta' ? 'காரணம்: ' : 'Reason: '}</span>
                        {log.reason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {!loading && filtered.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={sorted.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
