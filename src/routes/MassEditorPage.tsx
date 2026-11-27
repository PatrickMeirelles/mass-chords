import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { MassDoc } from '../../shared/masses';
import { sectionLabel, type SectionKind } from '../../shared/sections';
import { addItem, countItems, moveItem, moveSection, removeItem, setSectionHidden, updateItem } from '../../shared/setlist';
import { Dialog } from '../components/Dialog';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { useDeleteMass, useDuplicateMass, useMassDoc } from '../features/masses/api';
import { rememberRecent } from '../features/masses/picker-logic';
import { SaveStatusPill } from '../features/masses/SaveStatusPill';
import { SectionCard } from '../features/masses/SectionCard';
import { SheetPicker } from '../features/masses/SheetPicker';
import { useMassEditor } from '../features/masses/useMassEditor';
import { OfflineControls } from '../features/masses/OfflineControls';
import { useOnline } from '../lib/online';
import { ApiRequestError } from '../lib/api';
import { showToast } from '../lib/toast';

const newId = () => crypto.randomUUID();

export function MassEditorPage() {
  const { id = '' } = useParams();
  const doc = useMassDoc(id);

  if (doc.isPending) {
    return (
      <ul className="list" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="card skeleton skeleton--tall" />
        ))}
      </ul>
    );
  }
  if (doc.isError || !doc.data) {
    const notFound = doc.error instanceof ApiRequestError && doc.error.status === 404;
    return (
      <EmptyState icon="alert" title={notFound ? 'Missa não encontrada' : 'Não foi possível carregar a Missa'}>
        <Link to="/missas" className="btn btn--ghost">
          Voltar para Missas
        </Link>
      </EmptyState>
    );
  }
  // key: a different Mass gets a fresh editor state.
  return <MassEditor key={doc.data.id} doc={doc.data} />;
}

function MassEditor({ doc }: { doc: MassDoc }) {
  const { mass, update, status, conflict, dismissConflict, retry, flush } = useMassEditor(doc);
  const [pickerFor, setPickerFor] = useState<SectionKind | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const navigate = useNavigate();
  const duplicate = useDuplicateMass();
  const remove = useDeleteMass();
  const online = useOnline();
  const readOnly = !online; // spec §8.2: editing is disabled while offline

  const onDuplicate = async () => {
    try {
      const copy = await duplicate.mutateAsync(doc.id);
      showToast('Missa duplicada');
      navigate(`/missas/${copy.id}`);
    } catch {
      showToast('Não foi possível duplicar', 'error');
    }
  };

  const onDelete = async () => {
    try {
      await remove.mutateAsync(doc.id);
      showToast('Missa excluída');
      navigate('/missas');
    } catch {
      showToast('Não foi possível excluir', 'error');
    }
  };

  const total = countItems(mass.sections);

  return (
    <section className="editor">
      <div className="editor__top">
        <Link to="/missas" className="back-link">
          <Icon name="back" size={18} /> Missas
        </Link>
        <SaveStatusPill status={status} onRetry={retry} />
      </div>

      {conflict && (
        <div className="banner banner--warning" role="alert">
          <Icon name="alert" size={18} />
          <span>Esta Missa foi alterada em outro aparelho. Mostrando a versão mais recente.</span>
          <button type="button" className="icon-btn icon-btn--sm" onClick={dismissConflict} aria-label="Fechar aviso">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      <div className="editor__head card">
        <input
          className="editor__name"
          value={mass.name}
          maxLength={120}
          aria-label="Nome da Missa"
          placeholder="Nome da Missa"
          disabled={readOnly}
          onChange={(e) => {
            const name = e.target.value;
            update((m) => ({ ...m, name }));
          }}
        />
        <div className="editor__meta">
          <label className="date-field">
            <Icon name="calendar" size={16} />
            <input
              type="date"
              value={mass.date}
              required
              aria-label="Data da Missa"
              disabled={readOnly}
              onChange={(e) => {
                const date = e.target.value;
                if (date) update((m) => ({ ...m, date }));
              }}
            />
          </label>
          <span className="muted">
            · {total} {total === 1 ? 'cifra' : 'cifras'}
          </span>
        </div>
        <div className="editor__actions">
          <Link
            to={`/missas/${doc.id}/tocar`}
            className="btn btn--primary btn--sm"
            onClick={async (e) => {
              // Save pending edits first so Modo Missa opens the latest version.
              e.preventDefault();
              await flush().catch(() => {});
              navigate(`/missas/${doc.id}/tocar`);
            }}
          >
            <Icon name="play" size={16} /> Tocar
          </Link>
          <OfflineControls massId={doc.id} version={doc.version} beforeDownload={() => flush().catch(() => {})} />
          <button type="button" className="btn btn--ghost btn--sm" onClick={onDuplicate} disabled={duplicate.isPending || readOnly}>
            <Icon name="copy" size={16} /> Duplicar
          </button>
          <button type="button" className="btn btn--ghost btn--sm btn--ghost-danger" onClick={() => setConfirmDelete(true)} disabled={readOnly}>
            <Icon name="trash" size={16} /> Excluir
          </button>
        </div>
      </div>

      <ol className="sections">
        {mass.sections.map((section, idx) => (
          <SectionCard
            key={section.id}
            section={section}
            isFirst={idx === 0}
            isLast={idx === mass.sections.length - 1}
            disabled={readOnly}
            onMove={(dir) => update((m) => moveSection(m, section.kind, dir))}
            onToggleHidden={(hidden) => update((m) => setSectionHidden(m, section.kind, hidden))}
            onAdd={() => setPickerFor(section.kind)}
            onMoveItem={(itemId, dir) => update((m) => moveItem(m, section.kind, itemId, dir))}
            onRemoveItem={(itemId) => update((m) => removeItem(m, section.kind, itemId))}
            onUpdateItem={(itemId, patch) => update((m) => updateItem(m, section.kind, itemId, patch))}
          />
        ))}
      </ol>

      <SheetPicker
        open={pickerFor !== null}
        sectionLabel={pickerFor ? sectionLabel(pickerFor) : ''}
        onClose={() => setPickerFor(null)}
        onPick={(sheet) => {
          if (!pickerFor) return;
          update((m) => addItem(m, pickerFor, sheet, newId));
          rememberRecent(sheet.id);
          setPickerFor(null);
        }}
      />

      <Dialog
        open={confirmDelete}
        title="Excluir Missa?"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={onDelete} disabled={remove.isPending}>
              <Icon name="trash" size={18} /> Excluir
            </button>
          </>
        }
      >
        <p>
          <strong>{mass.name}</strong> será excluída de vez. As cifras continuam na biblioteca.
        </p>
      </Dialog>
    </section>
  );
}
