import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function countReportPdf(rows: readonly [string, number][]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Relatório de presença");
  const page = pdf.addPage([420, 340]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.06, 0.17, 0.28);
  const teal = rgb(0, 0.43, 0.41);
  page.drawRectangle({ x: 0, y: 334, width: 420, height: 6, color: teal });
  page.drawText("TOTAIS DO EVENTO", { x: 32, y: 299, font: bold, size: 10, color: teal });
  page.drawText("Relatório de presença", { x: 32, y: 263, font: bold, size: 25, color: navy });
  rows.forEach(([label, count], index) => {
    const y = 209 - index * 52;
    const value = String(count);
    page.drawLine({ start: { x: 32, y: y + 32 }, end: { x: 388, y: y + 32 },
      thickness: 0.7, color: rgb(0.82, 0.87, 0.9) });
    page.drawText(label, { x: 32, y, font: regular, size: 15, color: navy });
    page.drawText(value, { x: 388 - bold.widthOfTextAtSize(value, 19), y, font: bold, size: 19, color: teal });
  });
  return pdf.saveAsBase64();
}
