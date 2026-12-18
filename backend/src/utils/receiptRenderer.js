import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { toPaise, fromPaise } from './loanMath.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUNDLED_FONTS_DIR = path.resolve(__dirname, '../assets/fonts');

const ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function twoDigitsToWords(n) {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]}-${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n) {
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts = [];
  if (h > 0) parts.push(`${ONES[h]} hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(num) {
  if (num === 0) return 'zero';
  const parts = [];
  const crore = Math.floor(num / 10000000);
  let rem = num % 10000000;
  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} crore`);
  }
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} lakh`);
  }
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} thousand`);
  }
  if (rem > 0) {
    parts.push(threeDigitsToWords(rem));
  }
  return parts.join(' ');
}

export function amountToIndianWords(amount) {
  const totalPaise = toPaise(amount);
  if (totalPaise < 0) {
    throw new Error('Amount cannot be negative');
  }
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  if (rupees === 0 && paise === 0) {
    return 'Zero rupees only';
  }

  const segments = [];
  if (rupees > 0) {
    const rWords = integerToIndianWords(rupees);
    segments.push(`${rWords} ${rupees === 1 ? 'rupee' : 'rupees'}`);
  }
  if (paise > 0) {
    const pWords = twoDigitsToWords(paise);
    segments.push(`${pWords} ${paise === 1 ? 'paisa' : 'paise'}`);
  }

  const joined = segments.join(' and ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + ' only';
}

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatINRFromPaise(paise) {
  const rupees = fromPaise(paise);
  return '₹' + rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function resolveFontPath(filename, systemFallback) {
  const bundled = path.join(BUNDLED_FONTS_DIR, filename);
  if (fs.existsSync(bundled)) return bundled;
  return systemFallback;
}

let cachedFontCss = null;
export function getEmbeddedFontCss() {
  if (cachedFontCss !== null) return cachedFontCss;
  const interPath = resolveFontPath('InterVariable.ttf', '/usr/share/fonts/inter/InterVariable.ttf');
  const tamilRegPath = resolveFontPath('NotoSansTamil-Regular.ttf', '/usr/share/fonts/noto/NotoSansTamil-Regular.ttf');
  const tamilBoldPath = resolveFontPath('NotoSansTamil-Bold.ttf', '/usr/share/fonts/noto/NotoSansTamil-Bold.ttf');

  const rules = [];
  if (fs.existsSync(interPath)) {
    const b64 = fs.readFileSync(interPath).toString('base64');
    rules.push(
      `@font-face{font-family:"Inter";src:url("data:font/ttf;base64,${b64}") format("truetype");font-weight:100 900;font-style:normal;font-display:swap;}`
    );
  }
  if (fs.existsSync(tamilRegPath)) {
    const b64 = fs.readFileSync(tamilRegPath).toString('base64');
    rules.push(
      `@font-face{font-family:"Noto Sans Tamil";src:url("data:font/ttf;base64,${b64}") format("truetype");font-weight:400;font-style:normal;font-display:swap;}`
    );
  }
  if (fs.existsSync(tamilBoldPath)) {
    const b64 = fs.readFileSync(tamilBoldPath).toString('base64');
    rules.push(
      `@font-face{font-family:"Noto Sans Tamil";src:url("data:font/ttf;base64,${b64}") format("truetype");font-weight:700 800;font-style:normal;font-display:swap;}`
    );
  }
  cachedFontCss = rules.join('\n');
  return cachedFontCss;
}

export function buildReceiptHtml(data) {
  const penaltyP = toPaise(data.allocationPenalty ?? 0);
  const interestP = toPaise(data.allocationInterest ?? 0);
  const principalP = toPaise(data.allocationPrincipal ?? 0);
  const totalP = toPaise(data.amount ?? 0);
  const remainingP = Math.max(0, toPaise(data.remainingBalance ?? 0));

  if (totalP <= 0) {
    throw new Error('Receipt total amount must be greater than zero');
  }
  if (penaltyP < 0 || interestP < 0 || principalP < 0) {
    throw new Error('Allocation components cannot be negative');
  }
  if (penaltyP + interestP + principalP !== totalP) {
    throw new Error(
      `Allocation sum mismatch: penalty (${penaltyP}) + interest (${interestP}) + principal (${principalP}) !== total (${totalP})`
    );
  }

  const p1 = +((penaltyP / totalP) * 100).toFixed(2);
  const p2 = +(((penaltyP + interestP) / totalP) * 100).toFixed(2);

  const isReversed = data.status === 'reversed';
  const statusBadge = isReversed ? 'REVERSED' : 'PAID';
  const amountInWords = amountToIndianWords(fromPaise(totalP));

  const legendItems = [];
  if (penaltyP > 0) {
    const pct = ((penaltyP / totalP) * 100).toFixed(1);
    legendItems.push(
      `<li><span class="dot orange"></span>Penalty <span class="pct">${pct}%</span><span class="val" data-bind="alloc.penalty">${escapeHtml(formatINRFromPaise(penaltyP))}</span></li>`
    );
  }
  if (interestP > 0) {
    const pct = ((interestP / totalP) * 100).toFixed(1);
    legendItems.push(
      `<li><span class="dot blue"></span>Interest <span class="pct">${pct}%</span><span class="val" data-bind="alloc.interest">${escapeHtml(formatINRFromPaise(interestP))}</span></li>`
    );
  }
  if (principalP > 0) {
    const pct = ((principalP / totalP) * 100).toFixed(1);
    legendItems.push(
      `<li><span class="dot teal"></span>Principal <span class="pct">${pct}%</span><span class="val" data-bind="alloc.principal">${escapeHtml(formatINRFromPaise(principalP))}</span></li>`
    );
  }

  const phoneClean = String(data.customerPhone || '').trim();
  const tamilClean = String(data.customerNameTamil || '').trim();
  const revReasonClean = String(data.reversalReason || '').trim();
  const revDateClean = String(data.reversalDate || '').trim();

  const fontCss = getEmbeddedFontCss();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Payment Receipt · ${escapeHtml(data.receiptNumber)}</title>
<style>
${fontCss}
:root{
  --paper:#f7f4ec; --ink:#222831; --muted:#7b828b;
  --green:#1d7a45; --blue:#2456c4; --teal:#0e6e6e; --orange:#c26a10; --red:#b91c1c;
  --gold:#b8860b; --gold-light:#f3d97a; --gold-dark:#7d5f14;
  --p1:${p1}%; --p2:${p2}%;
}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Inter,"Noto Sans Tamil",system-ui,sans-serif;font-variant-numeric:tabular-nums;
  background:#fff;color:var(--ink);display:flex;justify-content:center}
.paper{position:relative;width:794px;height:1122px;overflow:hidden;display:flex;flex-direction:column;
  background:var(--paper);padding:44px 48px 30px}
.paper::before{content:"";position:absolute;inset:14px;border:4px solid transparent;pointer-events:none;
  border-image:linear-gradient(135deg,var(--gold-dark),var(--gold-light),var(--gold),var(--gold-light),var(--gold-dark)) 1}
.paper::after{content:"";position:absolute;inset:24px;border:1px solid rgba(184,134,11,.5);pointer-events:none}
.corner{position:absolute;width:36px;height:36px}
.tl{top:8px;left:8px}.tr{top:8px;right:8px;transform:scaleX(-1)}
.bl{bottom:8px;left:8px;transform:scaleY(-1)}.br{bottom:8px;right:8px;transform:scale(-1)}

.watermark{position:absolute;top:44%;left:50%;transform:translate(-50%,-50%) rotate(-24deg);
  font-size:84px;font-weight:800;letter-spacing:10px;color:rgba(185,28,28,.11);
  border:6px solid rgba(185,28,28,.14);padding:10px 32px;border-radius:16px;pointer-events:none;z-index:2}

.head{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;margin-bottom:20px}
h1{font-size:23px;font-weight:800}
.doc{text-align:right}
.tag{color:var(--blue);font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase}
.num{font-size:20px;font-weight:800;margin-top:2px}
.date{color:var(--muted);font-size:12px;margin-top:2px}

.rev-banner{border:1px solid #fca5a5;background:#fef2f2;color:var(--red);border-radius:10px;
  padding:10px 14px;margin-bottom:16px;font-size:12.5px;line-height:1.45}
.rev-banner strong{font-weight:800}

.amount-card{display:flex;justify-content:space-between;align-items:center;gap:20px;
  border:1px solid #e3e0d5;border-radius:14px;padding:18px 24px;margin-bottom:20px;
  background:linear-gradient(120deg,#f7f4ec 60%,#eef0e6)}
.label{display:block;color:var(--muted);font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:5px}
.amount{font-size:38px;line-height:44px;font-weight:800;color:${isReversed ? 'var(--muted)' : 'var(--green)'};letter-spacing:-1px}
.words{color:#6b7280;font-size:12.5px;margin-top:5px}
.status{text-align:right;flex-shrink:0}
.paid{display:inline-block;border:2px solid ${isReversed ? 'var(--red)' : 'var(--green)'};color:${isReversed ? 'var(--red)' : 'var(--green)'};
  font-weight:800;font-size:13px;letter-spacing:1px;padding:7px 20px;border-radius:10px}
.via{display:block;color:var(--muted);font-size:12px;margin-top:8px}

.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px 36px;margin-bottom:20px}
.grid strong{font-size:14.5px;word-break:break-word}
.tamil{color:#6b7280;font-size:13px;margin-top:3px;line-height:1.4}

.section-title{font-size:15.5px;font-weight:800;border-bottom:1px solid #d8d5ca;padding-bottom:8px;margin-bottom:14px}
.chart-row{display:flex;align-items:center;gap:36px}
.donut{width:164px;height:164px;border-radius:50%;flex:0 0 auto;position:relative;
  background:conic-gradient(var(--orange) 0 var(--p1),var(--blue) var(--p1) var(--p2),var(--teal) var(--p2) 100%)}
.donut::after{content:"";position:absolute;inset:24%;border-radius:50%;background:var(--paper)}
.legend{list-style:none;flex:1}
.legend li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #eceadf;font-size:14px}
.legend li:last-child{border-bottom:none}
.dot{width:12px;height:12px;border-radius:50%;flex:0 0 auto}
.orange{background:var(--orange)}.blue{background:var(--blue)}.teal{background:var(--teal)}
.pct{color:var(--muted);font-size:12px}
.val{margin-left:auto;font-weight:800;font-size:15px}

.total{display:flex;justify-content:space-between;border-top:2px solid var(--ink);margin-top:14px;padding-top:12px;font-size:16px;font-weight:800}
.balance{display:flex;justify-content:space-between;align-items:center;gap:16px;background:#eceae2;border-radius:12px;padding:14px 20px;margin-top:14px}
.balance span{color:#6b7280;font-weight:600;font-size:13px}
.balance strong{color:var(--blue);font-size:21px;font-weight:800}

.foot{display:flex;justify-content:flex-end;align-items:flex-end;gap:30px;margin-top:auto;padding-top:20px}
.sign{text-align:center;min-width:200px}
.line{border-bottom:1px solid #9aa0a8;height:30px;margin-bottom:6px}
.sign span{color:var(--muted);font-size:12px}
.fine{display:flex;justify-content:space-between;gap:16px;color:var(--muted);font-size:11px;border-top:1px solid #d8d5ca;margin-top:14px;padding-top:10px}
</style>
</head>
<body>
<div class="paper">
  <svg class="corner tl" viewBox="0 0 40 40" fill="none" stroke="#b8860b" stroke-width="2"><path d="M2 38V14C2 7 7 2 14 2h24"/><circle cx="14" cy="14" r="3" fill="#b8860b" stroke="none"/></svg>
  <svg class="corner tr" viewBox="0 0 40 40" fill="none" stroke="#b8860b" stroke-width="2"><path d="M2 38V14C2 7 7 2 14 2h24"/><circle cx="14" cy="14" r="3" fill="#b8860b" stroke="none"/></svg>
  <svg class="corner bl" viewBox="0 0 40 40" fill="none" stroke="#b8860b" stroke-width="2"><path d="M2 38V14C2 7 7 2 14 2h24"/><circle cx="14" cy="14" r="3" fill="#b8860b" stroke="none"/></svg>
  <svg class="corner br" viewBox="0 0 40 40" fill="none" stroke="#b8860b" stroke-width="2"><path d="M2 38V14C2 7 7 2 14 2h24"/><circle cx="14" cy="14" r="3" fill="#b8860b" stroke="none"/></svg>

  ${isReversed ? '<div class="watermark">REVERSED</div>' : ''}

  <header class="head">
    <div>
      <h1 data-bind="org.name">${escapeHtml(data.orgName || 'FinancePro')}</h1>
    </div>
    <div class="doc">
      <span class="tag">Payment Receipt</span>
      <div class="num" data-bind="receipt.number">${escapeHtml(data.receiptNumber)}</div>
      <div class="date" data-bind="receipt.dateTime">${escapeHtml(data.dateTime)}</div>
    </div>
  </header>

  ${
    isReversed
      ? `<div class="rev-banner"><strong>PAYMENT REVERSED${revDateClean ? ` · ${escapeHtml(revDateClean)}` : ''}</strong>${
          revReasonClean ? ` — Reason: ${escapeHtml(revReasonClean)}` : ''
        }</div>`
      : ''
  }

  <section class="amount-card">
    <div>
      <span class="label">Amount received</span>
      <div class="amount" data-bind="payment.total">${escapeHtml(formatINRFromPaise(totalP))}</div>
      <p class="words" data-bind="payment.totalInWords">${escapeHtml(amountInWords)}</p>
    </div>
    <div class="status">
      <span class="paid" data-bind="payment.statusBadge">${statusBadge}</span>
      <span class="via">via <span data-bind="payment.mode">${escapeHtml(data.paymentMode || 'UPI')}</span></span>
    </div>
  </section>

  <section class="grid">
    <div>
      <span class="label">Received from</span>
      <strong data-bind="customer.name">${escapeHtml(data.customerName || '—')}</strong>
      ${tamilClean ? `<p class="tamil" data-bind="customer.nameTamil">${escapeHtml(tamilClean)}</p>` : ''}
    </div>
    <div><span class="label">Loan number</span><strong data-bind="loan.number">${escapeHtml(data.loanNumber || '—')}</strong></div>
    <div><span class="label">Payment mode</span><strong data-bind="payment.mode">${escapeHtml(data.paymentMode || 'UPI')}</strong></div>
    <div><span class="label">Collected by</span><strong data-bind="payment.collector">${escapeHtml(data.collectorName || 'Staff')}</strong></div>
    ${phoneClean ? `<div><span class="label">Phone</span><strong data-bind="customer.phone">${escapeHtml(phoneClean)}</strong></div>` : ''}
  </section>

  <h2 class="section-title">How this payment was applied</h2>
  <section class="chart-row">
    <div class="donut" role="img" aria-label="Payment allocation breakdown"></div>
    <ul class="legend">
      ${legendItems.join('\n      ')}
    </ul>
  </section>

  <div class="total"><span>Total paid</span><span data-bind="payment.total">${escapeHtml(formatINRFromPaise(totalP))}</span></div>

  <section class="balance">
    <span>Remaining loan balance after this payment</span>
    <strong data-bind="loan.remainingBalance">${escapeHtml(formatINRFromPaise(remainingP))}</strong>
  </section>

  <footer class="foot">
    <div class="sign"><div class="line"></div><span>Authorised signatory</span></div>
  </footer>

  <p class="fine">
    <span>Computer-generated receipt; no signature required unless stamped.</span>
    <span>Powered by Atriowings Technologies</span>
  </p>
</div>
</body>
</html>`;
}

let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = (async () => {
      if (process.env.CHROMIUM_PATH) {
        return chromium.launch({
          executablePath: process.env.CHROMIUM_PATH,
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
        });
      }

      const isServerless = Boolean(
        process.env.VERCEL ||
          process.env.AWS_LAMBDA_FUNCTION_NAME ||
          process.env.NODE_ENV === 'production'
      );
      if (!isServerless && fs.existsSync('/usr/bin/chromium')) {
        return chromium.launch({
          executablePath: '/usr/bin/chromium',
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
        });
      }

      // Serverless / Vercel production: use @sparticuz/chromium
      const sparticuz = (await import('@sparticuz/chromium')).default;
      const executablePath = await sparticuz.executablePath();
      return chromium.launch({
        executablePath,
        headless: true,
        args: [...sparticuz.args, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      });
    })().catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

export async function renderHtmlToPdfBuffer(html, pdfOptions = {}) {
  const browser = await getBrowser();
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    // Block all external requests; only allow about:blank and data: URIs
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url === 'about:blank' || url.startsWith('data:')) {
        return route.continue();
      }
      return route.abort();
    });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      ...pdfOptions,
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await context.close();
  }
}

export async function renderReceiptPdfBuffer(data) {
  const html = buildReceiptHtml(data);
  return renderHtmlToPdfBuffer(html);
}

export async function closeReceiptBrowser() {
  if (browserPromise) {
    const b = await browserPromise;
    browserPromise = null;
    await b.close();
  }
}
