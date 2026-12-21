import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Users,
  IndianRupee,
  MessageSquare,
  Calculator,
  BarChart3,
  Building2,
  Shield,
  Settings,
  LogOut,
  Database,
  ShieldAlert,
  Plus,
  UserPlus,
  ChevronDown,
  Bell,
  X,
  Sun,
  Moon,
  Monitor,
  Wallet,
} from 'lucide-react';
import { apiFetch } from './api/client';
import { translations } from './i18n/translations';
import { useWorkspace, RequirePermission } from './context/WorkspaceContext';
import { ThemeToggle, useTheme } from './context/ThemeContext';
import AuthScreen from './components/AuthScreen';
import CustomerPortalView from './components/CustomerPortalView';
import DashboardView from './components/DashboardView';
import LoansView from './components/LoansView';
import CustomersView from './components/CustomersView';
import PaymentsView from './components/PaymentsView';
import CashbookView from './components/CashbookView';
import CommHubView from './components/CommHubView';
import CalculatorView from './components/CalculatorView';
import ReportsView from './components/ReportsView';
import WorkspaceSettingsView from './components/WorkspaceSettingsView';
import OrganizationsView from './components/OrganizationsView';
import PlatformDashboardView from './components/PlatformDashboardView';
import PlatformSystemSettingsView from './components/PlatformSystemSettingsView';
import AuditLogsView from './components/AuditLogsView';
import CreateLoanModal from './components/CreateLoanModal';
import RecordPaymentModal from './components/RecordPaymentModal';
import AddCustomerModal from './components/AddCustomerModal';
import { Avatar, Breadcrumb } from './components/ui';
import MorphMenuButton from './motion/MorphMenuButton';
import PageTransition from './motion/PageTransition';
import useAppNavigation from './hooks/useAppNavigation';

const NAV_ICON_MAP = {
  dashboard: LayoutDashboard,
  organizations: Building2,
  loans: FileSpreadsheet,
  customers: Users,
  payments: IndianRupee,
  cashbook: Wallet,
  communications: MessageSquare,
  calculator: Calculator,
  reports: BarChart3,
  branches: Building2,
  audit: Shield,
  settings: Settings,
};

const ROLE_NAV_ALLOWLIST = {
  super_admin: ['platform_dashboard', 'organizations', 'audit', 'settings'],
  business_owner: ['dashboard', 'customers', 'loans', 'payments', 'cashbook', 'calculator', 'communications', 'reports', 'branches', 'audit', 'settings'],
  branch_manager: ['dashboard', 'customers', 'loans', 'payments', 'cashbook', 'calculator', 'communications', 'reports', 'branches'],
  loan_officer: ['dashboard', 'customers', 'loans', 'calculator'],
  collection_agent: ['dashboard', 'customers', 'loans', 'payments', 'cashbook', 'communications'],
  auditor: ['dashboard', 'customers', 'loans', 'payments', 'cashbook', 'reports', 'audit'],
};

function getRoleNavLabel(itemId, role, lang, tNav, fallbackLabel) {
  if (role === 'branch_manager' && itemId === 'branches') {
    return lang === 'ta' ? 'கிளை குழு' : 'Branch Team';
  }
  if (role === 'collection_agent') {
    if (itemId === 'customers') return lang === 'ta' ? 'என் வாடிக்கையாளர்கள்' : 'My Customers';
    if (itemId === 'loans') return lang === 'ta' ? 'என் கடன்கள்' : 'My Loans';
  }
  return tNav[itemId] || fallbackLabel;
}

function getEffectiveRole(user) {
  if (!user) return '';
  if (user.is_super_admin || ['platform_super_admin', 'super_admin'].includes(user.role)) {
    return 'super_admin';
  }
  return user.role || '';
}

