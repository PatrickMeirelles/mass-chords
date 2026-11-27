import { useEffect, useRef, useState } from 'react';
import { outputScale, type PdfStore, type PDFDocumentProxy } from '../../lib/pdf';
import { SessionExpiredError } from '../../lib/api';

type PageSize = { width: number; height: number };

/** Renders one page into a canvas when it scrolls near the viewport; re-renders on width change. */
function PdfPage({ doc, pageNumber, size, width }: { doc: PDFDocumentProxy; pageNumber: number; size: PageSize; width: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return setVisible(true);
    const io = new IntersectionObserver(([entry]) => entry?.isIntersecting && setVisible(true), { rootMargin: '150% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || width <= 0) return;
    let cancelled = false;
    let task: { cancel(): void; promise: Promise<void> } | undefined;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const scale = outputScale();
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.floor(viewport.width * scale);
      canvas.height = Math.floor(viewport.height * scale);
      task = page.render({ canvas, viewport, transform: scale !== 1 ? [scale, 0, 0, scale, 0, 0] : undefined });
      await task.promise.catch(() => {}); // cancelled renders reject; ignore
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, visible, width]);

  return (
    <div ref={holderRef} className="pdf-page" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
      <canvas ref={canvasRef} className="pdf-page__canvas" aria-label={`Página ${pageNumber}`} />
    </div>
  );
}

export function PdfView({ store, url, width, title }: { store: PdfStore; url: string; width: number; title: string }) {
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'ready'; doc: PDFDocumentProxy; sizes: PageSize[] } | { status: 'error'; message: string }
  >({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    (async () => {
      try {
        const doc = await store.load(url);
        const sizes = await Promise.all(
          Array.from({ length: doc.numPages }, async (_, i) => {
            const v = (await doc.getPage(i + 1)).getViewport({ scale: 1 });
            return { width: v.width, height: v.height };
          }),
        );
        if (!cancelled) setState({ status: 'ready', doc, sizes });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof SessionExpiredError) return setState({ status: 'error', message: err.message });
        setState({ status: 'error', message: `Não foi possível abrir “${title}”.` });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [store, url, title, attempt]);

  if (state.status === 'loading') {
    return <div className="pdf-placeholder" aria-busy="true"><span className="spinner" aria-hidden /> Carregando…</div>;
  }
  if (state.status === 'error') {
    return (
      <div className="pdf-placeholder pdf-placeholder--error" role="alert">
        <span>{state.message}</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAttempt((n) => n + 1)}>
          Tentar de novo
        </button>
      </div>
    );
  }
  return (
    <div className="pdf-pages">
      {state.sizes.map((size, i) => (
        <PdfPage key={i} doc={state.doc} pageNumber={i + 1} size={size} width={width} />
      ))}
    </div>
  );
}
