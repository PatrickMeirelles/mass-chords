/**
 * pdf.js loading (legacy build for older browsers, spec §13.3), lazily imported so
 * the library only downloads when Modo Missa opens. PDF bytes go through apiFetch
 * (session-expiry detection; the service worker can cache them in milestone 5).
 */
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { apiFetch } from './api';

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');

let pdfjsPromise: Promise<PdfJs> | undefined;

export function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromise;
}

export type { PDFDocumentProxy };

interface Entry {
  promise: Promise<PDFDocumentProxy>;
  destroy: () => void;
}

/** Loaded documents keyed by their (immutable, versioned) URL. */
export class PdfStore {
  private docs = new Map<string, Entry>();

  load(url: string): Promise<PDFDocumentProxy> {
    const existing = this.docs.get(url);
    if (existing) return existing.promise;

    let task: { destroy(): Promise<void> } | undefined;
    let destroyed = false;
    const promise = (async () => {
      const [pdfjs, res] = await Promise.all([loadPdfJs(), apiFetch(url)]);
      const data = new Uint8Array(await res.arrayBuffer());
      if (destroyed) throw new Error('destroyed');
      const loading = pdfjs.getDocument({ data });
      task = loading;
      return loading.promise;
    })();
    const entry: Entry = {
      promise,
      destroy: () => {
        destroyed = true;
        void task?.destroy().catch(() => {});
      },
    };
    promise.catch(() => {
      if (this.docs.get(url) === entry) this.docs.delete(url); // allow retry after a failure
    });
    this.docs.set(url, entry);
    return promise;
  }

  /** Frees every document not in `keep` (current section ±1). */
  retain(keep: ReadonlySet<string>): void {
    for (const [url, entry] of this.docs) {
      if (keep.has(url)) continue;
      this.docs.delete(url);
      entry.destroy();
    }
  }

  has(url: string): boolean {
    return this.docs.has(url);
  }

  clear(): void {
    this.retain(new Set());
  }
}

/** Canvas pixel ratio: sharp on retina, capped at 2 to save memory (spec §8.4). */
export function outputScale(dpr: number = globalThis.devicePixelRatio ?? 1): number {
  return Math.min(Math.max(dpr, 1), 2);
}
