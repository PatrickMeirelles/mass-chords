import { Icon } from '../../components/Icon';
import type { SaveStatus } from './autosave';

const LABELS: Record<SaveStatus, string> = {
  idle: 'Salvo',
  pending: 'Salvando…',
  saving: 'Salvando…',
  saved: 'Salvo',
  error: 'Erro ao salvar',
  conflict: 'Atualizada',
};

export function SaveStatusPill({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === 'error') {
    return (
      <button type="button" className="status-pill status-pill--error" onClick={onRetry} title="Tentar de novo">
        <Icon name="alert" size={14} />
        {LABELS.error} · tentar de novo
      </button>
    );
  }
  const busy = status === 'pending' || status === 'saving';
  return (
    <span className={`status-pill${busy ? ' status-pill--busy' : ''}`} role="status" aria-live="polite">
      {busy ? <span className="spinner spinner--sm" aria-hidden /> : <Icon name="check" size={14} />}
      {LABELS[status]}
    </span>
  );
}
