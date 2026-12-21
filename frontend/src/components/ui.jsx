import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { m } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox } from 'lucide-react';
import { springs } from '../motion/config';
import AnimatedNumber from '../motion/AnimatedNumber';

export { AnimatedNumber };

/* ============================================================================
   FinancePro — Shared UI primitives
   Reusable, stateless building blocks used across every page.
   ============================================================================ */

/* ---------- INR display (whole + faint decimals) ---------- */
export function INR({ amount, className = '', style }) {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const [whole, decimals] = formatted.split('.');
  return (
    <span className={`tabular ${className}`} style={style}>
      ₹{whole}
      <span className="inr-decimals">.{decimals}</span>
    </span>
  );
}

/* ---------- Semantic Money display ---------- */
export function getMoneyTone({ amount, tone, status }) {
  const num = Number(amount || 0);
  if (num === 0 || status === 'closed') return 'muted';
  if (tone) return tone;
  if (status === 'overdue' || status === 'broken') return 'overdue';
  if (status === 'paid' || status === 'fulfilled' || status === 'received') return 'received';
  if (status === 'active' || status === 'upcoming' || status === 'pending' || status === 'partially_paid') {
    return 'outstanding';
  }
  return 'muted';
}

export function Money({
  amount,
  tone,
  status,
  decimals = false,
  prefix = '',
  alignRight = false,
  className = '',
  style,
}) {
  const num = Number(amount || 0);
  const resolvedTone = getMoneyTone({ amount: num, tone, status });
  const toneClass = resolvedTone === 'default' ? '' : `money-${resolvedTone}`;
  const alignClass = alignRight ? 'num-right' : '';

  if (decimals) {
    const formatted = num.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const [whole, dec] = formatted.split('.');
    return (
      <span className={`tabular ${toneClass} ${alignClass} ${className}`.trim()} style={style}>
        {prefix}₹{whole}
        <span className="inr-decimals">.{dec}</span>
      </span>
    );
  }

  return (
    <span className={`tabular ${toneClass} ${alignClass} ${className}`.trim()} style={style}>
      {prefix}₹{num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
    </span>
  );
}

/* ---------- Avatar (initials) ---------- */
export function Avatar({ name = '', size = '', className = '' }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return <span className={`avatar ${size} ${className}`}>{initials || '?'}</span>;
}

/* ---------- Skeleton ---------- */
export function Skeleton({ width = '100%', height = 14, radius, style }) {
  return (
    <div
      className="skeleton"
      style={{ width, height, borderRadius: radius || undefined, ...style }}
    />
  );
}

/* ---------- Empty state ---------- */
export function EmptyState({ icon: Icon = Inbox, title, hint, children }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Icon size={22} />
      </div>
      {title && <div className="font-medium text-md">{title}</div>}
      {hint && <div className="text-sm">{hint}</div>}
      {children}
    </div>
  );
}

/* ---------- Accessible sortable table header ---------- */
export function SortableHeader({ label, column, sort, onSort, alignRight = false, style, className = '' }) {
  const active = sort?.key === column;
  const direction = active ? sort.dir : null;
  const Icon = !active ? ChevronsUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`${alignRight ? 'num-right' : ''} ${className}`.trim()}
      style={style}
    >
      <button
        type="button"
        className="sort-btn"
        onClick={() => onSort(column)}
        style={alignRight ? { justifyContent: 'flex-end' } : undefined}
        title={`Sort by ${label}`}
      >
        {label}
        <Icon size={13} aria-hidden="true" />
      </button>
    </th>
  );
}

/* ---------- Animated monetary displays (aggregate values only) ---------- */
export function AnimatedMoney({
  amount,
  tone,
  status,
  decimals = false,
  className = '',
  animateOnMount = false,
}) {
  const num = Number(amount || 0);
  const resolvedTone = getMoneyTone({ amount: num, tone, status });
  const toneClass = resolvedTone === 'default' ? '' : `money-${resolvedTone}`;
  const format = (v) =>
    Number(v).toLocaleString('en-IN', {
      minimumFractionDigits: decimals ? 2 : 0,
      maximumFractionDigits: decimals ? 2 : 0,
    });
  return (
    <AnimatedNumber
      value={num}
      prefix="₹"
      format={format}
      animateOnMount={animateOnMount}
      className={`${toneClass} ${className}`.trim()}
    />
  );
}

export function AnimatedINR({ amount, className = '', animateOnMount = false, decimals = false }) {
  const format = (v) =>
    Number(v).toLocaleString('en-IN', {
      minimumFractionDigits: decimals ? 2 : 0,
      maximumFractionDigits: decimals ? 2 : 0,
    });
  return (
    <AnimatedNumber
      value={Number(amount || 0)}
      prefix="₹"
      format={format}
      animateOnMount={animateOnMount}
      className={className}
    />
  );
}

