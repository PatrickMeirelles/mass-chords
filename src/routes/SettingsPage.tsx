import { Link } from 'react-router';
import { formatMassDate } from '../../shared/dates';
import { Icon } from '../components/Icon';
import { PageHeader } from '../components/PageHeader';
import { AccountSettings } from '../features/auth/AccountSettings';
import { formatBytes } from '../features/library/logic';
import { openTutorial } from '../features/onboarding/tutorial';
import { useOfflineEntries, useRemoveOffline, useStorageEstimate } from '../offline/hooks';
import { offlineSupported } from '../offline/store';
import { setPrefs, usePrefs, type ThemePref } from '../lib/prefs';

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

function OfflineSettings() {
  const entries = useOfflineEntries();
  const estimate = useStorageEstimate();
  const remove = useRemoveOffline();
  if (!offlineSupported()) {
    return <p className="muted settings-note">Este navegador não permite guardar Missas para uso offline.</p>;
  }
  const list = [...(entries.data?.values() ?? [])].sort((a, b) => a.manifest.date.localeCompare(b.manifest.date));
  return (
    <>
      <h2 className="group-title">Offline</h2>
      <div className="card settings-group">
        <div className="settings-row">
          <span className="muted">Espaço usado neste aparelho</span>
          <strong>
            {estimate.data ? `${formatBytes(estimate.data.usage)}${estimate.data.quota ? ` de ${formatBytes(estimate.data.quota)}` : ''}` : '—'}
          </strong>
          {estimate.data && !estimate.data.persisted && (
            <span className="muted settings-hint">
              O navegador pode apagar os downloads se faltar espaço. Instalar o app na tela inicial ajuda a mantê-los.
            </span>
          )}
        </div>
        {list.length === 0 ? (
          <div className="settings-row">
            <span className="muted">Nenhuma Missa baixada. Use “Baixar para offline” no editor da Missa.</span>
          </div>
        ) : (
          list.map(({ manifest, filesPresent }) => (
            <div key={manifest.massId} className="settings-row settings-row--item">
              <Link to={`/missas/${manifest.massId}`} className="settings-row__main">
                <strong>{manifest.name}</strong>
                <span className="muted">
                  {formatMassDate(manifest.date)} · {manifest.files.length} {manifest.files.length === 1 ? 'PDF' : 'PDFs'}
                  {!filesPresent && ' · incompleta'}
                </span>
              </Link>
              <button
                type="button"
                className="btn btn--ghost btn--sm btn--ghost-danger"
                disabled={remove.isPending}
                onClick={async () => {
                  await remove.mutateAsync(manifest.massId);
                  void estimate.refetch();
                }}
              >
                Remover offline
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}

export function SettingsPage() {
  const prefs = usePrefs();
  return (
    <section>
      <PageHeader title="Ajustes" />
      <h2 className="group-title">Aparência</h2>
      <div className="card settings-group">
        <div className="settings-row">
          <span className="muted" id="theme-label">
            Tema
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby="theme-label">
            {THEMES.map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={prefs.theme === t.value}
                className={`segmented__option${prefs.theme === t.value ? ' segmented__option--active' : ''}`}
                onClick={() => setPrefs({ theme: t.value })}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <label className="settings-row settings-row--switch">
          <span>
            <strong>Inverter cores do PDF no Modo Missa</strong>
            <span className="muted"> Fundo escuro nas cifras</span>
          </span>
          <span className="switch">
            <input type="checkbox" checked={prefs.invertPdf} onChange={(e) => setPrefs({ invertPdf: e.target.checked })} />
            <span className="switch__track" aria-hidden />
          </span>
        </label>
      </div>
      <OfflineSettings />
      <AccountSettings
        beforeLogout={
          <>
            <button type="button" className="settings-row settings-row--item settings-row--link" onClick={openTutorial}>
              <span className="account">
                <Icon name="list" size={20} />
                <strong>Como usar o Cecília</strong>
              </span>
              <Icon name="next" size={18} />
            </button>
            <Link to="/sobre" className="settings-row settings-row--item settings-row--link">
              <span className="account">
                <Icon name="info" size={20} />
                <strong>Conheça o Cecília</strong>
              </span>
              <Icon name="next" size={18} />
            </Link>
          </>
        }
      />
    </section>
  );
}