export default function App() {
  const {
    user,
    organization,
    operatingMode,
    recordScope,
    navigation,
    loading: checkingAuth,
    forbidden,
    error: workspaceError,
    can,
    isReadOnlyMode,
    activeManagedOrg,
    supportNotice,
    clearSupportNotice,
    exitManagedOrg,
    refreshWorkspace,
    clearWorkspace,
  } = useWorkspace();

  const [dbEngine, setDbEngine] = useState('PostgreSQL');
  const [lang, setLang] = useState('en');
  const [customerSession, setCustomerSession] = useState(() => {
    try {
      const raw = localStorage.getItem('financepro_customer_session');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  const [showCreateLoan, setShowCreateLoan] = useState(false);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [paymentModalLoanId, setPaymentModalLoanId] = useState(null);
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [openCreateOrgTick, setOpenCreateOrgTick] = useState(0);

  const [commLoanId, setCommLoanId] = useState(null);
  const [commTone, setCommTone] = useState('polite');
  const [supportRemainingSec, setSupportRemainingSec] = useState(null);

  const quickRef = useRef(null);
  const fabRef = useRef(null);
  const profileRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    if (user && can('dashboard', 'view')) {
      apiFetch('/dashboard/summary')
        .then((data) => {
          setDashboardData(data);
          if (data.dbEngine) setDbEngine(data.dbEngine);
        })
        .catch(() => {
          // Handled cleanly if 403 or temporary error
        });
    }
  }, [user, refreshKey, can]);

  // Close popovers on outside click
  useEffect(() => {
    function onDocClick(e) {
      if (quickRef.current && !quickRef.current.contains(e.target)) setQuickMenuOpen(false);
      if (fabRef.current && !fabRef.current.contains(e.target)) setFabOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const t = translations[lang];
  const overdueCount = dashboardData?.kpis?.overdue_loans || 0;
  const effectiveRole = getEffectiveRole(user);
  const isManagingTenant = effectiveRole === 'super_admin' && Boolean(activeManagedOrg?.id);
  const navRole = isManagingTenant ? 'business_owner' : effectiveRole;

  // Live countdown for time-bound Super Admin support access
  useEffect(() => {
    if (!isManagingTenant || !activeManagedOrg?.expires_at) {
      setSupportRemainingSec(null);
      return;
    }
    const updateCountdown = () => {
      const diffSec = Math.max(0, Math.floor((new Date(activeManagedOrg.expires_at).getTime() - Date.now()) / 1000));
      setSupportRemainingSec(diffSec);
      if (diffSec === 0) {
        exitManagedOrg(
          lang === 'ta'
            ? 'ஆதரவு அணுகல் நேரம் முடிந்துவிட்டது.'
            : 'Support access session expired.'
        ).then(() => setActiveTab('organizations'));
      }
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [isManagingTenant, activeManagedOrg?.expires_at, exitManagedOrg, lang]);

  const navItems = useMemo(() => {
    if (!user) return [];
    if (navRole === 'super_admin') {
      return [
        {
          id: 'platform_dashboard',
          label: lang === 'ta' ? 'டாஷ்போர்டு' : 'Dashboard',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          id: 'organizations',
          label: lang === 'ta' ? 'நிறுவனங்கள்' : 'Organizations',
          icon: Building2,
          badge: null,
        },
        {
          id: 'audit',
          label: lang === 'ta' ? 'தள தணிக்கை பதிவுகள்' : 'Platform Audit Logs',
          icon: Shield,
          badge: null,
        },
        {
          id: 'settings',
          label: lang === 'ta' ? 'கணினி அமைப்புகள்' : 'System Settings',
          icon: Settings,
          badge: null,
        },
      ];
    }

    const allowed = new Set(ROLE_NAV_ALLOWLIST[navRole] || ROLE_NAV_ALLOWLIST.business_owner);
    const items = (navigation || [])
      .filter((item) => allowed.has(item.id))
      .map((item) => ({
        id: item.id,
        label: getRoleNavLabel(item.id, navRole, lang, t.nav, item.label),
        icon: NAV_ICON_MAP[item.id] || LayoutDashboard,
        badge: item.id === 'loans' && overdueCount > 0 ? overdueCount : null,
      }));
    return items;
  }, [user, navRole, navigation, t.nav, overdueCount, lang]);

  // History-aware workspace navigation. Reset when the actor/workspace changes;
  // the hook restores a permitted tab from history across reloads.
  const defaultTab = navRole === 'super_admin' ? 'platform_dashboard' : 'dashboard';
  const navigationResetKey = user ? `${user.id}:${navRole}:${activeManagedOrg?.id || ''}` : '';
  const allowedNavIds = useMemo(() => navItems.map((item) => item.id), [navItems]);
  const [activeTab, setActiveTab, navDirection] = useAppNavigation({
    allowedIds: allowedNavIds,
    defaultTab,
    enabled: Boolean(user),
    resetKey: navigationResetKey,
  });

  const groupedNav = useMemo(() => {
    if (navRole === 'super_admin' || navRole === 'auditor') {
      return { core: navItems, ops: [] };
    }
    const coreIds = new Set(['dashboard', 'customers', 'loans', 'payments', 'cashbook', 'communications', 'calculator']);
    const core = navItems.filter((n) => coreIds.has(n.id));
    const ops = navItems.filter((n) => !coreIds.has(n.id));
    return { core, ops };
  }, [navItems, navRole]);

  const fabActions = useMemo(() => {
    const operationalTabs = new Set(['dashboard', 'customers', 'loans', 'payments']);
    if (!user || isReadOnlyMode || navRole === 'super_admin' || navRole === 'auditor' || !operationalTabs.has(activeTab)) {
      return [];
    }
    const allowCustomer = ['business_owner', 'branch_manager', 'loan_officer'].includes(navRole) && can('customers', 'create');
    const allowLoan = ['business_owner', 'branch_manager', 'loan_officer'].includes(navRole) && can('loans', 'create');
    const allowPayment = ['business_owner', 'branch_manager', 'collection_agent'].includes(navRole) && can('payments', 'create');

    const actions = [];
    if (allowCustomer) {
      actions.push({
        id: 'add_customer',
        label: t.actions.addCustomer,
        icon: UserPlus,
        onClick: () => {
          setFabOpen(false);
          setShowAddCustomer(true);
        },
      });
    }
    if (allowLoan) {
      actions.push({
        id: 'create_loan',
        label: t.actions.createLoan,
        icon: FileSpreadsheet,
        onClick: () => {
          setFabOpen(false);
          setShowCreateLoan(true);
        },
      });
    }
    if (allowPayment) {
      actions.push({
        id: 'record_payment',
        label: t.actions.recordPayment,
        icon: IndianRupee,
        onClick: () => {
          setFabOpen(false);
          handleOpenRecordPayment(null);
        },
      });
    }
    return actions;
  }, [user, isReadOnlyMode, navRole, activeTab, can, t.actions]);

  useEffect(() => {
    setFabOpen(false);
  }, [activeTab]);

  // Route Guard: if activeTab is not permitted for the role, replace it without
  // adding a history entry so Back does not loop into the forbidden page.
  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((n) => n.id === activeTab)) {
      setActiveTab(navRole === 'super_admin' ? 'platform_dashboard' : navItems[0].id, {
        replace: true,
      });
    }
  }, [navItems, activeTab, navRole, setActiveTab]);

  function triggerRefresh() {
    setRefreshKey((k) => k + 1);
  }

  function handleOpenQuickReminder(loanId, tone = 'polite') {
    if (!can('communications', 'create')) return;
    setCommLoanId(loanId);
    setCommTone(tone);
    setActiveTab('communications');
    setSidebarOpen(false);
  }

  function handleOpenRecordPayment(loanId = null) {
    if (!can('payments', 'create')) return;
    setPaymentModalLoanId(loanId);
    setShowRecordPayment(true);
  }

  function handleSignOut() {
    clearWorkspace();
    setDashboardData(null);
  }

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || t.nav.dashboard;

  const notifications = useMemo(() => {
    if (!dashboardData) return [];
    const list = [];
    if (overdueCount > 0) {
      list.push({
        id: 'overdue',
        tone: 'danger',
        title: lang === 'ta' ? `${overdueCount} கடன்கள் நிலுவையில்` : `${overdueCount} overdue loans`,
        desc:
          lang === 'ta'
            ? `₹${Math.round(dashboardData.kpis.overdue_amount || 0).toLocaleString('en-IN')} தவணைத் தவறியது`
            : `₹${Math.round(dashboardData.kpis.overdue_amount || 0).toLocaleString('en-IN')} overdue exposure`,
      });
    }
    const upcoming = dashboardData.upcoming_dues?.length || 0;
    if (upcoming > 0) {
      list.push({
        id: 'dues',
        tone: 'warning',
        title: lang === 'ta' ? `${upcoming} வரவிருக்கும் தவணைகள்` : `${upcoming} upcoming dues`,
        desc: lang === 'ta' ? 'நினைவூட்டல்களை அனுப்பவும்' : 'Send reminders to stay on track',
      });
    }
    const promises = dashboardData.pending_promises?.length || 0;
    if (promises > 0) {
      list.push({
        id: 'promises',
        tone: 'info',
        title: lang === 'ta' ? `${promises} வாக்குறுதிகள் நிலுவையில்` : `${promises} pending promises`,
        desc: lang === 'ta' ? 'பணம் செலுத்தும் வாக்குறுதி கண்காணிப்பு' : 'Promise-to-pay follow-ups',
      });
    }
    return list;
  }, [dashboardData, overdueCount, lang]);

  if (checkingAuth) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <div className="text-sm">{lang === 'ta' ? 'FinancePro ஏற்றுகிறது...' : 'Loading FinancePro...'}</div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="loading-screen">
        <ShieldAlert size={40} style={{ color: 'var(--danger)', marginBottom: 8 }} />
        <h2 style={{ fontSize: 20 }}>{t.accessDenied.title}</h2>
        <p className="text-sm" style={{ color: 'var(--text-muted)', maxWidth: 420, textAlign: 'center' }}>
          {workspaceError}
        </p>
        <button className="btn btn-secondary" onClick={handleSignOut} style={{ marginTop: 8 }}>
          <LogOut size={15} />
          {t.actions.signOut}
        </button>
      </div>
    );
  }

  if (customerSession?.token) {
    return (
      <CustomerPortalView
        session={customerSession}
        lang={lang}
        setLang={setLang}
        onUpdateSession={(next) => {
          setCustomerSession(next);
          localStorage.setItem('financepro_customer_session', JSON.stringify(next));
        }}
        onSignOut={() => {
          setCustomerSession(null);
          localStorage.removeItem('financepro_customer_session');
        }}
      />
    );
  }

  if (!user) {
    return (
      <AuthScreen
        lang={lang}
        setLang={setLang}
        onAuthenticated={async (_u, engine) => {
          if (engine) setDbEngine(engine);
          await refreshWorkspace();
        }}
        onCustomerAuthenticated={(data) => {
          setCustomerSession(data);
          localStorage.setItem('financepro_customer_session', JSON.stringify(data));
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside id="primary-sidebar" className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">FP</div>
          <div className="brand-text">
            <div className="row row-gap-2" style={{ alignItems: 'center' }}>
              <div className="brand-name">FinancePro</div>
              {effectiveRole === 'auditor' && (
                <span className="pill-meta" style={{ fontSize: 9, padding: '1px 6px' }}>
                  {lang === 'ta' ? 'படிக்க மட்டும்' : 'Read-Only'}
                </span>
              )}
            </div>
            <div className="brand-sub tamil-text">
              {navRole === 'super_admin'
                ? 'Platform Console • Atriowings Technologies'
                : (organization?.name || t.brandSub)}
            </div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          <div className="nav-group-label">
            {navRole === 'super_admin'
              ? (lang === 'ta' ? 'தளம்' : 'Platform')
              : navRole === 'auditor'
                ? (lang === 'ta' ? 'தணிக்கை பார்வை' : 'Audit View')
                : operatingMode === 'solo'
                  ? (lang === 'ta' ? 'கடன் செயல்பாடு' : 'Lending')
                  : (lang === 'ta' ? 'செயல்பாடுகள்' : 'Operations')}
          </div>
          {groupedNav.core.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                aria-current={activeTab === item.id ? 'page' : undefined}
              >
                <span className="nav-item-left">
                  <Icon size={16} strokeWidth={1.7} />
                  <span className="tamil-text">{item.label}</span>
                </span>
                {item.badge && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}

          {groupedNav.ops.length > 0 && (
            <>
              <div className="nav-group-label" style={{ marginTop: 8 }}>
                {operatingMode === 'solo'
                  ? lang === 'ta' ? 'அமைப்புகள்' : 'System'
                  : lang === 'ta' ? 'நிர்வாகம் & அறிக்கை' : 'Governance'}
              </div>
              {groupedNav.ops.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    aria-current={activeTab === item.id ? 'page' : undefined}
                  >
                    <span className="nav-item-left">
                      <Icon size={16} strokeWidth={1.7} />
                      <span className="tamil-text">{item.label}</span>
                    </span>
                    {item.badge && <span className="nav-badge">{item.badge}</span>}
                  </button>
                );
              })}
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-row">
            <span className="sidebar-footer-meta">
              <Database size={13} />
              <span>{dbEngine.includes('pg-mem') ? 'PostgreSQL (Mem)' : 'PostgreSQL'}</span>
            </span>
            {effectiveRole !== 'super_admin' && (
              <span className="pill-meta pill-meta-primary" style={{ textTransform: 'uppercase', fontSize: 10 }}>
                {operatingMode}
              </span>
            )}
          </div>
          {effectiveRole === 'super_admin' ? (
            <>
              <div className="sidebar-user-name">Platform Super Admin</div>
              <div className="sidebar-user-meta">Atriowings Technologies</div>
            </>
          ) : (
            <>
              <div className="sidebar-user-name">{user.name}</div>
              <div className="sidebar-user-meta">
                {effectiveRole === 'business_owner'
                  ? `${user.name} • Business Owner`
                  : effectiveRole === 'auditor'
                    ? `${user.name} • Internal Auditor`
                    : `${user.name}${user.branch_name ? ` • ${user.branch_name}` : ''}`}
              </div>
            </>
          )}
          <button className="btn btn-sm btn-secondary btn-block" onClick={handleSignOut}>
            <LogOut size={14} />
            {t.actions.signOut}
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
              controlsId="primary-sidebar"
              label={lang === 'ta' ? 'வழிசெலுத்தலைத் திற' : 'Open navigation'}
              openLabel={lang === 'ta' ? 'வழிசெலுத்தலை மூடு' : 'Close navigation'}
            />
            <div className="topbar-title tamil-text">{activeNavLabel}</div>
          </div>

          <div className="topbar-right">
            {effectiveRole === 'auditor' && (
              <span className="pill-meta hide-mobile" style={{ fontSize: 11 }}>
                <Shield size={12} />
                {lang === 'ta' ? 'படிக்க மட்டும் தணிக்கை' : 'Read-Only Audit Mode'}
              </span>
            )}
            <div className="topbar-utility-group">
              {/* Notifications */}
              <div className="dropdown-wrap" ref={notifRef}>
                <button
                  type="button"
                  className="icon-btn topbar-control"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifications"
                >
                  <Bell size={16} strokeWidth={1.75} />
                  {notifications.length > 0 && <span className="icon-btn-dot" />}
                </button>
                {notifOpen && (
                  <div className="dropdown-menu" style={{ minWidth: 280 }}>
                    <div className="dropdown-header">
                      {lang === 'ta' ? 'அறிவிப்புகள்' : 'Notifications'}
                    </div>
                    {notifications.length === 0 && (
                      <div className="dropdown-item" style={{ cursor: 'default', color: 'var(--text-muted)' }}>
                        {lang === 'ta' ? 'புதிய அறிவிப்புகள் இல்லை' : 'All clear — no alerts'}
                      </div>
                    )}
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="dropdown-item"
                        style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2, cursor: 'default' }}
                      >
                        <div className="row row-gap-2">
                          <span
                            className="chart-legend-dot"
                            style={{
                              background:
                                n.tone === 'danger'
                                  ? 'var(--danger)'
                                  : n.tone === 'warning'
                                    ? 'var(--warning)'
                                    : 'var(--primary)',
                            }}
                          />
                          <span className="font-semibold text-sm tamil-text">{n.title}</span>
                        </div>
                        <span className="text-sm" style={{ color: 'var(--text-muted)', paddingLeft: 17 }}>
                          {n.desc}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Desktop Theme toggle (hidden on mobile; inside Profile menu) */}
              <ThemeToggle className="hide-mobile topbar-control" />

              {/* Language toggle (EN | த on mobile, EN | தமிழ் on desktop) */}
              <div className="lang-toggle topbar-lang">
                <button
                  className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                  onClick={() => setLang('en')}
                >
                  EN
                </button>
                <button
                  className={`lang-btn tamil-text ${lang === 'ta' ? 'active' : ''}`}
                  onClick={() => setLang('ta')}
                  aria-label="தமிழ்"
                >
                  <span className="hide-mobile">தமிழ்</span>
                  <span className="show-mobile">த</span>
                </button>
              </div>
            </div>

            <span className="topbar-divider hide-mobile" aria-hidden="true" />

            {/* Profile menu */}
            <div className="dropdown-wrap" ref={profileRef}>
              <button
                type="button"
                className="profile-chip topbar-profile"
                onClick={() => setProfileOpen((o) => !o)}
                aria-label="Account menu"
                title={user.name}
              >
                <Avatar name={user.name} />
              </button>
              {profileOpen && (
                <div className="dropdown-menu" style={{ minWidth: 240 }}>
                  <div className="dropdown-header">{lang === 'ta' ? 'கணக்கு' : 'Account'}</div>
                  <div className="dropdown-item" style={{ cursor: 'default', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                    <span className="font-semibold text-md">{user.name}</span>
                    <span className="text-sm" style={{ color: 'var(--text-muted)' }}>{user.email || ''}</span>
                  </div>
                  <div className="dropdown-divider" />
                  <div className="dropdown-item" style={{ cursor: 'default' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{lang === 'ta' ? 'பங்கு' : 'Role'}</span>
                    <span className="grow" />
                    <span className="pill-meta pill-meta-primary">{user.role}</span>
                  </div>
                  {operatingMode !== 'solo' && user.branch_name && (
                    <div className="dropdown-item" style={{ cursor: 'default' }}>
                      <span style={{ color: 'var(--text-muted)' }}>{lang === 'ta' ? 'கிளை' : 'Branch'}</span>
                      <span className="grow" />
                      <span className="pill-meta">{user.branch_name}</span>
                    </div>
                  )}
                  <div className="dropdown-item" style={{ cursor: 'default' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{lang === 'ta' ? 'வரம்பு' : 'Scope'}</span>
                    <span className="grow" />
                    <span className="pill-meta" style={{ textTransform: 'uppercase' }}>{recordScope}</span>
                  </div>
                  <div className="dropdown-divider" />
                  <div className="menu-label">{lang === 'ta' ? 'தீம்' : 'Theme'}</div>
                  <div className="theme-segmented" role="group" aria-label="Theme selection">
                    <button
                      type="button"
                      className={`theme-seg-btn ${theme === 'light' ? 'active' : ''}`}
                      onClick={() => setTheme('light')}
                    >
                      <Sun size={13} />
                      <span>{lang === 'ta' ? 'ஒளி' : 'Light'}</span>
                    </button>
                    <button
                      type="button"
                      className={`theme-seg-btn ${theme === 'dark' ? 'active' : ''}`}
                      onClick={() => setTheme('dark')}
                    >
                      <Moon size={13} />
                      <span>{lang === 'ta' ? 'இருள்' : 'Dark'}</span>
                    </button>
                    <button
                      type="button"
                      className={`theme-seg-btn ${theme === 'system' ? 'active' : ''}`}
                      onClick={() => setTheme('system')}
                    >
                      <Monitor size={13} />
                      <span>{lang === 'ta' ? 'கணினி' : 'System'}</span>
                    </button>
                  </div>
                  {can('settings', 'view') && (
                    <>
                      <div className="dropdown-divider" />
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => {
                          setProfileOpen(false);
                          setActiveTab('settings');
                        }}
                      >
                        <Settings size={14} />
                        {lang === 'ta' ? 'கணக்கு அமைப்புகள்' : 'Account Settings'}
                      </button>
                    </>
                  )}
                  <div className="dropdown-divider" />
                  <button className="dropdown-item" onClick={handleSignOut} style={{ color: 'var(--danger)' }}>
                    <LogOut size={14} />
                    {t.actions.signOut}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="workspace">
          {supportNotice && !isManagingTenant && (
            <div
              className="alert alert-danger row row-between row-gap-2"
              style={{ marginBottom: 14 }}
            >
              <div className="row row-gap-2">
                <ShieldAlert size={16} />
                <span>{supportNotice}</span>
              </div>
              <button type="button" className="btn btn-xs btn-secondary" onClick={clearSupportNotice}>
                <X size={13} />
              </button>
            </div>
          )}
          {isManagingTenant && (
            <div
              className="row row-between row-wrap row-gap-2"
              style={{
                padding: '8px 14px',
                marginBottom: 14,
                borderRadius: 'var(--radius)',
                background: 'var(--primary-tint)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="row row-gap-2 text-sm row-wrap">
                <Building2 size={15} style={{ color: 'var(--primary)' }} />
                <strong style={{ color: 'var(--accent-highlight)' }}>
                  Support Access: {activeManagedOrg.name} (
                  {activeManagedOrg.scope === 'full_support'
                    ? (lang === 'ta' ? 'முழு ஆதரவு' : 'Full Support')
                    : (lang === 'ta' ? 'படிக்க மட்டும்' : 'Read-Only')}
                  )
                  {supportRemainingSec !== null && (
                    <>
                      {' • '}
                      {lang === 'ta' ? 'முடியும் நேரம்' : 'Expires in'}{' '}
                      <span className="tabular">
                        {String(Math.floor(supportRemainingSec / 60)).padStart(2, '0')}:
                        {String(supportRemainingSec % 60).padStart(2, '0')}
                      </span>
                    </>
                  )}
                </strong>
              </div>
              <button
                type="button"
                className="btn btn-xs btn-secondary"
                onClick={async () => {
                  await exitManagedOrg();
                  setActiveTab('organizations');
                }}
              >
                {lang === 'ta' ? 'ரத்து செய் & வெளியேறு' : 'Revoke & Exit'}
              </button>
            </div>
          )}
          <PageTransition pageKey={activeTab} direction={navDirection}>
            {activeTab === 'dashboard' && (
              <RequirePermission module="dashboard" action="view" lang={lang}>
                <DashboardView
                  data={dashboardData}
                  lang={lang}
                  onNavigate={setActiveTab}
                  onOpenQuickReminder={handleOpenQuickReminder}
                  onOpenCreateLoan={() => setShowCreateLoan(true)}
                  onOpenRecordPayment={() => handleOpenRecordPayment(null)}
                  onOpenAddCustomer={() => setShowAddCustomer(true)}
                />
              </RequirePermission>
            )}
            {activeTab === 'loans' && (
              <RequirePermission module="loans" action="view" lang={lang}>
                <LoansView
                  lang={lang}
                  refreshKey={refreshKey}
                  onOpenCreateLoan={() => setShowCreateLoan(true)}
                  onOpenRecordPayment={handleOpenRecordPayment}
                  onOpenQuickReminder={handleOpenQuickReminder}
                />
              </RequirePermission>
            )}
            {activeTab === 'customers' && (
              <RequirePermission module="customers" action="view" lang={lang}>
                <CustomersView
                  lang={lang}
                  refreshKey={refreshKey}
                  onOpenAddCustomer={() => setShowAddCustomer(true)}
                />
              </RequirePermission>
            )}
            {activeTab === 'payments' && (
              <RequirePermission module="payments" action="view" lang={lang}>
                <PaymentsView
                  lang={lang}
                  refreshKey={refreshKey}
                  onOpenRecordPayment={() => handleOpenRecordPayment(null)}
                  onDataChanged={triggerRefresh}
                />
              </RequirePermission>
            )}
            {activeTab === 'cashbook' && (
              <RequirePermission module="payments" action="view" lang={lang}>
                <CashbookView
                  lang={lang}
                  refreshKey={refreshKey}
                  onDataChanged={triggerRefresh}
                />
              </RequirePermission>
            )}
            {activeTab === 'communications' && (
              <RequirePermission module="communications" action="view" lang={lang}>
                <CommHubView
                  lang={lang}
                  preselectedLoanId={commLoanId}
                  preselectedTone={commTone}
                  refreshKey={refreshKey}
                  onDataChanged={triggerRefresh}
                />
              </RequirePermission>
            )}
            {activeTab === 'calculator' && (
              <RequirePermission module="loans" action="view" checkModule={false} lang={lang}>
                <CalculatorView lang={lang} />
              </RequirePermission>
            )}
            {activeTab === 'reports' && (
              <RequirePermission module="reports" action="view" lang={lang}>
                <ReportsView lang={lang} refreshKey={refreshKey} />
              </RequirePermission>
            )}
            {activeTab === 'platform_dashboard' && effectiveRole === 'super_admin' && !isManagingTenant && (
              <PlatformDashboardView
                lang={lang}
                onNavigateOrganizations={() => setActiveTab('organizations')}
                onOpenCreateOrganization={() => {
                  setOpenCreateOrgTick((n) => n + 1);
                  setActiveTab('organizations');
                }}
              />
            )}
            {activeTab === 'organizations' && effectiveRole === 'super_admin' && !isManagingTenant && (
              <OrganizationsView
                lang={lang}
                openCreateTrigger={openCreateOrgTick}
                onEnterWorkspace={() => setActiveTab('dashboard')}
              />
            )}
            {activeTab === 'branches' && (
              <RequirePermission module="dashboard" action="view" checkModule={false} lang={lang}>
                <WorkspaceSettingsView lang={lang} section="branches" />
              </RequirePermission>
            )}
            {activeTab === 'audit' && (
              <RequirePermission module="audit" action="view" checkModule={effectiveRole !== 'super_admin'} lang={lang}>
                <AuditLogsView lang={lang} />
              </RequirePermission>
            )}
            {activeTab === 'settings' && (
              effectiveRole === 'super_admin' && !isManagingTenant ? (
                <PlatformSystemSettingsView lang={lang} dbEngine={dbEngine} />
              ) : (
                <RequirePermission module="settings" action="view" lang={lang}>
                  <WorkspaceSettingsView lang={lang} section="settings" />
                </RequirePermission>
              )
            )}
          </PageTransition>
        </main>
      </div>

      {showAddCustomer && can('customers', 'create') && (
        <AddCustomerModal
          lang={lang}
          onClose={() => setShowAddCustomer(false)}
          onCreated={triggerRefresh}
        />
      )}

      {showCreateLoan && can('loans', 'create') && (
        <CreateLoanModal
          lang={lang}
          onClose={() => setShowCreateLoan(false)}
          onCreated={triggerRefresh}
        />
      )}

      {showRecordPayment && can('payments', 'create') && (
        <RecordPaymentModal
          lang={lang}
          preselectedLoanId={paymentModalLoanId}
          onClose={() => setShowRecordPayment(false)}
          onRecorded={triggerRefresh}
        />
      )}

      {/* Mobile Floating Quick Action Button (FAB) */}
      {fabActions.length > 0 && (
        <div className="mobile-fab-wrap" ref={fabRef}>
          {fabOpen && (
            <div className="fab-menu" role="menu">
              <div className="dropdown-header">{lang === 'ta' ? 'விரைவு செயல்' : 'Quick Action'}</div>
              {fabActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    className="dropdown-item"
                    onClick={act.onClick}
                  >
                    <Icon size={15} strokeWidth={1.7} />
                    {act.label}
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            className={`fab-btn ${fabOpen ? 'open' : ''}`}
            onClick={() => setFabOpen((o) => !o)}
            aria-label={lang === 'ta' ? 'விரைவு செயல்' : 'Quick Action'}
            aria-expanded={fabOpen}
          >
            {fabOpen ? <X size={22} strokeWidth={2} /> : <Plus size={22} strokeWidth={2.2} />}
          </button>
        </div>
      )}
    </div>
  );
}
