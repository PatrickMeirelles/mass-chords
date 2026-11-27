import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { nextSunday } from '../../../shared/dates';
import { Dialog } from '../../components/Dialog';
import { ApiRequestError } from '../../lib/api';
import { useCreateMass } from './api';

export function NewMassDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [date, setDate] = useState(nextSunday);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateMass();
  const navigate = useNavigate();
  const nameId = useId();
  const dateId = useId();

  useEffect(() => {
    if (!open) return;
    setName('');
    setDate(nextSunday());
    setError(null);
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Informe o nome da Missa.');
    try {
      const doc = await create.mutateAsync({ name, date });
      onClose();
      navigate(`/missas/${doc.id}`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Não foi possível criar. Tente de novo.');
    }
  };

  return (
    <Dialog
      open={open}
      title="Nova Missa"
      onClose={() => !create.isPending && onClose()}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={create.isPending}>
            Cancelar
          </button>
          <button type="submit" form="new-mass-form" className="btn btn--primary" disabled={create.isPending}>
            {create.isPending && <span className="spinner" aria-hidden />}
            Criar
          </button>
        </>
      }
    >
      <form id="new-mass-form" className="form" onSubmit={submit}>
        <div className="field">
          <label htmlFor={nameId}>Nome</label>
          <input id={nameId} className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="ex.: 1º Domingo do Advento" autoFocus />
        </div>
        <div className="field">
          <label htmlFor={dateId}>Data</label>
          <input id={dateId} className="input" type="date" value={date} required onChange={(e) => setDate(e.target.value)} />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
