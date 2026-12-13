import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Company } from "@prisma/client";
import { createTranslator } from "@/lib/i18n/translate";
import { makeFormatters } from "@/lib/format";
import { readFile } from "@/lib/storage";

export type PdfDocInput = {
  kind: "invoice" | "quote";
  locale: string;
  company: Company;
  number: number;
  statusLabel?: string;
  meta: { label: string; value: string }[];
  billTo: { name: string; email?: string | null; phone?: string | null; address?: string | null };
  serviceAddress?: string | null;
  items: { description: string; quantity: number; unitPriceCents: number }[];
  totals: { label: string; cents: number; strong?: boolean }[];
  notes?: string | null;
  paymentInstructions?: string | null;
};

const CP1252_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
function clean(s: string) {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if ((c >= 0x20 && c < 0x7f) || (c >= 0xa0 && c <= 0xff) || CP1252_EXTRA.includes(ch)) out += ch;
    else if (ch === "\t") out += " ";
    else out += "?";
  }
  return out;
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  // Split first: clean() would turn the line breaks themselves into "?".
  for (const para of text.replace(/\r/g, "").split("\n")) {
    let line = "";
    for (const word of clean(para).split(" ")) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) line = test;
      else {
        if (line) lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function renderDocumentPdf(input: PdfDocInput): Promise<Uint8Array> {
  const t = createTranslator(input.locale);
  const fmt = makeFormatters(input.locale, input.company.currency, input.company.timezone);
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${t(input.kind === "invoice" ? "pdf.invoice" : "pdf.quote")} #${input.number} — ${input.company.name}`);
  pdf.setProducer("Tidybase");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.082, 0.071, 0.051);
  const muted = rgb(0.424, 0.392, 0.329);
  const line = rgb(0.902, 0.878, 0.827);
  const accent = rgb(0.486, 0.353, 0.078) /* brand-700 */;

  const W = 612;
  const H = 792;
  const M = 50;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const text = (s: string, x: number, yy: number, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(clean(s), { x, y: yy, size: opts.size ?? 10, font: opts.f ?? font, color: opts.color ?? ink });
  const rightText = (s: string, xRight: number, yy: number, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) => {
    const f = opts.f ?? font;
    const size = opts.size ?? 10;
    text(s, xRight - f.widthOfTextAtSize(clean(s), size), yy, opts);
  };
  const ensure = (needed: number) => {
    if (y - needed < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };

  // Header: logo + company details (left), document title (right)
  let headerBottom = y;
  if (input.company.logoPath) {
    const file = await readFile(input.company.logoPath);
    if (file) {
      try {
        const img = file.type === "image/png" ? await pdf.embedPng(file.data) : await pdf.embedJpg(file.data);
        const scale = Math.min(48 / img.height, 160 / img.width);
        page.drawImage(img, { x: M, y: y - img.height * scale, width: img.width * scale, height: img.height * scale });
        y -= img.height * scale + 10;
      } catch {
        /* ignore unreadable logo */
      }
    }
  }
  text(input.company.name, M, y - 4, { size: 14, f: bold });
  y -= 20;
  const c = input.company;
  const companyLines = [
    [c.street, c.unit].filter(Boolean).join(", "),
    [c.city, c.state, c.zip].filter(Boolean).join(", "),
    [c.phone, c.email].filter(Boolean).join("  ·  "),
    c.website ?? "",
  ].filter((l) => l.trim());
  for (const l of companyLines) {
    text(l, M, y, { size: 9, color: muted });
    y -= 12;
  }
  headerBottom = Math.min(headerBottom, y);

  const title = t(input.kind === "invoice" ? "pdf.invoice" : "pdf.quote").toUpperCase();
  rightText(title, W - M, H - M - 18, { size: 20, f: bold, color: accent });
  rightText(`#${input.number}`, W - M, H - M - 36, { size: 11, f: bold });
  let my = H - M - 54;
  if (input.statusLabel) {
    rightText(input.statusLabel, W - M, my, { size: 9, color: muted });
    my -= 14;
  }
  for (const m of input.meta) {
    rightText(`${m.label}: ${m.value}`, W - M, my, { size: 9 });
    my -= 13;
  }
  y = Math.min(headerBottom, my) - 18;

  // Bill to / service address
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: line });
  y -= 18;
  const colW = (W - 2 * M) / 2;
  text(t(input.kind === "invoice" ? "pdf.billTo" : "pdf.preparedFor").toUpperCase(), M, y, { size: 8, f: bold, color: muted });
  if (input.serviceAddress) text(t("pdf.serviceAddress").toUpperCase(), M + colW, y, { size: 8, f: bold, color: muted });
  y -= 14;
  const left = [input.billTo.name, input.billTo.address ?? "", input.billTo.email ?? "", input.billTo.phone ?? ""].filter(Boolean);
  const right = input.serviceAddress ? wrap(input.serviceAddress, font, 10, colW - 10) : [];
  const rows = Math.max(left.length, right.length);
  for (let i = 0; i < rows; i++) {
    if (left[i]) text(left[i], M, y, { size: 10, f: i === 0 ? bold : font });
    if (right[i]) text(right[i], M + colW, y, { size: 10 });
    y -= 13;
  }
  y -= 14;

  // Items table
  const colQty = W - M - 190;
  const colPrice = W - M - 95;
  const colAmt = W - M;
  const drawHeader = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: rgb(0.965, 0.953, 0.922) });
    text(t("pdf.description"), M + 8, y, { size: 9, f: bold, color: muted });
    rightText(t("pdf.qty"), colQty, y, { size: 9, f: bold, color: muted });
    rightText(t("pdf.unitPrice"), colPrice, y, { size: 9, f: bold, color: muted });
    rightText(t("pdf.amount"), colAmt - 8, y, { size: 9, f: bold, color: muted });
    y -= 24;
  };
  drawHeader();
  for (const it of input.items) {
    const descLines = wrap(it.description, font, 10, colQty - M - 60);
    ensure(descLines.length * 13 + 10);
    descLines.forEach((l, i) => text(l, M + 8, y - i * 13, { size: 10 }));
    rightText(fmt.number(it.quantity, 2), colQty, y, { size: 10 });
    rightText(fmt.money(it.unitPriceCents), colPrice, y, { size: 10 });
    rightText(fmt.money(Math.round(it.quantity * it.unitPriceCents)), colAmt - 8, y, { size: 10 });
    y -= descLines.length * 13 + 6;
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.5, color: line });
    y -= 10;
  }

  // Totals
  ensure(input.totals.length * 18 + 20);
  y -= 4;
  for (const tot of input.totals) {
    const size = tot.strong ? 12 : 10;
    rightText(tot.label, colPrice, y, { size, f: tot.strong ? bold : font, color: tot.strong ? ink : muted });
    rightText(fmt.money(tot.cents), colAmt - 8, y, { size, f: tot.strong ? bold : font });
    y -= tot.strong ? 20 : 16;
  }
  y -= 10;

  const block = (heading: string, body: string | null | undefined) => {
    if (!body?.trim()) return;
    const lines = wrap(body, font, 10, W - 2 * M);
    // Keep a block together on one page when it fits on one; a longer block (long notes or terms)
    // starts on a fresh page and continues line by line onto the next ones.
    ensure(Math.min(lines.length * 13 + 30, H - 2 * M));
    text(heading.toUpperCase(), M, y, { size: 8, f: bold, color: muted });
    y -= 14;
    for (const l of lines) {
      ensure(13);
      text(l, M, y, { size: 10 });
      y -= 13;
    }
    y -= 12;
  };
  block(t("pdf.notes"), input.notes);
  block(t("pdf.paymentInstructions"), input.paymentInstructions);

  // Footer on every page
  for (const p of pdf.getPages()) {
    const msg = clean(t("pdf.thankYou", { company: input.company.name }));
    p.drawText(msg, { x: (W - font.widthOfTextAtSize(msg, 8)) / 2, y: 28, size: 8, font, color: muted });
  }
  return pdf.save();
}
