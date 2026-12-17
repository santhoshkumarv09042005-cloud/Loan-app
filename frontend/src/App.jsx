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
  Menu,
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
  PanelLeftClose,
  PanelLeftOpen,
  MoreHorizontal,
} from 'lucide-react';
import { apiFetch } from './api/client';
import { translations } from './i18n/translations';
import { useWorkspace, RequirePermission } from './context/WorkspaceContext';
import { ThemeToggle, useTheme } from './context/ThemeContext';
import AuthScreen from './components/AuthScreen';
import DashboardView from './components/DashboardView';
import LoansView from './components/LoansView';
import CustomersView from './components/CustomersView';
import PaymentsView from './components/PaymentsView';
import CommHubView from './components/CommHubView';
import CalculatorView from './components/CalculatorView';
import ReportsView from './components/ReportsView';
import WorkspaceSettingsView from './components/WorkspaceSettingsView';
import AuditLogsView from './components/AuditLogsView';
import CreateLoanModal from './components/CreateLoanModal';
import RecordPaymentModal from './components/RecordPaymentModal';
import { Avatar, Breadcrumb } from './components/ui';

const NAV_ICON_MAP = {
  dashboard: LayoutDashboard,
  loans: FileSpreadsheet,
  customers: Users,
  payments: IndianRupee,
  communications: MessageSquare,
  calculator: Calculator,
  reports: BarChart3,
  branches: Building2,
  audit: Shield,
  settings: Settings,
};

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
    refreshWorkspace,
    clearWorkspace,
  } = useWorkspace();

  const [dbEngine, setDbEngine] = useState('PostgreSQL');
  const [lang, setLang] = useState('en');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  const [showCreateLoan, setShowCreateLoan] = useState(false);
  const [paymentModalLoanId, setPaymentModalLoanId] = useState(null);
  const [showRecordPayment, setShowRecordPayment] = useState(false);

  const [commLoanId, setCommLoanId] = useState(null);
  const [commTone, setCommTone] = useState('polite');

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

  const navItems = useMemo(() => {
    return (navigation || []).map((item) => ({
      id: item.id,
      label: t.nav[item.id] || item.label,
      icon: NAV_ICON_MAP[item.id] || LayoutDashboard,
      badge: item.id === 'loans' && overdueCount > 0 ? overdueCount : null,
    }));
  }, [navigation, t.nav, overdueCount]);

  const groupedNav = useMemo(() => {
    const coreIds = new Set(['dashboard', 'customers', 'loans', 'payments', 'communications', 'calculator']);
    const core = navItems.filter((n) => coreIds.has(n.id));
    const ops = navItems.filter((n) => !coreIds.has(n.id));
    return { core, ops };
  }, [navItems]);

  // If activeTab is no longer in dynamic navigation, fall back to first available tab
  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((n) => n.id === activeTab)) {
      setActiveTab(navItems[0].id);
    }
  }, [navItems, activeTab]);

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

  if (!user) {
    return (
      <AuthScreen
        lang={lang}
        setLang={setLang}
        onAuthenticated={async (_u, engine) => {
          if (engine) setDbEngine(engine);
          await refreshWorkspace();
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar (220px collapsible, no top navbar) */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''} ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">FP</div>
          <div className="brand-text">
            <div className="brand-name">FinancePro</div>
            <div className="brand-sub tamil-text">{organization?.name || t.brandSub}</div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn hide-mobile"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          <div className="nav-group-label">
            {operatingMode === 'solo'
              ? lang === 'ta' ? 'கடன் செயல்பாடு' : 'Lending'
              : lang === 'ta' ? 'செயல்பாடுகள்' : 'Operations'}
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
          <div className="sidebar-footer-row" style={{ width: '100%' }}>
            <ThemeToggle />
            {!sidebarCollapsed && (
              <div className="lang-toggle" style={{ marginLeft: 'auto' }}>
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
                  aria-label="தமிழ்"
                >
                  த
                </button>
              </div>
            )}
          </div>
          <div className="sidebar-user-info">
            <div className="sidebar-footer-row">
              <span className="sidebar-footer-meta">
                <Database size={13} />
                <span>{dbEngine.includes('pg-mem') ? 'PostgreSQL (Mem)' : 'PostgreSQL'}</span>
              </span>
              <span className="chip chip-primary" style={{ textTransform: 'uppercase', fontSize: 10, padding: '2px 7px' }}>
                {operatingMode}
              </span>
            </div>
            <div className="sidebar-user-name" style={{ marginTop: 6 }}>{user.name}</div>
            <div className="sidebar-user-meta">
              {operatingMode !== 'solo' && user.branch_name ? `${user.branch_name} • ` : ''}
              {user.role}
            </div>
          </div>
          <button
            className="btn btn-sm btn-secondary btn-block"
            onClick={handleSignOut}
            title={t.actions.signOut}
            aria-label={t.actions.signOut}
          >
            <LogOut size={14} />
            <span className="sidebar-footer-label">{t.actions.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content (No Top Navbar) */}
      <div className={`main-area ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>

        <main className="workspace">
          {activeTab === 'dashboard' && (
            <RequirePermission module="dashboard" action="view" lang={lang}>
              <DashboardView
                data={dashboardData}
                lang={lang}
                onNavigate={setActiveTab}
                onOpenQuickReminder={handleOpenQuickReminder}
                onOpenCreateLoan={() => setShowCreateLoan(true)}
                onOpenRecordPayment={() => handleOpenRecordPayment(null)}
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
                onCustomerCreated={triggerRefresh}
              />
            </RequirePermission>
          )}
          {activeTab === 'payments' && (
            <RequirePermission module="payments" action="view" lang={lang}>
              <PaymentsView
                lang={lang}
                refreshKey={refreshKey}
                onOpenRecordPayment={() => handleOpenRecordPayment(null)}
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
              <ReportsView lang={lang} />
            </RequirePermission>
          )}
          {activeTab === 'branches' && (
            <RequirePermission module="settings" action="view" checkModule={false} lang={lang}>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">{t.nav.branches}</h2>
                    <div className="card-subtitle">
                      {lang === 'ta'
                        ? 'பல-கிளை மேலாண்மை Phase 2/4 இல் வரும்'
                        : 'Multi-branch management unlocks in Phase 2/4'}
                    </div>
                  </div>
                  <Building2 size={20} style={{ color: 'var(--text-muted)' }} />
                </div>
                <div className="alert alert-info">
                  <Building2 size={18} />
                  <span className="tamil-text">
                    {lang === 'ta'
                      ? `தற்போதைய கிளை: ${user.branch_name} (${operatingMode.toUpperCase()} இயக்க முறை)`
                      : `Active branch: ${user.branch_name} (${operatingMode.toUpperCase()} operating mode). Multi-branch management unlocks in Phase 2/4.`}
                  </span>
                </div>
              </div>
            </RequirePermission>
          )}
          {activeTab === 'audit' && (
            <RequirePermission module="audit" action="view" lang={lang}>
              <AuditLogsView lang={lang} />
            </RequirePermission>
          )}
          {activeTab === 'settings' && (
            <RequirePermission module="settings" action="view" lang={lang}>
              <WorkspaceSettingsView lang={lang} />
            </RequirePermission>
          )}
        </main>
      </div>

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
      {(can('customers', 'create') || can('loans', 'create') || can('payments', 'create')) && (
        <div className="mobile-fab-wrap" ref={fabRef}>
          {fabOpen && (
            <div className="fab-menu" role="menu">
              <div className="dropdown-header">{lang === 'ta' ? 'விரைவு செயல்' : 'Quick Action'}</div>
              {can('customers', 'create') && (
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setFabOpen(false);
                    setActiveTab('customers');
                  }}
                >
                  <UserPlus size={15} strokeWidth={1.7} />
                  {t.actions.addCustomer}
                </button>
              )}
              {can('loans', 'create') && (
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setFabOpen(false);
                    setShowCreateLoan(true);
                  }}
                >
                  <FileSpreadsheet size={15} strokeWidth={1.7} />
                  {t.actions.createLoan}
                </button>
              )}
              {can('payments', 'create') && (
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setFabOpen(false);
                    handleOpenRecordPayment(null);
                  }}
                >
                  <IndianRupee size={15} strokeWidth={1.7} />
                  {t.actions.recordPayment}
                </button>
              )}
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

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-bottom-item ${isActive ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(item.id);
                setSidebarOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={isActive ? 2.1 : 1.7} />
              <span className="tamil-text">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`mobile-bottom-item ${sidebarOpen ? 'active' : ''}`}
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={lang === 'ta' ? 'மேலும்' : 'More'}
        >
          <MoreHorizontal size={18} strokeWidth={1.7} />
          <span className="tamil-text">{lang === 'ta' ? 'மேலும்' : 'More'}</span>
        </button>
      </nav>
    </div>
  );
}
