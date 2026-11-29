import { expect, it } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { renderReportPdf } from "../../src/lib/reports/pdf";

it("păstrează semnul debitelor în PDF", async () => {
  const pdf = await renderReportPdf({
    environment: "DEMO", association: "Asociație DEMO", title: "Reconciliere", period: "Ianuarie",
    generatedAt: "2026-01-31", notes: [],
    tables: [{ title: "Tranzacții", columns: ["Sumă"], rows: [["−1.411,00 RON"], ["1.411,00 RON"]] }],
  });
  const task = getDocument({ data: new Uint8Array(pdf), useSystemFonts: false });
  try {
    const page = await (await task.promise).getPage(1);
    const text = (await page.getTextContent()).items.map(item => item.str).join(" ").replace(/\s+/g, " ");
    expect(text).toMatch(/[-−]1\.411,00 RON/);
    expect(text).toMatch(/\s1\.411,00 RON/);
  } finally {
    await task.destroy();
  }
});
