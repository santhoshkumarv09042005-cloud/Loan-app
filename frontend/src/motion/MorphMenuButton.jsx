import React from 'react';

export default function MorphMenuButton({
  open,
  onClick,
  controlsId,
  label,
  openLabel,
  className = 'mobile-menu-btn',
}) {
  return (
    <button
      type="button"
      className={`morph-menu-btn ${className}`.trim()}
      onClick={onClick}
      aria-label={open ? openLabel : label}
      aria-expanded={open}
      aria-controls={controlsId}
    >
      <span className="morph-bars" aria-hidden="true">
        <span className="morph-bar" />
        <span className="morph-bar" />
        <span className="morph-bar" />
      </span>
    </button>
  );
}
