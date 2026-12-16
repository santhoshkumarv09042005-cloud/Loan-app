import React, { useState, useEffect, useMemo } from 'react';
import { Shield, Search, RefreshCw, AlertTriangle, Inbox } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Pagination, EmptyState, Skeleton } from './ui';

const PAGE_SIZE = 15;

export default function AuditLogsView({ lang = 'en' }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('all');
  const [page, setPage] = useState(1);

  async function fetchLogs() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch('/audit-logs?limit=200');
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.status === 403 ? 'Access denied: missing audit:view permission' : err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLogs();
  }, []);

  const resourceTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.resource_type).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = actionFilter.trim().toLowerCase();
    return logs.filter((l) => {
      if (resourceFilter !== 'all' && l.resource_type !== resourceFilter) return false;
      if (q && !`${l.action} ${l.actor_name || ''} ${l.actor_email || ''} ${l.reason || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [logs, actionFilter, resourceFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="stack stack-gap-4">
      <div className="page-header">
        <div>
          <h1 className="page-title tamil-text" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={22} style={{ color: 'var(--primary)' }} />
            {lang === 'ta' ? 'தணிக்கை பதிவுகள் (Audit Logs)' : 'Audit Logs'}
          </h1>
          <p className="page-subtitle tamil-text">
            {lang === 'ta'
              ? 'மாற்ற முடியாத பாதுகாப்பு மற்றும் நிதி செயல்பாட்டு பதிவுகள்.'
              : 'Append-only security, permission, export, and financial activity trail.'}
          </p>
        </div>
        <button className="btn btn-secondary" onClick={fetchLogs} disabled={loading}>
          <RefreshCw size={15} />
          {lang === 'ta' ? 'புதுப்பி' : 'Refresh'}
        </button>
      </div>

      {/* Filters */}
      <div className="card card-flush">
        <div className="table-toolbar">
          <div className="search-input-wrap grow" style={{ maxWidth: 360 }}>
            <Search size={15} />
            <input
              className="input"
              placeholder={lang === 'ta' ? 'செயல் அல்லது பயனர் தேடு...' : 'Filter by action, actor, or reason...'}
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
          <span className="pill-meta">{filtered.length} {lang === 'ta' ? 'பதிவுகள்' : 'entries'}</span>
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
                  <th>{lang === 'ta' ? 'பயனர்' : 'Actor'}</th>
                  <th>{lang === 'ta' ? 'செயல்' : 'Action'}</th>
                  <th>{lang === 'ta' ? 'வளம்' : 'Resource'}</th>
                  <th>{lang === 'ta' ? 'காரணம்' : 'Reason'}</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((log) => (
                  <tr key={log.id}>
                    <td className="nowrap text-sm tabular" style={{ color: 'var(--text-secondary)' }}>
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td>
                      <div className="font-medium text-md">{log.actor_name || 'System'}</div>
                      {log.actor_email && (
                        <div className="cell-sub">{log.actor_email}</div>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-info mono" style={{ fontSize: 11 }}>
                        {log.action}
                      </span>
                    </td>
                    <td className="text-sm">
                      {log.resource_type}
                      {log.resource_id ? ` #${log.resource_id}` : ''}
                    </td>
                    <td className="text-sm muted" style={{ maxWidth: 260 }}>
                      {log.reason || '—'}
                    </td>
                    <td className="text-xs mono muted">{log.ip_address || '—'}</td>
                  </tr>
                ))}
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
