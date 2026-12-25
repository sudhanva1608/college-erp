import { expect, it, vi } from 'vitest';
import { exportReport } from '../reportExport';

const save = vi.fn();
vi.mock('file-saver', () => ({ saveAs: save }));

const table = {
  title: 'Student Report',
  filename: 'report-all-cie1',
  headers: ['Name', 'Marks'],
  rows: [['Asha', 0]],
};

it('generates a Word document with a DOCX filename', async () => {
  await exportReport(table, 'docx');
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ size: expect.any(Number) }), 'report-all-cie1.docx');
  expect(save.mock.calls[0][0].size).toBeGreaterThan(100);
});

it('renders the PDF report and saves it with a PDF filename', async () => {
  const { default: jsPDF } = await import('jspdf');
  const savePDF = vi.fn();
  const original = Reflect.get(jsPDF.API, 'save');
  Reflect.set(jsPDF.API, 'save', savePDF);
  try {
    await exportReport(table, 'pdf');
    expect(savePDF).toHaveBeenCalledWith('report-all-cie1.pdf');
  } finally {
    if (original) Reflect.set(jsPDF.API, 'save', original);
    else Reflect.deleteProperty(jsPDF.API, 'save');
  }
});
