import React from 'react';

export default function ExpandingActionButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  className = '',
  title,
}) {
  return (
    <span className="expand-action-slot">
      <button
        type="button"
        className={`expand-action ${className}`.trim()}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        title={title || label}
      >
        <Icon size={19} strokeWidth={2.2} aria-hidden="true" />
        <span className="expand-action-label" aria-hidden="true">
          <span>{label}</span>
        </span>
      </button>
    </span>
  );
}
