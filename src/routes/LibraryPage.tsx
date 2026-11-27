import { useMemo, useState } from 'react';
import type { Sheet } from '../../shared/sheets';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { PageHeader } from '../components/PageHeader';
import { useSheets, useTags } from '../features/library/api';
import { DeleteSheetDialog } from '../features/library/DeleteSheetDialog';
import { EditSheetDialog } from '../features/library/EditSheetDialog';
import { sortSheets } from '../features/library/logic';
import { SheetCard } from '../features/library/SheetCard';
import { UploadDialog } from '../features/library/UploadDialog';
import { useDebounced } from '../lib/useDebounced';
import { useOnline } from '../lib/online';

export function LibraryPage() {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<Sheet | null>(null);
  const [deleting, setDeleting] = useState<Sheet | null>(null);

  const online = useOnline();
  const q = useDebounced(query, 250);
  const sheets = useSheets(q, tag);
  const tags = useTags();
  const list = useMemo(() => sortSheets(sheets.data?.sheets ?? []), [sheets.data]);
  const filtering = q.trim() !== '' || tag !== null;

  const uploadButton = (
    <button type="button" className="btn btn--primary" onClick={() => setUploading(true)} disabled={!online}>
      <Icon name="upload" size={18} />
      Enviar PDF
    </button>
  );

  return (
    <section>
      <PageHeader
        title="Biblioteca"
        subtitle={sheets.data ? `${list.length} ${list.length === 1 ? 'cifra' : 'cifras'}${filtering ? ' encontradas' : ''}` : ' '}
        action={uploadButton}
      />

      <div className="toolbar">
        <label className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título ou tag"
            aria-label="Buscar cifras"
            enterKeyHint="search"
          />
        </label>
        {tags.data && tags.data.tags.length > 0 && (
          <div className="chips chips--scroll" role="group" aria-label="Filtrar por tag">
            <button type="button" className={`chip${tag === null ? ' chip--active' : ''}`} onClick={() => setTag(null)}>
              Todas
            </button>
            {tags.data.tags.map((t) => (
              <button
                key={t.tag}
                type="button"
                className={`chip${tag === t.tag ? ' chip--active' : ''}`}
                aria-pressed={tag === t.tag}
                onClick={() => setTag(tag === t.tag ? null : t.tag)}
              >
                {t.tag}
                <span className="chip__count">{t.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {sheets.isPending ? (
        <ul className="list" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="card skeleton" />
          ))}
        </ul>
      ) : sheets.isError && !sheets.data ? (
        <EmptyState icon="alert" title="Não foi possível carregar a biblioteca">
          <button type="button" className="btn btn--ghost" onClick={() => sheets.refetch()}>
            Tentar de novo
          </button>
        </EmptyState>
      ) : list.length === 0 ? (
        filtering ? (
          <EmptyState icon="search" title="Nenhuma cifra encontrada">
            <p>Tente outra palavra ou limpe o filtro de tag.</p>
          </EmptyState>
        ) : (
          <EmptyState icon="library" title="Sua biblioteca está vazia">
            <p>Envie os PDFs das suas cifras para montar as Missas.</p>
            {uploadButton}
          </EmptyState>
        )
      ) : (
        <ul className="list">
          {list.map((sheet) => (
            <SheetCard key={sheet.id} sheet={sheet} onEdit={setEditing} onDelete={setDeleting} onTagClick={setTag} />
          ))}
        </ul>
      )}

      <UploadDialog open={uploading} onClose={() => setUploading(false)} />
      <EditSheetDialog sheet={editing} onClose={() => setEditing(null)} />
      <DeleteSheetDialog sheet={deleting} onClose={() => setDeleting(null)} />
    </section>
  );
}
