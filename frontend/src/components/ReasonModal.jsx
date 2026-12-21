import ModalPortal from './ModalPortal';
import React, { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';

const PRESETS = {
  en: ['Duplicate / Test record', 'Staff resigned', 'Account inactive', 'Other'],
  ta: ['நகல் / சோதனை பதிவு', 'பணியாளர் விலகினார்', 'செயலற்ற கணக்கு', 'மற்றவை'],
};

export default function ReasonModal({
  lang = 'en',
  title,
  subtitle,
  description,
  confirmLabel,
  confirmTone = 'btn-danger',
  busy = false,
  error = '',
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const isValid = trimmed.length >= 5;

  function handleSubmit(e) {
    e.preventDefault();
    if (!isValid || busy) return;
    onConfirm(trimmed);
  }

  return (
    <ModalPortal>
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title tamil-text">{title}</h2>
            {subtitle && <div className="modal-subtitle">{subtitle}</div>}
          </div>
          <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {description && (
            <p className="text-sm muted tamil-text" style={{ marginBottom: 12 }}>
              {description}
            </p>
          )}

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 12 }}>
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="row row-wrap" style={{ gap: 6, marginBottom: 10 }}>
            {(PRESETS[lang] || PRESETS.en).map((preset) => (
              <button
                key={preset}
                type="button"
                className="chip"
                style={{
                  cursor: 'pointer',
                  border: reason === preset ? '1px solid var(--primary)' : '1px solid var(--border)',
                }}
                onClick={() => setReason(preset === 'Other' || preset === 'மற்றவை' ? '' : preset)}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="form-group" style={{ marginBottom: 14 }}>
            <label className="form-label tamil-text">
              {lang === 'ta' ? 'காரணம் * (குறைந்தது 5 எழுத்துகள்)' : 'Reason * (minimum 5 characters)'}
            </label>
            <input
              className="input"
              required
              minLength={5}
              placeholder={lang === 'ta' ? 'காரணத்தை உள்ளிடவும்...' : 'Enter clear audit reason...'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
              {lang === 'ta' ? 'ரத்து' : 'Cancel'}
            </button>
            <button type="submit" className={`btn ${confirmTone}`} disabled={!isValid || busy}>
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
}
