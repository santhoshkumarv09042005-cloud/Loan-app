import React from 'react';
import { Building2, ShieldCheck, Database, KeyRound, CheckCircle2 } from 'lucide-react';

export default function PlatformSystemSettingsView({ lang = 'en', dbEngine = 'PostgreSQL' }) {
  return (
    <div className="stack stack-gap-4">
      {/* 1. Platform Identity */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title tamil-text">
              <Building2 size={18} style={{ color: 'var(--primary)' }} />
              {lang === 'ta' ? 'தள அடையாளம்' : 'Platform Identity'}
            </h2>
            <p className="card-subtitle tamil-text">
              {lang === 'ta'
                ? 'FinancePro தள இயக்க விவரங்கள்'
                : 'Core product and platform operator metadata'}
            </p>
          </div>
        </div>
        <div className="grid-12" style={{ gap: 14 }}>
          <div className="col-4 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'தயாரிப்பு பெயர்' : 'Product Name'}</span>
            <span className="stat-tile-value" style={{ fontSize: 18 }}>FinancePro</span>
          </div>
          <div className="col-4 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'இயக்கும் நிறுவனம்' : 'Platform Operator'}</span>
            <span className="stat-tile-value" style={{ fontSize: 18 }}>Atriowings Technologies</span>
          </div>
          <div className="col-4 stat-tile">
            <span className="stat-tile-label">{lang === 'ta' ? 'இயல்புநிலை நாணயம்' : 'Default Currency'}</span>
            <span className="stat-tile-value" style={{ fontSize: 18 }}>INR (₹)</span>
          </div>
        </div>
      </div>

      {/* 2. Default Tenant Policies */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title tamil-text">
              <ShieldCheck size={18} style={{ color: 'var(--primary)' }} />
              {lang === 'ta' ? 'இயல்புநிலை நிறுவனக் கொள்கைகள்' : 'Default Tenant Policies'}
            </h2>
            <p className="card-subtitle tamil-text">
              {lang === 'ta'
                ? 'புதிய நிறுவனங்களுக்கான பாதுகாப்பு மற்றும் தணிக்கை விதிகள்'
                : 'Baseline security, password, and audit policies enforced across tenants'}
            </p>
          </div>
        </div>
        <div className="stack stack-gap-3">
          <div className="list-item row row-between row-wrap row-gap-2">
            <span className="text-sm font-medium">{lang === 'ta' ? 'புதிய நிறுவன இயல்புநிலை இயக்க முறை' : 'Default Operating Mode for New Orgs'}</span>
            <span className="pill-meta pill-meta-primary">MEDIUM</span>
          </div>
          <div className="list-item row row-between row-wrap row-gap-2">
            <span className="text-sm font-medium">{lang === 'ta' ? 'குறைந்தபட்ச கடவுச்சொல் நீளம்' : 'Minimum Password Length'}</span>
            <span className="pill-meta">6 chars (Staff) • 8 chars (Customer Portal)</span>
          </div>
          <div className="list-item row row-between row-wrap row-gap-2">
            <span className="text-sm font-medium">{lang === 'ta' ? 'கட்டாய தணிக்கை காரணம்' : 'Mandatory Audit Reason Length'}</span>
            <span className="pill-meta">5 characters minimum</span>
          </div>
          <div className="list-item row row-between row-wrap row-gap-2">
            <span className="text-sm font-medium">{lang === 'ta' ? 'வாடிக்கையாளர் போர்ட்டல் முறை' : 'Customer Portal Default'}</span>
            <span className="pill-meta">Staff-Provisioned (Phone + Temp Password)</span>
          </div>
        </div>
      </div>

      {/* 3. Security & Integrations Status */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title tamil-text">
              <Database size={18} style={{ color: 'var(--primary)' }} />
              {lang === 'ta' ? 'பாதுகாப்பு & ஒருங்கிணைப்பு நிலை' : 'Security & Integrations Status'}
            </h2>
          </div>
        </div>
        <div className="grid-12" style={{ gap: 12 }}>
          <div className="col-6 list-item row row-between">
            <div className="row row-gap-2">
              <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />
              <div>
                <div className="font-semibold text-sm">Database Engine</div>
                <div className="cell-sub">{dbEngine}</div>
              </div>
            </div>
            <span className="badge badge-dot badge-active">Connected</span>
          </div>
          <div className="col-6 list-item row row-between">
            <div className="row row-gap-2">
              <KeyRound size={16} style={{ color: 'var(--text-muted)' }} />
              <div>
                <div className="font-semibold text-sm">OTP / SMS Gateway</div>
                <div className="cell-sub">Phone + OTP self-service login</div>
              </div>
            </div>
            <span className="pill-meta">Coming Soon</span>
          </div>
        </div>
      </div>
    </div>
  );
}
