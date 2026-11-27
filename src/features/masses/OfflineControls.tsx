import { Icon } from '../../components/Icon';
import { useOnline } from '../../lib/online';
import { showToast } from '../../lib/toast';
import { statusOf, useDownloadMass, useOfflineEntries, useRemoveOffline } from '../../offline/hooks';
import { offlineSupported } from '../../offline/store';

/** "Baixar para offline" / progress / "Disponível offline" / "Atualizar" (spec 0001, §9). */
export function OfflineControls({ massId, version, beforeDownload }: { massId: string; version: number; beforeDownload?: () => Promise<void> }) {
  const online = useOnline();
  const entries = useOfflineEntries();
  const download = useDownloadMass();
  const remove = useRemoveOffline();
  if (!offlineSupported()) return null;

  const status = statusOf(entries.data, massId, online ? version : undefined);

  const start = async () => {
    try {
      await beforeDownload?.();
      await download.mutateAsync(massId);
      showToast('Missa disponível offline');
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : 'Não foi possível baixar', 'error');
    }
  };

  if (download.isPending) {
    const p = download.progress;
    return (
      <span className="btn btn--ghost btn--sm btn--static" role="status" aria-live="polite">
        <span className="spinner spinner--sm" aria-hidden />
        {p && p.total > 0 ? `Baixando ${p.done} de ${p.total}…` : 'Baixando…'}
      </span>
    );
  }

  if (status === 'available') {
    return (
      <span className="offline-ok">
        <span className="badge badge--ok">
          <Icon name="cloudCheck" size={14} /> Disponível offline
        </span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => remove.mutate(massId)} disabled={remove.isPending}>
          Remover
        </button>
      </span>
    );
  }

  return (
    <button type="button" className={`btn btn--sm ${status === 'stale' ? 'btn--warn' : 'btn--ghost'}`} onClick={start} disabled={!online}>
      <Icon name={status === 'stale' ? 'refresh' : 'download'} size={16} />
      {status === 'stale' ? 'Atualizar offline' : 'Baixar para offline'}
    </button>
  );
}
