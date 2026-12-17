import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { apiFetch, setToken } from '../api/client';
import { ThemeToggle } from '../context/ThemeContext';

export default function AuthScreen({ onAuthenticated, lang, setLang }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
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
            margin: '4px 0 22px',
            fontSize: 13,
            color: 'var(--text-muted)',
          }}
        >
          {lang === 'ta' ? 'FinancePro-வில் உள்நுழையவும்' : 'Sign in to FinancePro'}
        </p>

        {error && (
          <div className="alert alert-danger" style={{ marginBottom: 16 }}>
            <ShieldAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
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
          {lang === 'ta'
            ? 'அணுகல் வேண்டுமா? உங்கள் நிர்வாகியைத் தொடர்பு கொள்ளவும்.'
            : 'Need access? Contact your administrator.'}
        </p>
      </div>
    </div>
  );
}
