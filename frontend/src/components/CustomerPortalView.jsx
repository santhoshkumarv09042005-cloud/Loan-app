import React, { useState, useEffect } from 'react';
import {
  LogOut,
  ShieldCheck,
  ShieldAlert,
  Lock,
  CalendarClock,
  FileSpreadsheet,
  Receipt,
  AlertTriangle,
  User,
  Menu,
} from 'lucide-react';
import { ThemeToggle } from '../context/ThemeContext';
import { formatINR } from '../i18n/translations';
import { Money, AnimatedMoney, AnimatedNumber, EmptyState, Skeleton } from './ui';
import MorphMenuButton from '../motion/MorphMenuButton';
import DirectionalPanel from '../motion/DirectionalPanel';
import useDirectionalTabs from '../hooks/useDirectionalTabs';

const PORTAL_TAB_ORDER = ['loans', 'payments', 'profile'];

export default function CustomerPortalView({
  session,
  lang,
  setLang,
  onUpdateSession,
  onSignOut,
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [portalData, setPortalData] = useState(null);
  const [loading, setLoading] = useState(!session?.mustChangePassword);
  const [error, setError] = useState('');
  const [tab, setTab, tabDirection] = useDirectionalTabs('loans', PORTAL_TAB_ORDER);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  async function fetchPortalData(token = session?.token) {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/portal/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'PASSWORD_CHANGE_REQUIRED') {
          onUpdateSession({ ...session, mustChangePassword: true });
          return;
        }
        throw new Error(data.error || 'Failed to load portal');
      }
      setPortalData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session?.token && !session?.mustChangePassword) {
      fetchPortalData(session.token);
    }
  }, [session?.token, session?.mustChangePassword]);

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwError('');
    if (newPassword.length < 8) {
      setPwError(
        lang === 'ta'
          ? 'புதிய கடவுச்சொல் குறைந்தது 8 எழுத்துகள் இருக்க வேண்டும்.'
          : 'New password must be at least 8 characters.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(lang === 'ta' ? 'கடவுச்சொற்கள் பொருந்தவில்லை.' : 'Passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch('/api/customer-auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password');
      const nextSession = { ...session, token: data.token, mustChangePassword: false };
      onUpdateSession(nextSession);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwError(err.message);
    } finally {
      setSavingPw(false);
    }
  }

  const orgName = portalData?.organization?.name || session?.organization?.name || 'Customer Portal';
  const cust = portalData?.customer || session?.customer;
  const summary = portalData?.summary || {
    principal_outstanding: 0,
    interest_outstanding: 0,
    total_outstanding: 0,
    active_loans: 0,
  };
  const kycStatus = cust?.kyc_status || 'pending';

  if (session?.mustChangePassword) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-main)', padding: '24px 16px' }}>
        <div style={{ maxWidth: 420, margin: '48px auto' }}>
          <div className="card">
            <div className="row row-between" style={{ marginBottom: 14 }}>
              <div className="row row-gap-2">
                <div className="brand-mark" style={{ width: 30, height: 30, fontSize: 12 }}>FP</div>
                <strong className="text-md">{orgName}</strong>
              </div>
              <button type="button" className="btn btn-xs btn-secondary" onClick={onSignOut}>
                <LogOut size={13} />
                {lang === 'ta' ? 'வெளியேறு' : 'Sign Out'}
              </button>
            </div>
            <div className="row row-gap-2" style={{ marginBottom: 10 }}>
              <Lock size={19} style={{ color: 'var(--primary)' }} />
              <h1 className="page-title tamil-text" style={{ fontSize: 19 }}>
                {lang === 'ta' ? 'புதிய கடவுச்சொல் அமைக்கவும்' : 'Set Your New Password'}
              </h1>
            </div>
            <p className="text-sm muted tamil-text" style={{ marginBottom: 16 }}>
              {lang === 'ta'
                ? 'உங்கள் கடன் கணக்கு விவரங்களைப் பார்க்க தற்காலிக கடவுச்சொல்லை மாற்றவும்.'
                : 'Please replace your one-time temporary password before viewing your loan account.'}
            </p>
            {pwError && (
              <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                <AlertTriangle size={16} />
                <span>{pwError}</span>
              </div>
            )}
            <form onSubmit={handleChangePassword} className="stack stack-gap-3">
              <div className="form-group">
                <label className="form-label">
                  {lang === 'ta' ? 'புதிய கடவுச்சொல் (குறைந்தது 8 எழுத்துகள்)' : 'New Password (min 8 characters)'}
                </label>
                <input
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">{lang === 'ta' ? 'கடவுச்சொல்லை உறுதி செய்க' : 'Confirm New Password'}</label>
                <input
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={savingPw}>
                {savingPw
                  ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Updating...')
                  : (lang === 'ta' ? 'கடவுச்சொல்லை சேமித்து தொடரவும்' : 'Save Password & Continue')}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const portalNavItems = [
    { id: 'loans', label: lang === 'ta' ? 'என் கடன்கள்' : 'My Loans', icon: FileSpreadsheet },
    { id: 'payments', label: lang === 'ta' ? 'வசூல் ரசீதுகள்' : 'Payment History / Receipts', icon: Receipt },
    { id: 'profile', label: lang === 'ta' ? 'என் சுயவிவரம் & KYC' : 'My Profile & KYC', icon: User },
  ];

  const activeNavLabel = portalNavItems.find((n) => n.id === tab)?.label || 'My Loans';

  return (
    <div className="app-shell">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Customer Portal Sidebar */}
      <aside id="portal-sidebar" className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">FP</div>
          <div className="brand-text">
            <div className="brand-name">FinancePro</div>
            <div className="brand-sub tamil-text">{orgName}</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Customer Portal">
          <div className="nav-group-label">
            {lang === 'ta' ? 'வாடிக்கையாளர் போர்ட்டல்' : 'Portal Menu'}
          </div>
          {portalNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${tab === item.id ? 'active' : ''}`}
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
              >
                <span className="nav-item-left">
                  <Icon size={16} strokeWidth={1.7} />
                  <span className="tamil-text">{item.label}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-name">{cust?.full_name || 'Customer'}</div>
          <div className="sidebar-user-meta">
            {cust?.full_name} • {cust?.phone}
          </div>
          <button type="button" className="btn btn-sm btn-secondary btn-block" onClick={onSignOut}>
            <LogOut size={14} />
            {lang === 'ta' ? 'வெளியேறு' : 'Sign Out'}
          </button>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center', marginTop: 2 }}>
            Powered by Atriowings Technologies
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <MorphMenuButton
              open={sidebarOpen}
              onClick={() => setSidebarOpen((o) => !o)}
              controlsId="portal-sidebar"
              label={lang === 'ta' ? 'வழிசெலுத்தலைத் திற' : 'Open navigation'}
              openLabel={lang === 'ta' ? 'வழிசெலுத்தலை மூடு' : 'Close navigation'}
            />
            <div className="topbar-title tamil-text">{activeNavLabel}</div>
          </div>
          <div className="topbar-right">
            <div className="topbar-utility-group">
              <ThemeToggle className="topbar-control" />
              <div className="lang-toggle topbar-lang">
                <button
                  type="button"
                  className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                  onClick={() => setLang('en')}
                >
                  EN
                </button>
                <button
                  type="button"
                  className={`lang-btn tamil-text ${lang === 'ta' ? 'active' : ''}`}
                  onClick={() => setLang('ta')}
                >
                  த
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="workspace stack stack-gap-4">
          {error && (
            <div className="alert alert-danger">
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="stack stack-gap-3">
              <Skeleton height={90} radius={16} />
              <Skeleton height={220} radius={16} />
            </div>
          ) : (
            <>
              {/* Summary KPI Tiles */}
              <div className="grid-12">
                <div className="col-4 stat-tile" data-spotlight>
                  <span className="stat-tile-label">{lang === 'ta' ? 'மொத்த நிலுவை' : 'Total Outstanding'}</span>
                  <AnimatedMoney amount={summary.total_outstanding} tone="outstanding" className="stat-tile-value" />
                </div>
                <div className="col-4 stat-tile" data-spotlight>
                  <span className="stat-tile-label">{lang === 'ta' ? 'அசல் நிலுவை' : 'Principal Outstanding'}</span>
                  <AnimatedMoney amount={summary.principal_outstanding} tone="outstanding" className="stat-tile-value" />
                </div>
                <div className="col-4 stat-tile" data-spotlight>
                  <span className="stat-tile-label">{lang === 'ta' ? 'செயலில் உள்ள கடன்கள்' : 'Active Loans'}</span>
                  <AnimatedNumber className="stat-tile-value" value={summary.active_loans} format={(v) => Math.round(v).toLocaleString('en-IN')} />
                </div>
              </div>

              <DirectionalPanel panelKey={tab} direction={tabDirection}>
              {tab === 'loans' && (
                <div className="stack stack-gap-4">
                  {(portalData?.loans || []).length === 0 ? (
                    <div className="card">
                      <EmptyState icon={FileSpreadsheet} title={lang === 'ta' ? 'கடன்கள் இல்லை' : 'No loans found'} />
                    </div>
                  ) : (
                    portalData.loans.map((l) => (
                      <div key={l.id} className="card">
                        <div className="row row-between row-wrap row-gap-2" style={{ marginBottom: 10 }}>
                          <div>
                            <div className="cell-strong text-md">{l.loan_number}</div>
                            <div className="cell-sub">{l.loan_type} • {l.interest_rate}%</div>
                          </div>
                          <span className={`badge badge-dot badge-${l.status}`}>{l.status}</span>
                        </div>
                        <div className="grid-12">
                          <div className="col-4">
                            <div className="text-xs muted">{lang === 'ta' ? 'கடன் தொகை' : 'Principal'}</div>
                            <div className="font-semibold tabular">{formatINR(l.principal_amount)}</div>
                          </div>
                          <div className="col-4">
                            <div className="text-xs muted">{lang === 'ta' ? 'மாத தவணை (EMI)' : 'EMI Amount'}</div>
                            <div className="font-semibold tabular">{formatINR(l.emi_amount)}</div>
                          </div>
                          <div className="col-4">
                            <div className="text-xs muted">{lang === 'ta' ? 'அடுத்த தவணை தேதி' : 'Next Due Date'}</div>
                            <div className="font-semibold tabular row row-gap-1">
                              <CalendarClock size={13} />
                              <span>{l.next_due_date ? String(l.next_due_date).slice(0, 10) : '—'}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}

                  {(portalData?.schedule || []).length > 0 && (
                    <div className="card card-flush">
                      <div className="card-header" style={{ padding: '14px 18px', marginBottom: 0 }}>
                        <h3 className="card-title">{lang === 'ta' ? 'தவணை அட்டவணை' : 'Repayment Schedule'}</h3>
                      </div>
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Loan #</th>
                              <th>#</th>
                              <th>{lang === 'ta' ? 'தேதி' : 'Due Date'}</th>
                              <th className="num-right">{lang === 'ta' ? 'தவணை தொகை' : 'Total Due'}</th>
                              <th>{lang === 'ta' ? 'நிலை' : 'Status'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {portalData.schedule.map((row) => (
                              <tr key={row.id}>
                                <td className="cell-strong">{row.loan_number}</td>
                                <td className="tabular">{row.installment_no}</td>
                                <td className="tabular">{String(row.due_date).slice(0, 10)}</td>
                                <td className="num-right font-semibold">{formatINR(row.total_due)}</td>
                                <td><span className={`badge badge-dot badge-${row.status}`}>{row.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'payments' && (
                <div className="card card-flush">
                  <div className="table-wrap">
                    {(portalData?.payments || []).length === 0 ? (
                      <EmptyState icon={Receipt} title={lang === 'ta' ? 'ரசீதுகள் இல்லை' : 'No payment receipts yet'} />
                    ) : (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>{lang === 'ta' ? 'ரசீது எண்' : 'Receipt #'}</th>
                            <th>Loan #</th>
                            <th>{lang === 'ta' ? 'தேதி' : 'Date'}</th>
                            <th>{lang === 'ta' ? 'முறை' : 'Mode'}</th>
                            <th className="num-right">{lang === 'ta' ? 'தொகை' : 'Amount'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {portalData.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="cell-strong">{p.receipt_number}</td>
                              <td>{p.loan_number}</td>
                              <td className="tabular">{String(p.payment_date).slice(0, 10)}</td>
                              <td><span className="chip">{p.payment_mode}</span></td>
                              <td className="num-right">
                                <Money amount={p.amount} tone="received" className="font-semibold" />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {tab === 'profile' && (
                <div className="card">
                  <div className="row row-between row-wrap row-gap-3" style={{ marginBottom: 16 }}>
                    <div>
                      <h2 className="card-title tamil-text">{cust?.full_name}</h2>
                      <div className="text-sm muted tamil-text">
                        {cust?.tamil_name ? `${cust.tamil_name} • ` : ''}
                        {cust?.customer_code}
                      </div>
                    </div>
                    {kycStatus === 'verified' ? (
                      <span className="badge badge-paid">
                        <ShieldCheck size={13} /> {lang === 'ta' ? 'KYC சரிபார்க்கப்பட்டது' : 'KYC Verified'}
                      </span>
                    ) : kycStatus === 'rejected' ? (
                      <span className="badge badge-overdue">
                        <ShieldAlert size={13} /> {lang === 'ta' ? 'KYC நிராகரிக்கப்பட்டது' : 'KYC Rejected'}
                      </span>
                    ) : (
                      <span className="badge badge-warning">
                        <ShieldAlert size={13} /> {lang === 'ta' ? 'KYC நிலுவை' : 'KYC Pending'}
                      </span>
                    )}
                  </div>
                  <div className="grid-12" style={{ gap: 12 }}>
                    <div className="col-6">
                      <div className="text-xs muted">{lang === 'ta' ? 'மொபைல் எண்' : 'Mobile Number'}</div>
                      <div className="font-semibold tabular">{cust?.phone}</div>
                    </div>
                    <div className="col-6">
                      <div className="text-xs muted">{lang === 'ta' ? 'நகரம்' : 'City'}</div>
                      <div className="font-semibold">{cust?.city || '—'}</div>
                    </div>
                    <div className="col-6">
                      <div className="text-xs muted">{lang === 'ta' ? 'KYC வகை' : 'KYC Document'}</div>
                      <div className="font-semibold">{cust?.kyc_type || '—'}</div>
                    </div>
                    <div className="col-6">
                      <div className="text-xs muted">{lang === 'ta' ? 'முகவரி' : 'Address'}</div>
                      <div className="font-semibold">{cust?.address || '—'}</div>
                    </div>
                  </div>
                </div>
              )}
              </DirectionalPanel>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
