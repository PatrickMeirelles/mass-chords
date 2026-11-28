import { Link, Outlet, useLocation } from 'react-router';
import { APP_SHORT_NAME } from '../../shared/app';
import { Icon, type IconName } from '../components/Icon';
import { Toaster } from '../components/Toaster';
import { TutorialDialog } from '../features/onboarding/TutorialDialog';
import { useOnline } from '../lib/online';
import { useRobots } from '../lib/robots';
import { applyUpdate, useUpdateAvailable } from '../offline/register';

const NAV: { to: string; label: string; icon: IconName; match: (path: string) => boolean }[] = [
  { to: '/missas', label: 'Missas', icon: 'masses', match: (p) => p.startsWith('/missas') },
  { to: '/biblioteca', label: 'Biblioteca', icon: 'library', match: (p) => p.startsWith('/biblioteca') },
  { to: '/ajustes', label: 'Ajustes', icon: 'settings', match: (p) => p.startsWith('/ajustes') },
];

function StatusBanners() {
  const online = useOnline();
  const update = useUpdateAvailable();
  return (
    <>
      {!online && (
        <div className="banner banner--offline" role="status">
          <Icon name="offline" size={18} />
          <span>Você está offline. Missas baixadas continuam disponíveis; edição desativada.</span>
        </div>
      )}
      {update && (
        <button type="button" className="banner banner--info" onClick={applyUpdate}>
          <Icon name="upload" size={18} />
          <span>Nova versão disponível — toque para atualizar</span>
        </button>
      )}
    </>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  useRobots(false);
  return (
    <div className="shell">
      <nav className="nav" aria-label="Principal">
        <Link to="/missas" className="nav__brand" aria-label="Cecília — Missas">
          <span className="nav__logo">
            <Icon name="masses" size={18} />
          </span>
          {APP_SHORT_NAME}
        </Link>
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`nav__link${item.match(pathname) ? ' active' : ''}`}
            aria-current={item.match(pathname) ? 'page' : undefined}
          >
            <span className="nav__icon">
              <Icon name={item.icon} size={22} />
            </span>
            <span className="nav__label">{item.label}</span>
          </Link>
        ))}
      </nav>
      <main className="content">
        <StatusBanners />
        <Outlet />
      </main>
      <Toaster />
      <TutorialDialog />
    </div>
  );
}
