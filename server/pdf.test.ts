import { describe, expect, it } from 'vitest';
import { MAX_PDF_BYTES } from '../shared/sheets';
import { checkPdf, hasPdfMagic } from './pdf';

const enc = (s: string) => new TextEncoder().encode(s);

describe('checkPdf', () => {
  it('accepts PDF magic bytes with pdf or empty mime', () => {
    expect(hasPdfMagic(enc('%PDF-1.7'))).toBe(true);
    expect(checkPdf({ size: 100, type: 'application/pdf' }, enc('%PDF-'))).toEqual({ ok: true });
    expect(checkPdf({ size: 100, type: '' }, enc('%PDF-'))).toEqual({ ok: true });
  });

  it('rejects wrong magic, wrong mime, empty and oversized files', () => {
    expect(checkPdf({ size: 100, type: 'application/pdf' }, enc('<html'))).toEqual({ ok: false, reason: 'not_pdf' });
    expect(checkPdf({ size: 100, type: 'image/png' }, enc('%PDF-'))).toEqual({ ok: false, reason: 'not_pdf' });
    expect(checkPdf({ size: 0, type: 'application/pdf' }, enc(''))).toEqual({ ok: false, reason: 'empty' });
    expect(checkPdf({ size: MAX_PDF_BYTES + 1, type: 'application/pdf' }, enc('%PDF-'))).toEqual({
      ok: false,
      reason: 'too_large',
    });
    expect(checkPdf({ size: MAX_PDF_BYTES, type: 'application/pdf' }, enc('%PDF-')).ok).toBe(true);
  });
});
