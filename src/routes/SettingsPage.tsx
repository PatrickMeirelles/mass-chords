import { PageHeader } from '../components/PageHeader';
import { useMe } from '../lib/me';

export function SettingsPage() {
  const me = useMe();
  return (
    <section>
      <PageHeader title="Ajustes" />
      <div className="card settings-group">
        <div className="settings-row">
          <span className="muted">Conectado como</span>
          <strong>{me.isPending ? 'Carregando…' : me.data ? me.data.email : 'Indisponível'}</strong>
        </div>
      </div>
    </section>
  );
}
