import { Icon } from '../../components/Icon';
import type { OfflineStatus } from '../../offline/manifest';

export function OfflineBadge({ status }: { status: OfflineStatus }) {
  if (status === 'none') return null;
  return status === 'available' ? (
    <span className="badge badge--ok" title="Disponível offline">
      <Icon name="cloudCheck" size={14} /> Offline
    </span>
  ) : (
    <span className="badge badge--warn" title="A Missa mudou desde o download">
      <Icon name="refresh" size={14} /> Desatualizada
    </span>
  );
}
