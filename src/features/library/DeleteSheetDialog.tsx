import { useEffect, useState } from 'react';
import { sheetInUseSchema, type MassRef, type Sheet } from '../../../shared/sheets';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { ApiRequestError } from '../../lib/api';
import { showToast } from '../../lib/toast';
import { useDeleteSheet } from './api';

const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });

export function DeleteSheetDialog({ sheet, onClose }: { sheet: Sheet | null; onClose: () => void }) {
  const remove = useDeleteSheet();
  const [inUse, setInUse] = useState<MassRef[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInUse(null);
    setError(null);
  }, [sheet]);

  const confirm = async () => {
    if (!sheet) return;
    try {
      await remove.mutateAsync(sheet.id);
      showToast(`“${sheet.title}” excluída`);
      onClose();
    } catch (err) {
      const body = err instanceof ApiRequestError ? sheetInUseSchema.safeParse(err.body) : null;
      if (body?.success) setInUse(body.data.masses);
      else setError(err instanceof ApiRequestError ? err.message : 'Não foi possível excluir.');
    }
  };

  return (
    <Dialog
      open={sheet !== null}
      title={inUse ? 'Cifra em uso' : 'Excluir cifra?'}
      onClose={() => !remove.isPending && onClose()}
      footer={
        inUse ? (
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Entendi
          </button>
        ) : (
          <>
            <button type="button" className="btn btn--ghost" onClick={onClose} disabled={remove.isPending}>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={confirm} disabled={remove.isPending}>
              {remove.isPending ? <span className="spinner" aria-hidden /> : <Icon name="trash" size={18} />}
              Excluir
            </button>
          </>
        )
      }
    >
      {inUse ? (
        <>
          <p>
            <strong>{sheet?.title}</strong> está nestas Missas. Tire a cifra delas antes de excluir:
          </p>
          <ul className="mass-refs">
            {inUse.map((m) => (
              <li key={m.id}>
                <span>{m.name}</span>
                <span className="muted">{formatDate(m.date)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          <strong>{sheet?.title}</strong> e o PDF serão excluídos de vez. Isso não pode ser desfeito.
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
