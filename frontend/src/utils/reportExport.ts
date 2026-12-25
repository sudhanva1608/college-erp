export interface ReportTable {
  title: string;
  filename: string;
  headers: string[];
  rows: (string | number | undefined)[][];
}

export function exportRows(table: ReportTable) {
  return [table.headers, ...table.rows.map(row => row.map(cell => cell ?? '-'))];
}

export async function exportReport(table: ReportTable, format: 'pdf' | 'docx') {
  const rows = exportRows(table);
  if (format === 'pdf') {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'), import('jspdf-autotable'),
    ]);
    const doc = new jsPDF('landscape');
    doc.setFontSize(16);
    doc.text(table.title, 14, 22);
    doc.setFontSize(10);
    doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 30);
    autoTable(doc, {
      startY: 40,
      head: [rows[0]],
      body: rows.slice(1),
      theme: 'grid',
      headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' },
      styles: { lineColor: [0, 0, 0], lineWidth: 0.1, textColor: [0, 0, 0] },
    });
    doc.save(`${table.filename}.pdf`);
    return;
  }

  const [docx, { saveAs }] = await Promise.all([import('docx'), import('file-saver')]);
  const tableRows = rows.map(row => new docx.TableRow({
    children: row.map(value => new docx.TableCell({
      children: [new docx.Paragraph({ text: String(value) })],
    })),
  }));
  const doc = new docx.Document({
    sections: [{
      children: [
        new docx.Paragraph({ text: table.title, heading: docx.HeadingLevel.HEADING_1 }),
        new docx.Table({ rows: tableRows }),
      ],
    }],
  });
  saveAs(await docx.Packer.toBlob(doc), `${table.filename}.docx`);
}
