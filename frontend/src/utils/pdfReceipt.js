import { jsPDF } from 'jspdf';

function formatMoneyPDF(val) {
  const num = Number(val || 0);
  return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function hasTamilChars(str) {
  return /[\u0B80-\u0BFF]/.test(String(str || ''));
}

export async function generatePaymentReceiptPDF({
  payment,
  organizationName = 'FinancePro',
  loanNumber = '',
  customerName = '',
  customerTamilName = '',
  customerPhone = '',
  collectorName = '',
  remainingBalance = 0,
  autoSave = true,
}) {
  const { INTER_REGULAR_B64, NOTO_TAMIL_REGULAR_B64 } = await import('../assets/fonts/receiptFonts.js');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.addFileToVFS('Inter-Regular.ttf', INTER_REGULAR_B64);
  doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');
  doc.addFileToVFS('NotoSansTamil-Regular.ttf', NOTO_TAMIL_REGULAR_B64);
  doc.addFont('NotoSansTamil-Regular.ttf', 'NotoSansTamil', 'normal');

  const pageWidth = 210;
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  const receiptNo = payment.receipt_number || 'FP-RECEIPT';
  const isReversed = payment.status === 'reversed';

  // Top accent bar
  doc.setFillColor(30, 64, 175); // #1E40AF
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Header
  doc.setFont('Inter', 'normal');
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(18);
  doc.text(String(organizationName || 'FinancePro'), margin, 20);

  doc.setFontSize(10);
  doc.setTextColor(82, 82, 91);
  doc.text('FinancePro • Loan Payment Receipt', margin, 26);

  // Right-aligned receipt meta
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text(`Receipt: ${receiptNo}`, pageWidth - margin, 20, { align: 'right' });

  const dateTimeStr = payment.created_at
    ? new Date(payment.created_at).toLocaleString('en-IN')
    : String(payment.payment_date || new Date().toISOString().slice(0, 10));
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text(`Date & Time: ${dateTimeStr}`, pageWidth - margin, 26, { align: 'right' });

  // Divider
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.4);
  doc.line(margin, 32, pageWidth - margin, 32);

  // Reversed banner / stamp if reversed
  let y = 42;
  if (isReversed) {
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(185, 28, 28);
    doc.roundedRect(margin, y - 5, contentWidth, 16, 2, 2, 'FD');
    doc.setFont('Inter', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(185, 28, 28);
    const revDate = payment.reversed_at
      ? new Date(payment.reversed_at).toLocaleDateString('en-IN')
      : '';
    doc.text(`REVERSED${revDate ? ` • Reversal Date: ${revDate}` : ''}`, margin + 5, y + 3);
    if (payment.reversal_reason) {
      doc.setFontSize(9);
      doc.text(`Reason: ${String(payment.reversal_reason).slice(0, 85)}`, margin + 5, y + 8);
    }
    y += 22;
  }

  // Details grid box
  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(margin, y, contentWidth, 42, 2, 2, 'FD');

  const col1X = margin + 6;
  const col2X = margin + contentWidth / 2 + 4;

  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('BORROWER', col1X, y + 8);
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.setFont(hasTamilChars(customerName) ? 'NotoSansTamil' : 'Inter', 'normal');
  doc.text(String(customerName || '—'), col1X, y + 14);

  if (customerTamilName && customerTamilName !== customerName) {
    doc.setFont('NotoSansTamil', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(82, 82, 91);
    doc.text(String(customerTamilName), col1X, y + 19.5);
  }

  doc.setFont('Inter', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('PHONE', col1X, y + 28);
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(String(customerPhone || '—'), col1X, y + 34);

  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('LOAN ID / NUMBER', col2X, y + 8);
  doc.setFontSize(10.5);
  doc.setTextColor(24, 24, 27);
  doc.text(String(loanNumber || `#${payment.loan_id || ''}`), col2X, y + 14);

  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('PAYMENT MODE', col2X, y + 21);
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  const modeLine = payment.reference_no
    ? `${payment.payment_mode || 'UPI'} (${payment.reference_no})`
    : String(payment.payment_mode || 'UPI');
  doc.text(modeLine, col2X, y + 26.5);

  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('COLLECTED BY', col2X, y + 33);
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(String(collectorName || 'Staff'), col2X, y + 38.5);

  y += 52;

  // Allocation & Summary Table
  doc.setFont('Inter', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('Payment Allocation Breakdown', margin, y);
  y += 5;

  // Table header
  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(228, 228, 231);
  doc.rect(margin, y, contentWidth, 10, 'FD');
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Component', margin + 5, y + 6.5);
  doc.text('Amount (INR)', pageWidth - margin - 5, y + 6.5, { align: 'right' });
  y += 10;

  const penaltyAmt = Number(payment.allocation_penalty ?? 0);
  const interestAmt = Number(payment.allocation_interest ?? payment.interest_component ?? 0);
  const principalAmt = Number(payment.allocation_principal ?? payment.principal_component ?? 0);
  const totalPaidAmt = Number(payment.amount || 0);

  const rows = [
    { label: 'Penalty Paid', value: formatMoneyPDF(penaltyAmt), bold: false },
    { label: 'Interest Paid', value: formatMoneyPDF(interestAmt), bold: false },
    { label: 'Principal Paid', value: formatMoneyPDF(principalAmt), bold: false },
    { label: 'Total Paid', value: formatMoneyPDF(totalPaidAmt), bold: true, highlight: !isReversed },
    { label: 'Remaining Loan Balance', value: formatMoneyPDF(remainingBalance), bold: true },
  ];

  for (const r of rows) {
    doc.setFillColor(r.bold ? 248 : 255, r.bold ? 250 : 255, r.bold ? 252 : 255);
    doc.setDrawColor(228, 228, 231);
    doc.rect(margin, y, contentWidth, 11, 'FD');
    doc.setFontSize(r.bold ? 10.5 : 10);
    doc.setTextColor(24, 24, 27);
    doc.text(r.label, margin + 5, y + 7.2);
    if (r.highlight) {
      doc.setTextColor(21, 128, 61);
    } else if (isReversed && r.label === 'Total Paid') {
      doc.setTextColor(113, 113, 122);
    }
    doc.text(r.value, pageWidth - margin - 5, y + 7.2, { align: 'right' });
    y += 11;
  }

  // Footer
  doc.setDrawColor(228, 228, 231);
  doc.line(margin, 270, pageWidth - margin, 270);
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text('This is a computer-generated receipt.', margin, 277);
  doc.text('Powered by Atriowings Technologies', pageWidth - margin, 277, { align: 'right' });

  if (autoSave) {
    doc.save(`${receiptNo}.pdf`);
  }
  return doc;
}
