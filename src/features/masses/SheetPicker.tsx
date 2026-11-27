import { useMemo, useState } from 'react';
import type { Sheet } from '../../../shared/sheets';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { useSheets } from '../library/api';
import { filterSheets, loadRecent, orderForPicker } from './picker-logic';

interface PickerListProps {
  sheets: readonly Sheet[];
  recentIds: readonly string[];
  onPick: (sheet: Sheet) => void;
}

/** Search + tag chips + list. Presentational, so it can be tested without the API. */
export function SheetPickerList({ sheets, recentIds, onPick }: PickerListProps) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sheets) for (const t of s.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([t]) => t);
  }, [sheets]);

  const filtering = query.trim() !== '' || tag !== null;
  const matches = filterSheets(sheets, query, tag);
  const { recent, others } = orderForPicker(matches, filtering ? [] : recentIds);

  const row = (sheet: Sheet) => (
    <li key={sheet.id}>
      <button type="button" className="picker__item" onClick={() => onPick(sheet)}>
        <span className="picker__thumb">
          <Icon name="file" size={18} />
        </span>
        <span className="picker__text">
          <span className="picker__title">{sheet.title}</span>
          {sheet.tags.length > 0 && <span className="picker__tags">{sheet.tags.join(' · ')}</span>}
        </span>
        <Icon name="plus" size={20} className="picker__add" />
      </button>
    </li>
  );

  return (
    <div className="picker">
      <label className="search">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar cifra"
          aria-label="Buscar cifra"
          enterKeyHint="search"
        />
      </label>
      {tags.length > 0 && (
        <div className="chips chips--scroll" role="group" aria-label="Filtrar por tag">
          {tags.map((t) => (
            <button key={t} type="button" className={`chip${tag === t ? ' chip--active' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              {t}
            </button>
          ))}
        </div>
      )}

      {matches.length === 0 ? (
        <p className="picker__empty">{sheets.length ? 'Nenhuma cifra encontrada.' : 'Sua biblioteca está vazia. Envie PDFs na aba Biblioteca.'}</p>
      ) : (
        <>
          {recent.length > 0 && (
            <>
              <h3 className="picker__heading">Usadas recentemente</h3>
              <ul className="picker__list" aria-label="Usadas recentemente">
                {recent.map(row)}
              </ul>
              <h3 className="picker__heading">Todas</h3>
            </>
          )}
          <ul className="picker__list" aria-label="Cifras">
            {others.map(row)}
          </ul>
        </>
      )}
    </div>
  );
}

export function SheetPicker({ open, sectionLabel, onPick, onClose }: { open: boolean; sectionLabel: string; onPick: (sheet: Sheet) => void; onClose: () => void }) {
  const sheets = useSheets('', null);
  return (
    <Dialog open={open} title={`Adicionar em ${sectionLabel}`} onClose={onClose}>
      {sheets.isPending ? (
        <div className="picker__loading">
          <span className="spinner" aria-hidden /> Carregando cifras…
        </div>
      ) : (
        <SheetPickerList key={String(open)} sheets={sheets.data?.sheets ?? []} recentIds={open ? loadRecent() : []} onPick={onPick} />
      )}
    </Dialog>
  );
}
