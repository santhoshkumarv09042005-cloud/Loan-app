import React, { useState, useEffect, useMemo } from 'react';
import { Search, RefreshCw, AlertTriangle, Inbox, ArrowRight, Shield } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { Pagination, EmptyState, Skeleton } from './ui';

const PAGE_SIZE = 15;

function getActionMeta(action = '', lang = 'en') {
  const a = action.toLowerCase();
  if (a.includes('deleted')) {
    return { label: lang === 'ta' ? 'நீக்கப்பட்டது' : 'Deleted', cls: 'badge-overdue', raw: action };
  }
  if (a.includes('deactivated') || a.includes('rejected')) {
    return { label: lang === 'ta' ? 'முடக்கப்பட்டது' : 'Deactivated', cls: 'badge-overdue', raw: action };
  }
  if (a.includes('reactivated') || a.includes('approved')) {
    return { label: a.includes('approved') ? (lang === 'ta' ? 'ஒப்புதல்' : 'Approved') : (lang === 'ta' ? 'செயல்படுத்தப்பட்டது' : 'Reactivated'), cls: 'badge-active', raw: action };
  }
  if (a.includes('updated') || a.includes('stage')) {
    return { label: lang === 'ta' ? 'திருத்தப்பட்டது' : 'Edited', cls: 'badge-pending', raw: action };
  }
  if (a.includes('created') || a.includes('provisioned') || a.includes('recorded')) {
    return { label: lang === 'ta' ? 'உருவாக்கப்பட்டது' : 'Created', cls: 'badge-info', raw: action };
  }
  return { label: action, cls: 'badge-info', raw: action };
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

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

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
        <div className="table-toolbar">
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
          <div className="row row-gap-2 row-wrap" style={{ marginLeft: 'auto' }}>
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

        <div className="table-wrap">
          {loading ? (
            <div style={{ padding: 32 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} style={{ marginBottom: 12 }}><Skeleton height={18} /></div>
              ))}
            </div>
          ) : paged.length === 0 ? (
            <EmptyState icon={Inbox} title={lang === 'ta' ? 'தணிக்கை பதிவுகள் இல்லை.' : 'No audit log entries match your filter.'} />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>{lang === 'ta' ? 'நேரம்' : 'Timestamp'}</th>
                  <th>{lang === 'ta' ? 'பயனர்' : 'Who'}</th>
                  <th>{lang === 'ta' ? 'செயல்' : 'Action'}</th>
                  <th>{lang === 'ta' ? 'இலக்கு' : 'Target'}</th>
                  <th>{lang === 'ta' ? 'மாற்றங்கள்' : 'What Changed'}</th>
                  <th>{lang === 'ta' ? 'காரணம்' : 'Reason'}</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((log) => {
                  const meta = getActionMeta(log.action, lang);
                  const changeEntries = log.changes && typeof log.changes === 'object' ? Object.entries(log.changes) : [];
                  return (
                    <tr key={log.id}>
                      <td className="nowrap text-sm tabular" style={{ color: 'var(--text-secondary)' }}>
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td>
                        <div className="row row-gap-2" style={{ flexWrap: 'wrap' }}>
                          <span className="font-medium text-md">{log.actor_name || 'System'}</span>
                          {log.actor_role && (
                            <span className="pill-meta" style={{ fontSize: 10 }}>{log.actor_role}</span>
                          )}
                        </div>
                        {log.actor_email && <div className="cell-sub">{log.actor_email}</div>}
                      </td>
                      <td>
                        <span className={`badge badge-dot ${meta.cls}`} title={meta.raw}>
                          {meta.label}
                        </span>
                        <div className="cell-sub mono" style={{ fontSize: 10, marginTop: 2 }}>{log.action}</div>
                      </td>
                      <td className="text-sm nowrap">
                        <span className="chip">
                          {log.resource_type}
                          {log.resource_id ? ` #${log.resource_id}` : ''}
                        </span>
                      </td>
                      <td style={{ minWidth: 200, maxWidth: 320 }}>
                        {changeEntries.length === 0 ? (
                          <span className="muted text-xs">—</span>
                        ) : (
                          <div className="row row-wrap" style={{ gap: 4 }}>
                            {changeEntries.map(([field, diff]) => (
                              <span key={field} className="chip" style={{ fontSize: 11, padding: '2px 8px' }}>
                                <strong>{field}:</strong>{' '}
                                {diff?.changed ? (
                                  <span>{lang === 'ta' ? 'மாற்றப்பட்டது' : 'Changed'}</span>
                                ) : (
                                  <>
                                    <span className="muted">{formatDiffVal(diff?.before)}</span>
                                    <ArrowRight size={10} />
                                    <span>{formatDiffVal(diff?.after)}</span>
                                  </>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="text-sm" style={{ maxWidth: 240 }}>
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
          )}
        </div>

        {!loading && filtered.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