/* ---------- Segmented control with a measured sliding indicator ---------- */
export function SegmentedControl({ options = [], value, onChange, size = '', ariaLabel = 'View options' }) {
  const trackRef = useRef(null);
  const buttonRefs = useRef(new Map());
  const [indicator, setIndicator] = useState({ x: 0, width: 0, ready: false });

  const measure = React.useCallback(() => {
    const track = trackRef.current;
    const active = buttonRefs.current.get(value);
    if (!track || !active) return;
    const trackRect = track.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const next = {
      x: activeRect.left - trackRect.left,
      width: activeRect.width,
      ready: true,
    };
    setIndicator((prev) =>
      Math.abs(prev.x - next.x) < 0.25 && Math.abs(prev.width - next.width) < 0.25 && prev.ready === next.ready
        ? prev
        : next
    );
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options.length]);

  useEffect(() => {
    const track = trackRef.current;
    const active = buttonRefs.current.get(value);
    if (!track || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    if (active) observer.observe(active);
    if (document.fonts?.ready) document.fonts.ready.then(measure).catch(() => {});
    return () => observer.disconnect();
  }, [measure, value]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  return (
    <div
      ref={trackRef}
      className={`segmented segmented-animated ${size}`.trim()}
      role="group"
      aria-label={ariaLabel}
    >
      {indicator.ready && (
        <m.span
          aria-hidden="true"
          className="segmented-indicator"
          initial={false}
          animate={{ x: indicator.x, width: indicator.width }}
          transition={springs.indicator}
          style={{ left: 0, top: 3, bottom: 3 }}
        />
      )}
      {options.map((opt) => (
        <button
          key={opt.value}
          ref={(node) => {
            if (node) buttonRefs.current.set(opt.value, node);
            else buttonRefs.current.delete(opt.value);
          }}
          type="button"
          className={`segmented-btn ${value === opt.value ? 'active' : ''}`}
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Search input ---------- */
export function SearchInput({ icon: Icon, value, onChange, placeholder, onSubmit, style, name }) {
  const input = (
    <input
      className="input"
      style={style}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      name={name}
    />
  );
  if (!Icon) return input;
  return (
    <div className="search-input-wrap grow">
      <Icon size={15} />
      {input}
    </div>
  );
}

/* ---------- Pagination ---------- */
export function Pagination({ page, totalPages, total, pageSize, onPageChange }) {
  if (totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  // Build a compact page list with ellipsis
  const pages = [];
  const add = (p) => pages.push(p);
  if (totalPages <= 7) {
    for (let p = 1; p <= totalPages; p++) add(p);
  } else {
    add(1);
    if (page > 3) add('…');
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    for (let p = start; p <= end; p++) add(p);
    if (page < totalPages - 2) add('…');
    add(totalPages);
  }

  return (
    <div className="table-footer">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="pagination">
        <button
          className="page-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={15} />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="page-btn" style={{ cursor: 'default' }}>
              …
            </span>
          ) : (
            <button
              key={p}
              className={`page-btn ${p === page ? 'active' : ''}`}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          )
        )}
        <button
          className="page-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

/* ---------- Breadcrumb ---------- */
export function Breadcrumb({ items = [] }) {
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <React.Fragment key={i}>
            {i > 0 && <ChevronRight size={13} style={{ opacity: 0.6 }} />}
            {last ? (
              <span className="breadcrumb-current">{it.label}</span>
            ) : (
              <a
                href={it.href || '#'}
                onClick={(e) => {
                  if (it.onClick) {
                    e.preventDefault();
                    it.onClick();
                  }
                }}
              >
                {it.label}
              </a>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/* ============================================================================
   CHARTS — lightweight, dependency-free SVG components
   ============================================================================ */

/* ---------- Sparkline ---------- */
export function Sparkline({ data = [], width = 120, height = 32, color = 'var(--primary)' }) {
  if (!data.length) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const stepX = width / Math.max(1, data.length - 1);
  const pts = data.map((d, i) => {
    const x = i * stepX;
    const y = height - 2 - ((d - min) / range) * (height - 4);
    return [x, y];
  });
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${path} L ${width} ${height} L 0 ${height} Z`;
  const gid = `spark-${Math.random().toString(36).slice(2, 8)}`;
  return (
    <svg width={width} height={height} className="chart-area" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={path} className="chart-line" style={{ stroke: color }} />
    </svg>
  );
}

/* ---------- Line / Area chart ---------- */
export function LineChart({
  series = [],
  labels = [],
  height = 220,
  formatValue = (v) => v,
  formatX = (l) => l,
}) {
  // series: [{ name, color, data: [numbers] }]
  const width = 720;
  const padL = 52;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allValues = series.flatMap((s) => s.data);
  if (!allValues.length) return null;
  const max = Math.max(...allValues, 1);
  const min = 0;
  const range = max - min || 1;

  const n = labels.length || series[0]?.data.length || 1;
  const stepX = innerW / Math.max(1, n - 1);
  const xFor = (i) => padL + i * stepX;
  const yFor = (v) => padT + innerH - ((v - min) / range) * innerH;

  // Y grid lines (4 ticks)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + range * t);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-area" preserveAspectRatio="none" role="img">
        <defs>
          <linearGradient id="chart-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => {
          const y = yFor(t);
          return (
            <g key={i}>
              <line className="chart-grid-line" x1={padL} y1={y} x2={width - padR} y2={y} />
              <text className="chart-axis-label" x={padL - 8} y={y + 3} textAnchor="end">
                {formatValue(Math.round(t))}
              </text>
            </g>
          );
        })}
        {series.map((s, si) => {
          const pts = s.data.map((d, i) => `${xFor(i).toFixed(1)} ${yFor(d).toFixed(1)}`);
          const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p}`).join(' ');
          const gid = `lc-${si}-${Math.random().toString(36).slice(2, 7)}`;
          const area = `${path} L ${xFor(s.data.length - 1)} ${padT + innerH} L ${xFor(0)} ${padT + innerH} Z`;
          return (
            <g key={si}>
              {series.length === 1 && <path d={area} fill={`url(#${gid})`} />}
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.3" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={path} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {s.data.map((d, i) => (
                <circle key={i} cx={xFor(i)} cy={yFor(d)} r="2.5" fill="var(--bg-card)" stroke={s.color} strokeWidth="1.5" />
              ))}
            </g>
          );
        })}
        {labels.map((l, i) => (
          <text key={i} className="chart-axis-label" x={xFor(i)} y={height - 8} textAnchor="middle">
            {formatX(l)}
          </text>
        ))}
      </svg>
      {series.length > 1 && (
        <div className="chart-legend" style={{ marginTop: 8 }}>
          {series.map((s) => (
            <span key={s.name} className="chart-legend-item">
              <span className="chart-legend-dot" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Bar chart ---------- */
export function BarChart({
  data = [],
  height = 220,
  color = 'var(--primary)',
  formatValue = (v) => v,
}) {
  // data: [{ label, value, color? }]
  const width = 720;
  const padL = 52;
  const padR = 16;
  const padT = 14;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.value), 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => max * t);
  const barW = (innerW / data.length) * 0.55;
  const gap = (innerW / data.length) * 0.45;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-area" preserveAspectRatio="none" role="img">
      {ticks.map((t, i) => {
        const y = padT + innerH - (t / max) * innerH;
        return (
          <g key={i}>
            <line className="chart-grid-line" x1={padL} y1={y} x2={width - padR} y2={y} />
            <text className="chart-axis-label" x={padL - 8} y={y + 3} textAnchor="end">
              {formatValue(Math.round(t))}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (d.value / max) * innerH;
        const x = padL + i * (barW + gap) + gap / 2;
        const y = padT + innerH - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={h} rx="3" fill={d.color || color} />
            <text className="chart-axis-label" x={x + barW / 2} y={height - 10} textAnchor="middle">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- Donut chart ---------- */
export function DonutChart({ data = [], size = 160, thickness = 14, centerLabel, centerValue }) {
  // data: [{ label, value, color }]
  const total = data.reduce((s, d) => s + (d.value || 0), 0);
  const radius = (size - thickness) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', justifyContent: 'center' }}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} role="img">
          <circle cx={cx} cy={cy} r={radius} className="donut-track" strokeWidth={thickness} />
          {total > 0 &&
            data.map((d, i) => {
              const frac = (d.value || 0) / total;
              const len = frac * circumference;
              const seg = (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  className="donut-seg"
                  stroke={d.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${len} ${circumference - len}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                />
              );
              offset += len;
              return seg;
            })}
        </svg>
        {(centerLabel || centerValue) && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
            }}
          >
            {centerValue && (
              <div className="tabular" style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                {centerValue}
              </div>
            )}
            {centerLabel && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{centerLabel}</div>
            )}
          </div>
        )}
      </div>
      {data.length > 0 && (
        <div className="stack stack-gap-2" style={{ minWidth: 140 }}>
          {data.map((d, i) => (
            <div key={i} className="row row-gap-2" style={{ justifyContent: 'space-between' }}>
              <span className="chart-legend-item">
                <span className="chart-legend-dot" style={{ background: d.color }} />
                {d.label}
              </span>
              <span className="tabular text-sm font-semibold">
                {total > 0 ? Math.round((d.value / total) * 100) : 0}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Horizontal progress bar ---------- */
export function ProgressBar({ value = 0, max = 100, color = 'var(--primary)', height = 6 }) {
  const pct = Math.min(100, max ? (value / max) * 100 : 0);
  return (
    <div className="kpi-bar-track" style={{ height }}>
      <div className="kpi-bar-fill" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
