import { toPaise, fromPaise, toIsoDate } from './loanMath.js';
import { escapeHtml, getEmbeddedFontCss, renderHtmlToPdfBuffer } from './receiptRenderer.js';

function formatINRWholeOrPaise(paise) {
  const rupees = fromPaise(paise);
  const hasPaise = Math.abs(paise % 100) > 0;
  return (
    '₹' +
    rupees.toLocaleString('en-IN', {
      minimumFractionDigits: hasPaise ? 2 : 0,
      maximumFractionDigits: hasPaise ? 2 : 0,
    })
  );
}

function formatCompactINR(paise) {
  const rupees = fromPaise(paise);
  if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(2)}Cr`;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(2)}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(1)}K`;
  return formatINRWholeOrPaise(paise);
}

function formatDisplayDate(val) {
  const iso = toIsoDate(val, null);
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function buildCollectionsReportHtml({
  orgName = 'FinancePro',
  dateRangeLabel = 'Start to Today',
  generatedDateLabel = '',
  rows = [],
}) {
  let totalCollectedP = 0;
  let totalReversedP = 0;
  let completedCount = 0;
  let reversedCount = 0;

  let cashP = 0;
  let cashCount = 0;
  let upiP = 0;
  let upiCount = 0;
  let bankP = 0;
  let bankCount = 0;
  let otherP = 0;
  let otherCount = 0;

  for (const r of rows) {
    const amtP = toPaise(r.amount);
    const m = String(r.payment_mode || '').trim().toLowerCase();
    if (r.status === 'reversed') {
      totalReversedP += amtP;
      reversedCount += 1;
    } else {
      totalCollectedP += amtP;
      completedCount += 1;
      if (m === 'cash') {
        cashP += amtP;
        cashCount += 1;
      } else if (m === 'upi') {
        upiP += amtP;
        upiCount += 1;
      } else if (['neft', 'imps', 'cheque', 'bank', 'rtgs'].includes(m)) {
        bankP += amtP;
        bankCount += 1;
      } else {
        otherP += amtP;
        otherCount += 1;
      }
    }
  }

  // Build dynamic donut segments from completed collections
  const segments = [];
  if (cashP > 0) segments.push({ label: 'Cash', paise: cashP, color: 'var(--orange)', dotClass: 'orange' });
  if (upiP > 0) segments.push({ label: 'UPI', paise: upiP, color: 'var(--blue)', dotClass: 'blue' });
  if (bankP > 0) segments.push({ label: 'NEFT / Bank', paise: bankP, color: 'var(--purple)', dotClass: 'purple' });
  if (otherP > 0) segments.push({ label: 'Other', paise: otherP, color: 'var(--teal)', dotClass: 'teal' });

  let conicCss = 'var(--muted) 0 100%';
  if (totalCollectedP > 0 && segments.length > 0) {
    let acc = 0;
    const stops = segments.map((seg, i) => {
      const start = acc;
      const pct = (seg.paise / totalCollectedP) * 100;
      acc = i === segments.length - 1 ? 100 : +(acc + pct).toFixed(2);
      return `${seg.color} ${start}% ${acc}%`;
    });
    conicCss = stops.join(', ');
  }

  const legendHtml =
    segments.length > 0
      ? segments
          .map((seg) => {
            const pct = totalCollectedP > 0 ? ((seg.paise / totalCollectedP) * 100).toFixed(1) : '0.0';
            return `<li><span class="dot ${seg.dotClass}"></span>${escapeHtml(seg.label)}<span class="val">${escapeHtml(formatINRWholeOrPaise(seg.paise))}</span><span class="pct">${pct}%</span></li>`;
          })
          .join('\n      ')
      : `<li><span class="dot" style="background:var(--muted)"></span>No completed collections<span class="val">₹0</span><span class="pct">0.0%</span></li>`;

  const tableRowsHtml =
    rows.length > 0
      ? rows
          .map((r) => {
            const isRev = r.status === 'reversed';
            const modeRaw = String(r.payment_mode || 'UPI');
            const mLower = modeRaw.trim().toLowerCase();
            const modeDot =
              mLower === 'cash'
                ? 'cash'
                : mLower === 'upi'
                  ? 'upi'
                  : 'neft';
            const amtP = toPaise(r.amount);
            const borrowerHtml = r.customer_tamil_name
              ? `<div>${escapeHtml(r.customer_name || '—')}</div><div style="font-size:11.5px;color:var(--muted)">${escapeHtml(r.customer_tamil_name)}</div>`
              : escapeHtml(r.customer_name || '—');
            return `<tr>
          <td class="mono">${escapeHtml(r.receipt_number || '—')}</td>
          <td>${escapeHtml(formatDisplayDate(r.payment_date))}</td>
          <td>${borrowerHtml}</td>
          <td><span class="mode"><span class="mode-icon ${modeDot}"></span>${escapeHtml(modeRaw)}</span></td>
          <td><span class="badge ${isRev ? 'reversed' : 'completed'}">${isRev ? 'Reversed' : 'Completed'}</span></td>
          <td class="amount-cell${isRev ? ' reversed-amt' : ''}">${escapeHtml(formatINRWholeOrPaise(amtP))}</td>
        </tr>`;
          })
          .join('\n        ')
      : `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px">No transactions found for the selected filters.</td></tr>`;

  const genStr = generatedDateLabel || new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
  const fontCss = getEmbeddedFontCss();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Collections Report · ${escapeHtml(orgName)}</title>
<style>
${fontCss}
:root{
  --paper:#f7f4ec; --ink:#222831; --muted:#7b828b;
  --green:#1d7a45; --green-soft:#e8f5ee;
  --blue:#2456c4; --blue-soft:#eaf0ff;
  --teal:#0e6e6e;
  --orange:#c26a10; --orange-soft:#fdf1e3;
  --red:#c0392b; --red-soft:#fdecea;
  --gold:#b8860b; --gold-light:#f3d97a; --gold-dark:#7d5f14;
  --purple:#6c3483; --purple-soft:#f4ecf7;
}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{
  font-family:Inter,"Noto Sans Tamil",system-ui,sans-serif;
  font-variant-numeric:tabular-nums;
  background:#fff;color:var(--ink);display:flex;justify-content:center;
}
.paper{
  position:relative;width:794px;min-height:1122px;background:var(--paper);
  padding:46px 44px 32px;display:flex;flex-direction:column;
}
.paper::before{
  content:"";position:absolute;inset:14px;border:4px solid transparent;
  border-image:linear-gradient(135deg,var(--gold-dark),var(--gold-light),var(--gold),var(--gold-light),var(--gold-dark)) 1;
  pointer-events:none;
}
.paper::after{
  content:"";position:absolute;inset:23px;border:1px solid rgba(184,134,11,.5);
  pointer-events:none;
}
.corner{position:absolute;font-size:26px;color:var(--gold);pointer-events:none;user-select:none}
.corner.tl{top:6px;left:10px}
.corner.tr{top:6px;right:10px;transform:scaleX(-1)}
.corner.bl{bottom:6px;left:10px;transform:scaleY(-1)}
.corner.br{bottom:6px;right:10px;transform:scale(-1)}

.head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-bottom:24px}
h1{font-size:22px;font-weight:800;color:var(--ink)}
.sub{color:var(--muted);font-size:12px;margin-top:4px}
.doc{text-align:right}
.tag{color:var(--blue);font-size:10.5px;font-weight:700;letter-spacing:2px;text-transform:uppercase}
.num{font-size:14px;font-weight:700;margin-top:4px;color:var(--ink)}
.date{color:var(--muted);font-size:11.5px;margin-top:2px}

.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:24px}
.card{
  background:#fff;border:1px solid #e3e0d5;border-radius:10px;padding:14px 16px;
  position:relative;overflow:hidden;
}
.card::before{content:"";position:absolute;top:0;left:0;right:0;height:4px}
.card.total::before{background:var(--green)}
.card.cash::before{background:var(--orange)}
.card.upi::before{background:var(--blue)}
.card.reversed::before{background:var(--red)}
.card .label{display:block;color:var(--muted);font-size:10px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;margin-bottom:8px}
.card .value{font-size:21px;font-weight:800}
.card.total .value{color:var(--green)}
.card.cash .value{color:var(--orange)}
.card.upi .value{color:var(--blue)}
.card.reversed .value{color:var(--red)}
.card .hint{font-size:11px;color:var(--muted);margin-top:5px}

