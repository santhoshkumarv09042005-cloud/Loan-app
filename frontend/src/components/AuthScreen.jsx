import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, IndianRupee, FileSpreadsheet, Users, CheckCircle2 } from 'lucide-react';
import { apiFetch, setToken } from '../api/client';
import { ThemeToggle } from '../context/ThemeContext';

const FEATURES = [
  { icon: IndianRupee, en: 'Principal & Interest split tracking', ta: 'அசல் & வட்டி பிரிப்பு கண்காணிப்பு' },
  { icon: FileSpreadsheet, en: 'Bilingual EN / தமிழ் reminders', ta: 'இருமொழி நினைவூட்டல்கள்' },
  { icon: Users, en: 'Borrower 360° ledger & KYC', ta: 'வாடிக்கையாளர் 360° பதிவேடு' },
];

export default function AuthScreen({ onAuthenticated, lang, setLang }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('admin@financepro.in');
  const [password, setPassword] = useState('Finance@123');
  const [branchName, setBranchName] = useState('Chennai Main Branch');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, branch_name: branchName };
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setToken(data.token);
      onAuthenticated(data.user, data.dbEngine);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      {/* Brand aside */}
      <aside className="auth-aside">
        <div className="auth-aside-content row row-gap-2">
          <div className="brand-mark" style={{ width: 36, height: 36, fontSize: 14 }}>FP</div>
          <div>
            <div className="font-semibold text-lg" style={{ letterSpacing: '-0.01em' }}>FinancePro</div>
            <div className="muted tamil-text text-sm">{lang === 'ta' ? 'நிறுவன கடன் மேலாண்மை' : 'Loan Business OS'}</div>
          </div>
        </div>

        <div className="auth-aside-content stack stack-gap-5">
          <div className="stack stack-gap-3">
            <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.4rem)', lineHeight: 1.15, letterSpacing: '-0.03em', maxWidth: 420 }}>
              {lang === 'ta'
                ? 'நிதி மேலாண்மைக்கான நவீன தளம்'
                : 'A modern operating system for loan management.'}
            </h2>
            <p className="muted tamil-text" style={{ maxWidth: 420 }}>
              {lang === 'ta'
                ? 'கடன்கள், வசூல், வாடிக்கையாளர்கள் மற்றும் தணிக்கை — ஒரே இடத்தில்.'
                : 'Loans, collections, customers, and audit governance — in one premium workspace.'}
            </p>
          </div>

          <div className="stack stack-gap-3">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className="row row-gap-3">
                  <div className="kpi-icon" style={{ width: 30, height: 30 }}>
                    <Icon size={15} strokeWidth={1.8} />
                  </div>
                  <span className="tamil-text text-md">{lang === 'ta' ? f.ta : f.en}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="auth-aside-content muted text-sm">
          {lang === 'ta' ? '© 2026 FinancePro. அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.' : '© 2026 FinancePro. All rights reserved.'}
        </div>
      </aside>

      {/* Form area */}
      <main className="auth-main">
        <div className="auth-card card">
          <div className="row row-between" style={{ marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid var(--border-inner)' }}>
            <div className="row row-gap-2">
              <div className="brand-mark">FP</div>
              <div>
                <div className="font-semibold text-lg" style={{ letterSpacing: '-0.01em' }}>FinancePro</div>
                <div className="muted tamil-text text-sm">
                  {lang === 'ta' ? 'நிறுவன கடன் மேலாண்மை' : 'Loan Business OS'}
                </div>
              </div>
            </div>
            <div className="row row-gap-2">
              <ThemeToggle />
              <div className="lang-toggle">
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
                  தமிழ்
                </button>
              </div>
            </div>
          </div>

          <h2 className="text-xl font-semibold">
            {mode === 'login'
              ? lang === 'ta' ? 'உங்கள் கணக்கில் உள்நுழையவும்' : 'Sign in to FinancePro'
              : lang === 'ta' ? 'புதிய மேலாளர் கணக்கு' : 'Create Manager Account'}
          </h2>
          <p className="muted tamil-text text-sm" style={{ margin: '4px 0 20px' }}>
            {lang === 'ta'
              ? 'தமிழ் மற்றும் ஆங்கிலத்தில் கடன், வசூல் மற்றும் வாடிக்கையாளர் தொடர்பு மேலாண்மை.'
              : 'Bilingual (English & Tamil) loan ledger, collections & borrower communication.'}
          </p>

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 16 }}>
              <ShieldCheck size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label className="form-label">{lang === 'ta' ? 'முழு பெயர்' : 'Full Name'}</label>
                  <input
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Arjun Kumar"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{lang === 'ta' ? 'கிளை பெயர்' : 'Branch Name'}</label>
                  <input
                    className="input"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label">{lang === 'ta' ? 'மின்னஞ்சல்' : 'Email Address'}</label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">{lang === 'ta' ? 'கடவுச்சொல்' : 'Password'}</label>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              style={{ marginTop: 8 }}
              disabled={loading}
            >
              {loading
                ? (lang === 'ta' ? 'உள்நுழைகிறது...' : 'Signing in...')
                : mode === 'login'
                  ? (lang === 'ta' ? 'உள்நுழை' : 'Sign In')
                  : (lang === 'ta' ? 'கணக்கு உருவாக்கு' : 'Create Account')}
              <ArrowRight size={16} />
            </button>
          </form>

          <div className="callout" style={{ marginTop: 18, fontSize: 12 }}>
            <div className="row row-gap-2">
              <ShieldCheck size={16} style={{ flexShrink: 0, color: 'var(--primary)' }} />
              <span>
                {lang === 'ta' ? 'டெமோ நற்சான்றிதழ் நிரப்பப்பட்டது: ' : 'Demo Credentials pre-filled: '}
                <strong>admin@financepro.in</strong> / <strong>Finance@123</strong>
              </span>
            </div>
          </div>

          <div className="text-center text-sm" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            >
              {mode === 'login'
                ? (lang === 'ta' ? 'புதிய கிளை கணக்கு வேண்டுமா? பதிவு செய்' : 'Need a new branch account? Register')
                : (lang === 'ta' ? 'ஏற்கனவே கணக்கு உள்ளதா? உள்நுழை' : 'Already have an account? Sign In')}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
