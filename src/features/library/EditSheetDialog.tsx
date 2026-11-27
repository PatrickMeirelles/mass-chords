import { useEffect, useId, useState } from 'react';
import type { Sheet } from '../../../shared/sheets';
import { Dialog } from '../../components/Dialog';
import { ApiRequestError } from '../../lib/api';
import { showToast } from '../../lib/toast';
import { useUpdateSheet } from './api';
import { TagInput } from './TagInput';
import { useKnownTags } from './useKnownTags';

export function EditSheetDialog({ sheet, onClose }: { sheet: Sheet | null; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const update = useUpdateSheet();
  const known = useKnownTags();

  useEffect(() => {
    if (!sheet) return;
    setTitle(sheet.title);
    setTags(sheet.tags);
    setError(null);
  }, [sheet]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheet) return;
    if (!title.trim()) return setError('Informe um título.');
    try {
      await update.mutateAsync({ id: sheet.id, patch: { title, tags } });
      showToast('Alterações salvas');
      onClose();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Não foi possível salvar. Tente de novo.');
    }
  };

  return (
    <Dialog
      open={sheet !== null}
      title="Editar cifra"
      onClose={() => !update.isPending && onClose()}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={update.isPending}>
            Cancelar
          </button>
          <button type="submit" form="edit-sheet-form" className="btn btn--primary" disabled={update.isPending}>
            {update.isPending && <span className="spinner" aria-hidden />}
            Salvar
          </button>
        </>
      }
    >
      <form id="edit-sheet-form" className="form" onSubmit={submit}>
        <div className="field">
          <label htmlFor={titleId}>Título</label>
          <input id={titleId} className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <TagInput value={tags} onChange={setTags} known={known} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
