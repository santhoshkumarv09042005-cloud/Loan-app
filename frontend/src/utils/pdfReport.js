import { jsPDF } from 'jspdf';

function hasTamilChars(str) {
  return /[\u0B80-\u0BFF]/.test(String(str || ''));
}

export async function generateReportPDF({
  organizationName = 'FinancePro',
  reportTitle = 'Report',
  dateRangeLabel = '',
  summaryItems = [],
  columns = [],
  rows = [],
  filename = 'financepro-report.pdf',
}) {
  const { INTER_REGULAR_B64, NOTO_TAMIL_REGULAR_B64 } = await import('../assets/fonts/receiptFonts.js');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.addFileToVFS('Inter-Regular.ttf', INTER_REGULAR_B64);
  doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');
  doc.addFileToVFS('NotoSansTamil-Regular.ttf', NOTO_TAMIL_REGULAR_B64);
  doc.addFont('NotoSansTamil-Regular.ttf', 'NotoSansTamil', 'normal');

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  function drawHeaderFooter(pageNum) {
    doc.setFillColor(30, 64, 175);
    doc.rect(0, 0, pageWidth, 3.5, 'F');

    doc.setFont('Inter', 'normal');
    doc.setFontSize(15);
    doc.setTextColor(24, 24, 27);
    doc.text(String(organizationName || 'FinancePro'), margin, 16);

    doc.setFontSize(9.5);
    doc.setTextColor(82, 82, 91);
    doc.text(`FinancePro • ${reportTitle}`, margin, 22);

    if (dateRangeLabel) {
      doc.text(dateRangeLabel, pageWidth - margin, 16, { align: 'right' });
    }
    doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - margin, 22, { align: 'right' });

    doc.setDrawColor(228, 228, 231);
    doc.line(margin, 26, pageWidth - margin, 26);

    // Footer
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);
    doc.setFont('Inter', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text(`Page ${pageNum}`, margin, pageHeight - 10);
    doc.text('Powered by Atriowings Technologies', pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  let pageNum = 1;
  drawHeaderFooter(pageNum);
  let y = 33;

  // Summary strip
  if (summaryItems.length > 0) {
    const boxW = contentWidth / Math.min(summaryItems.length, 4);
    summaryItems.slice(0, 4).forEach((item, idx) => {
      const x = margin + idx * boxW;
      doc.setFillColor(250, 250, 250);
      doc.setDrawColor(228, 228, 231);
      doc.roundedRect(x + (idx > 0 ? 1.5 : 0), y, boxW - (idx > 0 ? 1.5 : 0), 15, 1.5, 1.5, 'FD');
      doc.setFont('Inter', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(82, 82, 91);
      doc.text(String(item.label), x + 4, y + 5.5);
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      doc.text(String(item.value), x + 4, y + 11.5);
    });
    y += 22;
  }

  // Table header
  const totalWeight = columns.reduce((s, c) => s + (c.weight || 1), 0) || 1;
  const colWidths = columns.map((c) => ((c.weight || 1) / totalWeight) * contentWidth);

  function drawTableHeader() {
    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(228, 228, 231);
    doc.rect(margin, y, contentWidth, 8.5, 'FD');
    doc.setFont('Inter', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    let x = margin;
    columns.forEach((col, i) => {
      const align = col.align || 'left';
      const tx = align === 'right' ? x + colWidths[i] - 2 : x + 2;
      doc.text(String(col.label), tx, y + 5.8, { align });
      x += colWidths[i];
    });
    y += 8.5;
  }

  if (columns.length > 0) {
    drawTableHeader();
    for (const row of rows) {
      if (y > pageHeight - 26) {
        doc.addPage();
        pageNum += 1;
        drawHeaderFooter(pageNum);
        y = 32;
        drawTableHeader();
      }

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(236, 236, 240);
      doc.rect(margin, y, contentWidth, 8, 'FD');

      let x = margin;
      columns.forEach((col, i) => {
        const val = String(row[col.key] ?? '—').slice(0, 28);
        doc.setFont(hasTamilChars(val) ? 'NotoSansTamil' : 'Inter', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(24, 24, 27);
        const align = col.align || 'left';
        const tx = align === 'right' ? x + colWidths[i] - 2 : x + 2;
        doc.text(val, tx, y + 5.4, { align });
        x += colWidths[i];
      });
      y += 8;
    }
  }

  doc.save(filename);
  return doc;
}
