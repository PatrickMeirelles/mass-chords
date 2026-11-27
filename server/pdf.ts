import { MAX_PDF_BYTES } from '../shared/sheets';

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** MIME types browsers send for PDFs. An empty type is allowed; the magic bytes decide. */
const PDF_MIME_TYPES = new Set(['application/pdf', 'application/x-pdf', '']);

export function hasPdfMagic(bytes: Uint8Array): boolean {
  return PDF_MAGIC.every((b, i) => bytes[i] === b);
}

export type PdfCheck = { ok: true } | { ok: false; reason: 'too_large' | 'empty' | 'not_pdf' };

export function checkPdf(file: { size: number; type: string }, head: Uint8Array): PdfCheck {
  if (file.size === 0) return { ok: false, reason: 'empty' };
  if (file.size > MAX_PDF_BYTES) return { ok: false, reason: 'too_large' };
  if (!PDF_MIME_TYPES.has(file.type.toLowerCase())) return { ok: false, reason: 'not_pdf' };
  if (!hasPdfMagic(head)) return { ok: false, reason: 'not_pdf' };
  return { ok: true };
}
