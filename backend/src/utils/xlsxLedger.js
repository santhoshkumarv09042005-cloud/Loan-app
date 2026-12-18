import ExcelJS from 'exceljs';
import { toPaise, fromPaise, toIsoDate } from './loanMath.js';

export const DEFAULT_XLSX_ROW_CAP = Number(process.env.XLSX_ROW_CAP || 10000);

const INR_FMT = '₹#,##,##0.00';
const PCT_FMT = '0.0%';
const DATE_FMT = 'yyyy-mm-dd';

/**
 * Neutralise Excel formula injection in text cells.
 * Any string starting with =, +, -, @, tab, or CR gets a leading apostrophe.
 */
export function sanitizeExcelText(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.length === 0) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Return today's calendar Date in Asia/Kolkata as a UTC-midnight Date object
 * so Excel displays the exact IST date regardless of server timezone.
 */
export function getKolkataTodayDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === 'year')?.value);
  const m = Number(parts.find((p) => p.type === 'month')?.value);
  const d = Number(parts.find((p) => p.type === 'day')?.value);
  return {
    dateObj: new Date(Date.UTC(y, m - 1, d)),
    iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

function toExcelDate(val) {
  const iso = toIsoDate(val, null);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

export async function buildLoanLedgerWorkbook({
  organizationName = 'FinancePro',
  rows = [],
  totalCompletedCollected = null,
  rowCap = DEFAULT_XLSX_ROW_CAP,
  now = new Date(),
}) {
  const isCapped = rows.length > rowCap;
  const exportRows = isCapped ? rows.slice(0, rowCap) : rows;
  const { dateObj: asOfDateObj, iso: asOfIso } = getKolkataTodayDate(now);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinancePro — Atriowings Technologies';
  workbook.created = now;

  // Create Summary first, then Ledger
  const summaryWs = workbook.addWorksheet('Summary', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  const ledgerWs = workbook.addWorksheet('Ledger', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 3 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:3',
    },
    headerFooter: {
      oddFooter: '&LPowered by Atriowings Technologies&RPage &P of &N',
    },
  });

  // --- LEDGER SHEET ---
  const HEADER_ROW = 3;
  const FIRST_DATA_ROW = 4;
  const LAST_DATA_ROW = exportRows.length > 0 ? FIRST_DATA_ROW + exportRows.length - 1 : FIRST_DATA_ROW;

  ledgerWs.getCell('A1').value = sanitizeExcelText(`${organizationName} — Loan Ledger`);
  ledgerWs.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF18181B' } };

  if (isCapped) {
    ledgerWs.getCell('A2').value = sanitizeExcelText(
      `Notice: Export capped at ${rowCap.toLocaleString('en-IN')} rows (showing first ${rowCap.toLocaleString('en-IN')} of ${rows.length.toLocaleString('en-IN')}). Narrow filters for complete data.`
    );
    ledgerWs.getCell('A2').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
  } else {
    ledgerWs.getCell('A2').value = sanitizeExcelText(
      `As of ${asOfIso} • ${exportRows.length} loan(s) • Powered by Atriowings Technologies`
    );
    ledgerWs.getCell('A2').font = { name: 'Calibri', size: 10, color: { argb: 'FF52525B' } };
  }

  const headers = [
    'Loan Number',
    'Customer Name',
    'Tamil Name',
    'Phone',
    'Loan Type',
    'Principal',
    'Principal Paid',
    'Principal Outstanding',
    'Total Interest',
    'Interest Paid',
    'Interest Outstanding',
    'Total Outstanding',
    'Repaid %',
    'Rate (%)',
    'Next Due Date',
    'Status',
    'Days Overdue',
  ];

  const headerRow = ledgerWs.getRow(HEADER_ROW);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF004FCB' } };
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  // Accumulate cached results for Summary formulas
  let sumPrincipalP = 0;
  let sumPrincipalPaidP = 0;
  let sumPrincipalOutP = 0;
  let sumInterestP = 0;
  let sumInterestPaidP = 0;
  let sumInterestOutP = 0;
  let overdueCount = 0;
  let overdueOutP = 0;
  let activeCount = 0;
  let activeOutP = 0;
  let closedCount = 0;
  let closedOutP = 0;
  let activePastDueCount = 0;

  const asOfMs = asOfDateObj.getTime();

  exportRows.forEach((r, idx) => {
    const rowNum = FIRST_DATA_ROW + idx;
    const pAmtP = toPaise(r.principal_amount);
    const pPaidP = toPaise(r.principal_paid);
    const pOutP = Math.max(0, pAmtP - pPaidP);
    const iAmtP = toPaise(r.total_interest);
    const iPaidP = toPaise(r.interest_paid);
    const iOutP = Math.max(0, iAmtP - iPaidP);
    const totOutP = pOutP + iOutP;
    const totalPayableP = pAmtP + iAmtP;
    const repaidPct = totalPayableP > 0 ? (pPaidP + iPaidP) / totalPayableP : 0;
    const dueObj = toExcelDate(r.next_due_date);
    const statusNorm = String(r.status || 'active').toLowerCase();
    const daysOverdue =
      statusNorm !== 'closed' && dueObj && asOfMs > dueObj.getTime()
        ? Math.floor((asOfMs - dueObj.getTime()) / 86400000)
        : 0;

    sumPrincipalP += pAmtP;
    sumPrincipalPaidP += pPaidP;
    sumPrincipalOutP += pOutP;
    sumInterestP += iAmtP;
    sumInterestPaidP += iPaidP;
    sumInterestOutP += iOutP;

    if (statusNorm === 'overdue') {
      overdueCount += 1;
      overdueOutP += totOutP;
    } else if (statusNorm === 'closed') {
      closedCount += 1;
      closedOutP += totOutP;
    } else {
      activeCount += 1;
      activeOutP += totOutP;
      if (daysOverdue > 0) activePastDueCount += 1;
    }

    const row = ledgerWs.getRow(rowNum);
    row.getCell(1).value = sanitizeExcelText(r.loan_number);
    row.getCell(2).value = sanitizeExcelText(r.full_name);
    row.getCell(3).value = sanitizeExcelText(r.tamil_name || '');

    // Phone stays as text
    row.getCell(4).value = sanitizeExcelText(r.phone || '');
    row.getCell(4).numFmt = '@';

    row.getCell(5).value = sanitizeExcelText(r.loan_type || '');

    row.getCell(6).value = fromPaise(pAmtP);
    row.getCell(7).value = fromPaise(pPaidP);
    row.getCell(8).value = { formula: `MAX(0,F${rowNum}-G${rowNum})`, result: fromPaise(pOutP) };
    row.getCell(9).value = fromPaise(iAmtP);
    row.getCell(10).value = fromPaise(iPaidP);
    row.getCell(11).value = { formula: `MAX(0,I${rowNum}-J${rowNum})`, result: fromPaise(iOutP) };
    row.getCell(12).value = { formula: `H${rowNum}+K${rowNum}`, result: fromPaise(totOutP) };
    row.getCell(13).value = {
      formula: `IF((F${rowNum}+I${rowNum})>0,(G${rowNum}+J${rowNum})/(F${rowNum}+I${rowNum}),0)`,
      result: Number(repaidPct.toFixed(4)),
    };
    row.getCell(14).value = Number(r.interest_rate || 0) / 100;
    row.getCell(15).value = dueObj || null;
    row.getCell(16).value = sanitizeExcelText(statusNorm);
    row.getCell(17).value = {
      formula: `IF(AND(P${rowNum}<>"closed",ISNUMBER(O${rowNum}),Summary!$B$2>O${rowNum}),Summary!$B$2-O${rowNum},0)`,
      result: daysOverdue,
    };

    for (let c = 6; c <= 12; c++) {
      row.getCell(c).numFmt = INR_FMT;
      row.getCell(c).alignment = { horizontal: 'right' };
    }
    row.getCell(13).numFmt = PCT_FMT;
    row.getCell(13).alignment = { horizontal: 'right' };
    row.getCell(14).numFmt = PCT_FMT;
    row.getCell(14).alignment = { horizontal: 'right' };
    if (dueObj) row.getCell(15).numFmt = DATE_FMT;
    row.getCell(17).numFmt = '#,##0';
    row.getCell(17).alignment = { horizontal: 'right' };
  });

  // SUBTOTAL row
  const subtotalRowNum = exportRows.length > 0 ? LAST_DATA_ROW + 1 : FIRST_DATA_ROW;
  const subRow = ledgerWs.getRow(subtotalRowNum);
  subRow.getCell(1).value = 'TOTAL (SUBTOTAL)';
  subRow.getCell(1).font = { bold: true };
  if (exportRows.length > 0) {
    const sums = [sumPrincipalP, sumPrincipalPaidP, sumPrincipalOutP, sumInterestP, sumInterestPaidP, sumInterestOutP, sumPrincipalOutP + sumInterestOutP];
    const cols = ['F', 'G', 'H', 'I', 'J', 'K', 'L'];
    cols.forEach((colLetter, i) => {
      const cell = subRow.getCell(6 + i);
      cell.value = {
        formula: `SUBTOTAL(9,${colLetter}${FIRST_DATA_ROW}:${colLetter}${LAST_DATA_ROW})`,
        result: fromPaise(sums[i]),
      };
      cell.numFmt = INR_FMT;
      cell.font = { bold: true };
      cell.alignment = { horizontal: 'right' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'double' } };
    });
  }

  ledgerWs.autoFilter = {
    from: `A${HEADER_ROW}`,
    to: `Q${HEADER_ROW}`,
  };

  if (exportRows.length > 0) {
    const statusRange = `P${FIRST_DATA_ROW}:P${LAST_DATA_ROW}`;
    ledgerWs.addConditionalFormatting({
      ref: statusRange,
      rules: [
        {
          type: 'expression',
          formulae: [`P${FIRST_DATA_ROW}="overdue"`],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } },
            font: { color: { argb: 'FFB91C1C' }, bold: true },
          },
        },
        {
          type: 'expression',
          formulae: [`AND(P${FIRST_DATA_ROW}="active",Q${FIRST_DATA_ROW}>0)`],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } },
            font: { color: { argb: 'FFB45309' }, bold: true },
          },
        },
        {
          type: 'expression',
          formulae: [`P${FIRST_DATA_ROW}="active"`],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDBEAFE' } },
            font: { color: { argb: 'FF1E40AF' }, bold: true },
          },
        },
        {
          type: 'expression',
          formulae: [`P${FIRST_DATA_ROW}="closed"`],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFF4F4F5' } },
            font: { color: { argb: 'FF52525B' } },
          },
        },
      ],
    });
  }

  const colWidths = [16, 24, 22, 15, 18, 16, 16, 18, 15, 15, 18, 18, 11, 10, 14, 12, 13];
  colWidths.forEach((w, idx) => {
    ledgerWs.getColumn(idx + 1).width = w;
  });

  // --- SUMMARY SHEET ---
  summaryWs.getCell('A1').value = sanitizeExcelText(`${organizationName} — FinancePro Loan Portfolio Summary`);
  summaryWs.getCell('A1').font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF004FCB' } };

  summaryWs.getCell('A2').value = 'As-of Date (IST)';
  summaryWs.getCell('A2').font = { bold: true };
  summaryWs.getCell('B2').value = asOfDateObj;
  summaryWs.getCell('B2').numFmt = DATE_FMT;

  summaryWs.getCell('A4').value = 'Key Portfolio Metrics';
  summaryWs.getCell('A4').font = { bold: true, size: 12 };

  const collectedPaise =
    totalCompletedCollected !== null && totalCompletedCollected !== undefined
      ? toPaise(totalCompletedCollected)
      : sumPrincipalPaidP + sumInterestPaidP;

  const hasRows = exportRows.length > 0;
  const rng = (col) => `Ledger!${col}${FIRST_DATA_ROW}:${col}${LAST_DATA_ROW}`;

  const kpiRows = [
    ['Total Loans', hasRows ? { formula: `COUNTA(${rng('A')})`, result: exportRows.length } : 0, '#,##0'],
    ['Total Disbursed (Principal)', hasRows ? { formula: `SUM(${rng('F')})`, result: fromPaise(sumPrincipalP) } : 0, INR_FMT],
    ['Principal Outstanding', hasRows ? { formula: `SUM(${rng('H')})`, result: fromPaise(sumPrincipalOutP) } : 0, INR_FMT],
    ['Interest Outstanding', hasRows ? { formula: `SUM(${rng('K')})`, result: fromPaise(sumInterestOutP) } : 0, INR_FMT],
    ['Total Collected (Principal + Interest)', hasRows ? { formula: `SUM(${rng('G')})+SUM(${rng('J')})`, result: fromPaise(sumPrincipalPaidP + sumInterestPaidP) } : 0, INR_FMT],
    ['Completed Payments Collected (Ledger)', fromPaise(collectedPaise), INR_FMT],
    ['Overdue Loans', hasRows ? { formula: `COUNTIF(${rng('P')},"overdue")`, result: overdueCount } : 0, '#,##0'],
    ['Overdue Outstanding Amount', hasRows ? { formula: `SUMIF(${rng('P')},"overdue",${rng('L')})`, result: fromPaise(overdueOutP) } : 0, INR_FMT],
    ['Active Loans Past Due Date', hasRows ? { formula: `COUNTIFS(${rng('P')},"active",${rng('Q')},">0")`, result: activePastDueCount } : 0, '#,##0'],
  ];

  kpiRows.forEach(([label, val, fmt], idx) => {
    const r = summaryWs.getRow(5 + idx);
    r.getCell(1).value = label;
    r.getCell(1).font = { bold: true };
    r.getCell(2).value = val;
    r.getCell(2).numFmt = fmt;
    r.getCell(2).alignment = { horizontal: 'right' };
  });

  // By-Status table + visual bar chart
  const stHeaderRow = summaryWs.getRow(15);
  stHeaderRow.values = ['Loan Status', 'Count', 'Total Outstanding', 'Bar Chart'];
  stHeaderRow.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF004FCB' } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  });

  const statusDefs = [
    ['active', activeCount, activeOutP],
    ['overdue', overdueCount, overdueOutP],
    ['closed', closedCount, closedOutP],
  ];
  statusDefs.forEach(([st, cnt, outP], idx) => {
    const rNum = 16 + idx;
    const r = summaryWs.getRow(rNum);
    r.getCell(1).value = st;
    r.getCell(2).value = hasRows ? { formula: `COUNTIF(${rng('P')},"${st}")`, result: cnt } : 0;
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).value = hasRows ? { formula: `SUMIF(${rng('P')},"${st}",${rng('L')})`, result: fromPaise(outP) } : 0;
    r.getCell(3).numFmt = INR_FMT;
    r.getCell(4).value = {
      formula: `IF(MAX($B$16:$B$18)>0,REPT("█",ROUND(B${rNum}/MAX($B$16:$B$18)*20,0)),"")`,
      result: '',
    };
    r.getCell(4).font = { color: { argb: 'FF004FCB' } };
  });

  summaryWs.getColumn(1).width = 36;
  summaryWs.getColumn(2).width = 22;
  summaryWs.getColumn(3).width = 22;
  summaryWs.getColumn(4).width = 26;

  return { workbook, filename: `financepro-loan-ledger-${asOfIso}.xlsx`, asOfIso };
}

