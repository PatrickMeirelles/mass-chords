import { PageHeader } from '../components/PageHeader';
import { useMe } from '../lib/me';
import { setPrefs, usePrefs, type ThemePref } from '../lib/prefs';

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

export function SettingsPage() {
  const me = useMe();
  const prefs = usePrefs();
  return (
    <section>
      <PageHeader title="Ajustes" />
      <div className="card settings-group">
        <div className="settings-row">
          <span className="muted">Conectado como</span>
          <strong>{me.isPending ? 'Carregando…' : me.data ? me.data.email : 'Indisponível'}</strong>
        </div>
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
    </section>
  );
}
