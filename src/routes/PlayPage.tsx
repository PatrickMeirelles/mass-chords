import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { massDocSchema, type MassDoc } from '../../shared/masses';
import { sectionLabel } from '../../shared/sections';
import { sheetFileUrl } from '../../shared/sheets';
import { Dialog } from '../components/Dialog';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { massKeys } from '../features/masses/api';
import { indexEntries, itemUrls, keyToAction, playableSections, reindex, retainedUrls, step } from '../features/play/navigation';
import { PdfView } from '../features/play/PdfView';
import { detectSwipe, type Point } from '../features/play/swipe';
import { useElementWidth } from '../features/play/useElementWidth';
import { useWakeLock } from '../features/play/useWakeLock';
import { apiJson } from '../lib/api';
import { PdfStore } from '../lib/pdf';
import { setPrefs, toggledTheme, usePrefs, useSystemDark } from '../lib/prefs';

export function PlayPage() {
  const { id = '' } = useParams();
  // Always fetch the latest version when entering Modo Missa.
  const doc = useQuery({
    queryKey: massKeys.doc(id),
    queryFn: () => apiJson(massDocSchema, `/api/masses/${encodeURIComponent(id)}`),
    refetchOnMount: 'always',
  });

  if (doc.isPending) {
    return (
      <div className="play play--center">
        <span className="spinner" aria-hidden /> Carregando…
      </div>
    );
  }
  if (!doc.data) {
    return (
      <div className="play play--center">
        <EmptyState icon="alert" title="Não foi possível abrir a Missa">
          <Link to={`/missas/${id}`} className="btn btn--ghost">
            Voltar
          </Link>
        </EmptyState>
      </div>
    );
  }
  return <Player doc={doc.data} />;
}

function Player({ doc }: { doc: MassDoc }) {
  const sections = useMemo(() => playableSections(doc), [doc]);
  const [index, setIndex] = useState(0);
  const [showIndex, setShowIndex] = useState(false);
  const prevSections = useRef(sections);
  const bodyRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(bodyRef);
  const [store] = useState(() => new PdfStore());
  const prefs = usePrefs();
  const systemDark = useSystemDark();
  const wake = useWakeLock();

  // A refetched document keeps the same section selected.
  useEffect(() => {
    if (prevSections.current !== sections) {
      setIndex((i) => reindex(prevSections.current, sections, i));
      prevSections.current = sections;
    }
  }, [sections]);

  // Memory: keep current ±1 sections loaded, prefetch the next one.
  useEffect(() => {
    store.retain(retainedUrls(sections, index));
    for (const url of itemUrls(sections[index + 1])) void store.load(url).catch(() => {});
  }, [store, sections, index]);
  useEffect(() => () => store.clear(), [store]);

  const go = (target: number) => {
    const next = Math.min(Math.max(target, 0), sections.length - 1);
    if (next === index) return;
    setIndex(next);
    window.scrollTo({ top: 0 });
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select, dialog')) return;
      const action = keyToAction(e.key);
      if (!action) return;
      e.preventDefault();
      if (action === 'index') setShowIndex((v) => !v);
      else goRef.current(step(index, sections.length, action === 'next' ? 1 : -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, sections.length]);

  const touchStart = useRef<Point | null>(null);

  if (sections.length === 0) {
    return (
      <div className="play play--center">
        <EmptyState icon="masses" title="Nada para tocar ainda">
          <p>Adicione cifras às seções desta Missa.</p>
          <Link to={`/missas/${doc.id}`} className="btn btn--primary">
            Montar repertório
          </Link>
        </EmptyState>
      </div>
    );
  }

  const current = sections[index]!;
  const next = sections[index + 1];
  const showWakeWarning = wake === 'unsupported' || wake === 'error' || wake === 'released';
  const shownDark = (prefs.theme === 'system' ? systemDark : prefs.theme === 'dark');

  return (
    <div className={`play${prefs.invertPdf ? ' play--invert' : ''}`}>
      <header className="play__bar play__bar--top">
        <Link to={`/missas/${doc.id}`} className="icon-btn" aria-label="Sair do Modo Missa">
          <Icon name="close" />
        </Link>
        <button type="button" className="play__title" onClick={() => setShowIndex(true)} aria-label="Abrir índice">
          <span className="play__section">{sectionLabel(current.kind)}</span>
          <span className="play__position">
            {index + 1}/{sections.length}
            {showWakeWarning && <span className="play__wake" title="Este navegador não mantém a tela acesa"> · a tela pode apagar</span>}
          </span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setPrefs({ theme: toggledTheme(prefs.theme, systemDark) })}
          aria-label={shownDark ? 'Usar tema claro' : 'Usar tema escuro'}
        >
          <Icon name={shownDark ? 'sun' : 'moon'} />
        </button>
        <button type="button" className="icon-btn" onClick={() => setShowIndex(true)} aria-label="Índice">
          <Icon name="list" />
        </button>
      </header>

      <main
        ref={bodyRef}
        className="play__body"
        onTouchStart={(e) => {
          const t = e.touches[0];
          const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
          touchStart.current = e.touches.length === 1 && t && !zoomed ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const start = touchStart.current;
          const t = e.changedTouches[0];
          touchStart.current = null;
          if (!start || !t) return;
          const dir = detectSwipe(start, { x: t.clientX, y: t.clientY });
          if (dir) go(index + (dir === 'next' ? 1 : -1));
        }}
      >
        {current.items.map((item) => (
          <article key={item.id} className="play-item">
            <header className="play-item__head">
              <h2>{item.title}</h2>
              {(item.key || item.notes) && (
                <p className="play-item__meta">
                  {item.key && <span className="play-item__key">Tom {item.key}</span>}
                  {item.notes && <span>{item.notes}</span>}
                </p>
              )}
            </header>
            <PdfView store={store} url={sheetFileUrl({ id: item.sheetId, fileVersion: item.fileVersion })} width={width} title={item.title} />
          </article>
        ))}
      </main>

      <nav className="play__bar play__bar--bottom" aria-label="Navegação entre seções">
        <button type="button" className="play__nav" onClick={() => go(index - 1)} disabled={index === 0}>
          <Icon name="back" size={22} />
          Anterior
        </button>
        <button type="button" className="play__nav play__nav--next" onClick={() => go(index + 1)} disabled={!next}>
          <span className="play__nav-label">
            <span className="play__nav-hint">{next ? 'Próxima' : 'Fim'}</span>
            {next && <span className="play__nav-name">{sectionLabel(next.kind)}</span>}
          </span>
          <Icon name="next" size={22} />
        </button>
      </nav>

      <Dialog open={showIndex} title="Índice" onClose={() => setShowIndex(false)}>
        <ol className="play-index">
          {indexEntries(doc).map(({ section, position, empty }) => (
            <li key={section.id}>
              <button
                type="button"
                className={`play-index__item${position === index ? ' play-index__item--current' : ''}`}
                disabled={empty}
                onClick={() => {
                  go(position);
                  setShowIndex(false);
                }}
              >
                <span className="play-index__label">{sectionLabel(section.kind)}</span>
                <span className="play-index__songs">{empty ? 'Vazia' : section.items.map((i) => i.title).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ol>
        <label className="play-index__option">
          <span>
            <strong>Inverter cores do PDF</strong>
            <span className="muted">Fundo escuro nas cifras, para ambientes com pouca luz</span>
          </span>
          <span className="switch">
            <input type="checkbox" checked={prefs.invertPdf} onChange={(e) => setPrefs({ invertPdf: e.target.checked })} />
            <span className="switch__track" aria-hidden />
          </span>
        </label>
      </Dialog>
    </div>
  );
}
