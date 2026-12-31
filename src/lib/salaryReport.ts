import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { monthLabel } from '@/lib/payroll';

export interface ReportRow {
  name: string;
  days: number;
  otHours: number;
  wage: number;
  gross: number;
  advance: number;
  net: number;
}

const rs = (n: number) => 'Rs. ' + Math.round(n).toLocaleString('en-IN');

/** Builds the consolidated monthly salary PDF and shares it (phone) or downloads it (computer). */
export async function generateSalaryReport(monthKey: string, rows: ReportRow[]) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Pankti Engineering', 40, 48);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(`Salary report - ${monthLabel(monthKey)}`, 40, 68);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`Generated on ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`, W - 40, 68, { align: 'right' });
  doc.setTextColor(0);

  const tot = rows.reduce(
    (t, r) => ({ gross: t.gross + r.gross, adv: t.adv + r.advance, net: t.net + r.net }),
    { gross: 0, adv: 0, net: 0 },
  );

  // Summary strip
  const box = (x: number, label: string, value: string) => {
    doc.setDrawColor(210);
    doc.roundedRect(x, 84, 165, 44, 6, 6);
    doc.setFontSize(8); doc.setTextColor(110); doc.text(label, x + 10, 99);
    doc.setFontSize(13); doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.text(value, x + 10, 118);
    doc.setFont('helvetica', 'normal');
  };
  box(40, 'TOTAL EARNED', rs(tot.gross));
  box(215, 'ADVANCE RECOVERED', rs(tot.adv));
  box(390, 'TOTAL TO PAY (NET)', rs(tot.net));

  autoTable(doc, {
    startY: 146,
    head: [['#', 'Employee', 'Days', 'OT hrs', 'Daily wage', 'Earned', 'Advance cut', 'Net pay', 'Signature']],
    body: rows.map((r, i) => [
      String(i + 1), r.name, String(r.days), r.otHours ? String(r.otHours) : '-', rs(r.wage), rs(r.gross),
      r.advance ? '- ' + rs(r.advance) : '-', rs(r.net), '',
    ]),
    foot: [['', 'Total', '', '', '', rs(tot.gross), tot.adv ? '- ' + rs(tot.adv) : '-', rs(tot.net), '']],
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 6, valign: 'middle', minCellHeight: 28 },
    headStyles: { fillColor: [37, 99, 235] },
    footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 22 }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' },
      5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right', fontStyle: 'bold' }, 8: { cellWidth: 70 },
    },
  });

  const blob = doc.output('blob');
  const file = new File([blob], `Salary-${monthKey}.pdf`, { type: 'application/pdf' });
  const nav: any = navigator;
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: `Salary report ${monthLabel(monthKey)}` });
      return;
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
