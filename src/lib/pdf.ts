import { createHash } from "node:crypto";
import { extractText, getDocumentProxy } from "unpdf";

export interface PdfPage {
  page: number;
  text: string;
}

export function hashContent(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Extract text page-by-page and compute a SHA-256 hash of the full text. */
export async function extractPdfPagesAndHash(data: Uint8Array): Promise<{ pages: PdfPage[]; contentHash: string }> {
  // pdf.js may detach the buffer it is given, so pass a copy.
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { text } = await extractText(pdf, { mergePages: false });
  const pages: PdfPage[] = [];
  text.forEach((pageText, i) => {
    if (pageText && pageText.trim()) pages.push({ page: i + 1, text: pageText });
  });
  const contentHash = hashContent(pages.map((p) => p.text).join("\n"));
  return { pages, contentHash };
}
