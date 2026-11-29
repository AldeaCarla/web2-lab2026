import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { ReportDocument } from "./data";

const fontPath = path.join(process.cwd(), "src/lib/reports/fonts/NotoSans-Regular.ttf");
const margin = 36;
const padding = 5;

export async function renderReportPdf(report: ReportDocument): Promise<Buffer> {
  const font = await readFile(fontPath);
  const pdf = new PDFDocument({ size: "A4", margin, bufferPages: true, info: { Title: report.title } });
  const chunks: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.once("end", () => resolve(Buffer.concat(chunks)));
    pdf.once("error", reject);
  });
  pdf.font(font);
  const width = pdf.page.width - 2 * margin;
  const bottom = pdf.page.height - margin - 22;

  function heading() {
    pdf.fillColor("#182434").fontSize(14).text(report.association);
    pdf.fontSize(12).text(report.title);
    pdf.fontSize(9).text(`${report.period} · Generat la ${report.generatedAt}`);
    if (report.environment === "DEMO") pdf.text("DEMO · DATE FICTIVE");
    pdf.moveDown();
  }

  heading();
  for (const note of report.notes) pdf.text(note);
  pdf.moveDown();

  for (const table of report.tables) {
    const weights = table.columns.length === 5 ? [1, 2.4, 1.25, 1.2, 1.65]
      : table.columns.length === 2 ? [1, 2] : table.columns.map(() => 1);
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const widths = weights.map((weight) => width * weight / totalWeight);
    pdf.fontSize(8);
    const options = (index: number) => ({ width: widths[index] - 2 * padding });
    const height = (cell: string, index: number) => pdf.heightOfString(cell || " ", options(index));
    const rowHeight = (row: string[]) => Math.max(...row.map(height)) + 2 * padding;

    function drawRow(row: string[], header = false) {
      const y = pdf.y;
      const h = rowHeight(row);
      if (header) pdf.rect(margin, y, width, h).fill("#e8edf4");
      let x = margin;
      for (const [index, cell] of row.entries()) {
        pdf.fillColor("#182434").text(cell, x + padding, y + padding, options(index));
        x += widths[index];
      }
      pdf.moveTo(margin, y + h).lineTo(margin + width, y + h).lineWidth(0.4).stroke("#cbd5e1");
      pdf.x = margin;
      pdf.y = y + h;
    }

    function tableHeading() {
      pdf.fontSize(10).text(table.title).moveDown(0.35);
      pdf.fontSize(8);
      drawRow(table.columns, true);
    }

    function nextPage() {
      pdf.addPage();
      heading();
      tableHeading();
    }

    const firstRow = table.rows[0] ?? table.columns;
    pdf.fontSize(10);
    const titleHeight = pdf.heightOfString(table.title, { width }) + 10;
    pdf.fontSize(8);
    if (pdf.y + titleHeight + rowHeight(table.columns) + Math.min(rowHeight(firstRow), 50) > bottom) nextPage();
    else tableHeading();

    for (const originalRow of table.rows) {
      // The bundled font lacks U+2212. Use the supported minus glyph for amounts.
      const row = originalRow.map(cell => cell.startsWith("−") && cell.endsWith(" RON") ? "-" + cell.slice(1) : cell);
      if (pdf.y + rowHeight(row) > bottom) nextPage();
      let remaining = row;
      // Long descriptions can span pages. Split only after trying a fresh page.
      while (pdf.y + rowHeight(remaining) > bottom) {
        const available = bottom - pdf.y - 2 * padding;
        const parts = remaining.map((cell, index) => {
          const chars = Array.from(cell);
          let low = 0;
          let high = chars.length;
          while (low < high) {
            const middle = Math.ceil((low + high) / 2);
            if (height(chars.slice(0, middle).join(""), index) <= available) low = middle;
            else high = middle - 1;
          }
          return [chars.slice(0, low).join(""), chars.slice(low).join("")];
        });
        if (!parts.some(([prefix]) => prefix)) throw new Error("Spațiu insuficient pentru tabelul PDF");
        drawRow(parts.map(([prefix]) => prefix));
        remaining = parts.map(([, suffix]) => suffix);
        nextPage();
      }
      drawRow(remaining);
    }
    pdf.moveDown();
  }

  const pages = pdf.bufferedPageRange();
  for (let index = 0; index < pages.count; index++) {
    pdf.switchToPage(pages.start + index);
    pdf.fontSize(8).fillColor("#475569").text(
      `Pagina ${index + 1} din ${pages.count}`,
      margin, pdf.page.height - margin - 12, { width, align: "right", lineBreak: false },
    );
  }
  pdf.end();
  return output;
}