.section-title{font-size:15px;font-weight:800;border-bottom:1px solid #d8d5ca;padding-bottom:8px;margin-bottom:16px}
.chart-row{display:flex;align-items:center;gap:32px;margin-bottom:24px}
.donut{
  width:170px;height:170px;border-radius:50%;flex:0 0 auto;position:relative;
  background:conic-gradient(${conicCss});
}
.donut::after{content:"";position:absolute;inset:23%;border-radius:50%;background:var(--paper)}
.donut-center{
  position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
  pointer-events:none;z-index:1;
}
.donut-center .big{font-size:17px;font-weight:800;color:var(--ink)}
.donut-center .small{font-size:9.5px;color:var(--muted);text-transform:uppercase;letter-spacing:1px}
.legend{list-style:none;flex:1}
.legend li{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #eceadf;font-size:13.5px}
.legend li:last-child{border-bottom:none}
.dot{width:12px;height:12px;border-radius:50%;flex:0 0 auto}
.dot.orange{background:var(--orange)} .dot.blue{background:var(--blue)} .dot.purple{background:var(--purple)} .dot.teal{background:var(--teal)}
.val{margin-left:auto;font-weight:800;font-size:14px}
.pct{color:var(--muted);font-size:12px;margin-left:8px;min-width:44px;text-align:right}

.table-wrap{border:1px solid #e3e0d5;border-radius:10px;background:#fff;margin-bottom:18px;overflow:hidden}
table{width:100%;border-collapse:collapse;font-size:12.5px}
thead{display:table-header-group}
thead th{
  text-align:left;padding:11px 14px;font-size:10px;font-weight:700;
  letter-spacing:1.3px;text-transform:uppercase;color:var(--muted);
  background:#f3f0e6;border-bottom:2px solid #e3e0d5;
}
tbody tr{break-inside:avoid}
tbody td{padding:10px 14px;border-bottom:1px solid #f0ede4;vertical-align:middle}
tbody tr:last-child td{border-bottom:none}
.mono{font-weight:700;color:var(--ink)}
.badge{
  display:inline-block;padding:3px 10px;border-radius:20px;font-size:10px;
  font-weight:700;letter-spacing:.5px;text-transform:uppercase;
}
.badge.completed{background:var(--green-soft);color:var(--green)}
.badge.reversed{background:var(--red-soft);color:var(--red)}
.mode{display:inline-flex;align-items:center;gap:6px;font-weight:600}
.mode-icon{width:8px;height:8px;border-radius:50%}
.mode-icon.cash{background:var(--orange)}
.mode-icon.upi{background:var(--blue)}
.mode-icon.neft{background:var(--purple)}
.amount-cell{font-weight:800;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.amount-cell.reversed-amt{color:var(--red);text-decoration:line-through;opacity:.75}

.fine{display:flex;justify-content:space-between;gap:16px;color:var(--muted);font-size:11px;border-top:1px solid #d8d5ca;margin-top:auto;padding-top:12px}
</style>
</head>
<body>
<div class="paper">
  <span class="corner tl">❦</span><span class="corner tr">❦</span>
  <span class="corner bl">❦</span><span class="corner br">❦</span>

  <header class="head">
    <div>
      <h1>${escapeHtml(orgName)}</h1>
      <p class="sub">FinancePro · Collections Report · ${escapeHtml(dateRangeLabel)}</p>
    </div>
    <div class="doc">
      <span class="tag">Collections Report</span>
      <div class="num">Generated: ${escapeHtml(genStr)}</div>
      <div class="date">Powered by Atriowings Technologies</div>
    </div>
  </header>

  <section class="summary">
    <div class="card total">
      <span class="label">Total Collected</span>
      <div class="value">${escapeHtml(formatINRWholeOrPaise(totalCollectedP))}</div>
      <div class="hint">Net of reversals (${completedCount})</div>
    </div>
    <div class="card cash">
      <span class="label">Cash</span>
      <div class="value">${escapeHtml(formatINRWholeOrPaise(cashP))}</div>
      <div class="hint">${cashCount} transaction${cashCount === 1 ? '' : 's'}</div>
    </div>
    <div class="card upi">
      <span class="label">UPI</span>
      <div class="value">${escapeHtml(formatINRWholeOrPaise(upiP))}</div>
      <div class="hint">${upiCount} completed</div>
    </div>
    <div class="card reversed">
      <span class="label">Reversed</span>
      <div class="value">${escapeHtml(formatINRWholeOrPaise(totalReversedP))}</div>
      <div class="hint">${reversedCount} transaction${reversedCount === 1 ? '' : 's'}</div>
    </div>
  </section>

  <h2 class="section-title">Payment Mode Breakdown</h2>
  <section class="chart-row">
    <div class="donut" role="img" aria-label="Payment mode breakdown">
      <div class="donut-center">
        <div class="big">${escapeHtml(formatCompactINR(totalCollectedP))}</div>
        <div class="small">Net Collected</div>
      </div>
    </div>
    <ul class="legend">
      ${legendHtml}
    </ul>
  </section>

  <h2 class="section-title">Transaction History</h2>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Receipt #</th>
          <th>Date</th>
          <th>Borrower</th>
          <th>Mode</th>
          <th>Status</th>
          <th style="text-align:right">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml}
      </tbody>
    </table>
  </div>

  <p class="fine">
    <span>Computer-generated report · ${rows.length} record${rows.length === 1 ? '' : 's'}</span>
    <span>Powered by Atriowings Technologies</span>
  </p>
</div>
</body>
</html>`;
}

export async function renderCollectionsReportPdfBuffer(data) {
  const html = buildCollectionsReportHtml(data);
  return renderHtmlToPdfBuffer(html);
}
