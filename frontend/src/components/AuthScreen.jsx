import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { apiFetch, setToken } from '../api/client';
import { ThemeToggle } from '../context/ThemeContext';

export default function AuthScreen({ onAuthenticated, onCustomerAuthenticated, lang, setLang }) {
  const [loginMode, setLoginMode] = useState('staff'); // 'staff' | 'customer'
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (loginMode === 'customer') {
        const res = await fetch('/api/customer-auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Login failed');
        onCustomerAuthenticated?.(data);
        return;
      }
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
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
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-main)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        position: 'relative',
      }}
    >
      {/* Top-right floating Language & Theme controls */}
      <div
        style={{
          position: 'fixed',
          top: 20,
          right: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          zIndex: 10,
        }}
      >
        <button
          type="button"
          className="btn btn-secondary btn-sm tamil-text"
          style={{ borderRadius: 'var(--radius-full)', padding: '0 14px', height: 34 }}
          onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
        >
          {lang === 'en' ? 'EN / தமிழ்' : 'தமிழ் / EN'}
        </button>
        <ThemeToggle className="theme-toggle-round" />
      </div>

      {/* Centered Login Card */}
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 380,
          padding: '32px 28px',
          borderRadius: 20,
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.06)',
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            background: 'var(--primary)',
            color: 'var(--on-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            fontSize: 14,
            marginBottom: 20,
          }}
        >
          FP
        </div>

        <h1
          className="tamil-text"
          style={{
            margin: 0,
            fontSize: 22,
            fontWeight: 700,
            color: 'var(--text-primary)',
            letterSpacing: '-0.02em',
          }}
        >
          {lang === 'ta' ? 'உங்களை வரவேற்கிறோம்' : 'Welcome back'}
        </h1>
        <p
          className="tamil-text"
          style={{
            margin: '4px 0 16px',
            fontSize: 13,
            color: 'var(--text-muted)',
          }}
        >
          {loginMode === 'customer'
            ? (lang === 'ta' ? 'வாடிக்கையாளர் போர்ட்டல் உள்நுழைவு' : 'Sign in to Customer Portal')
            : (lang === 'ta' ? 'FinancePro-வில் உள்நுழையவும்' : 'Sign in to FinancePro')}
        </p>

        {/* Staff vs Customer Portal Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 4,
            padding: 4,
            borderRadius: 'var(--radius)',
            background: 'var(--bg-chip)',
            marginBottom: 18,
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${loginMode === 'staff' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ height: 34, borderRadius: 'var(--radius-sm)' }}
            onClick={() => {
              setLoginMode('staff');
              setError('');
            }}
          >
            {lang === 'ta' ? 'பணியாளர்' : 'Staff Login'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${loginMode === 'customer' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ height: 34, borderRadius: 'var(--radius-sm)' }}
            onClick={() => {
              setLoginMode('customer');
              setError('');
            }}
          >
            {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer Portal'}
          </button>
        </div>

        {error && (
          <div className="alert alert-danger" style={{ marginBottom: 16 }}>
            <ShieldAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {loginMode === 'staff' ? (
            <div className="form-group">
              <label className="form-label tamil-text">
                {lang === 'ta' ? 'மின்னஞ்சல்' : 'Email'}
              </label>
              <input
                type="email"
                className="input"
                style={{ borderRadius: 10, height: 42 }}
                placeholder="you@company.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label tamil-text">
                {lang === 'ta' ? 'மொபைல் எண் (10 இலக்கங்கள்)' : 'Mobile Number (10 digits)'}
              </label>
              <input
                type="tel"
                className="input"
                style={{ borderRadius: 10, height: 42 }}
                placeholder="98400 12345"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          )}

          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="form-label tamil-text">
              {lang === 'ta' ? 'கடவுச்சொல்' : 'Password'}
            </label>
            <input
              type="password"
              className="input"
              style={{ borderRadius: 10, height: 42 }}
              placeholder={lang === 'ta' ? 'கடவுச்சொல்லை உள்ளிடவும்' : 'Enter password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block tamil-text"
            style={{
              height: 44,
              borderRadius: 'var(--radius-full)',
              fontSize: 14,
              fontWeight: 600,
            }}
            disabled={loading}
          >
            {loading
              ? lang === 'ta' ? 'உள்நுழைகிறது...' : 'Signing in...'
              : lang === 'ta' ? 'உள்நுழை' : 'Sign in'}
          </button>
        </form>

        <p
          className="tamil-text"
          style={{
            margin: '16px 0 0',
            fontSize: 12,
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}
        >
          {loginMode === 'customer'
            ? (lang === 'ta'
                ? 'தற்காலிக கடவுச்சொல் இல்லையா? உங்கள் கிளை அதிகாரியைத் தொடர்பு கொள்ளவும்.'
                : 'Need portal credentials? Ask your branch officer to enable Customer Portal access.')
            : (lang === 'ta'
                ? 'அணுகல் வேண்டுமா? உங்கள் நிர்வாகியைத் தொடர்பு கொள்ளவும்.'
                : 'Need access? Contact your administrator.')}
        </p>
        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--border-inner)',
            textAlign: 'center',
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          {lang === 'ta'
            ? 'Atriowings Technologies வழங்கும் சேவை'
            : 'Powered by Atriowings Technologies'}
        </div>
      </div>
    </div>
  );
}
