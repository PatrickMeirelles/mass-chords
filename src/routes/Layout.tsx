import { Link, Outlet, useLocation } from 'react-router';
import { APP_NAME } from '../../shared/app';
import { Icon, type IconName } from '../components/Icon';
import { Toaster } from '../components/Toaster';
import { SessionExpiredError } from '../lib/api';
import { useMe } from '../lib/me';
import { useOnline } from '../lib/online';
import { reauthenticate } from '../lib/reauth';
import { applyUpdate, useUpdateAvailable } from '../offline/register';

const NAV: { to: string; label: string; icon: IconName; match: (path: string) => boolean }[] = [
  { to: '/', label: 'Missas', icon: 'masses', match: (p) => p === '/' || p.startsWith('/missas') },
  { to: '/biblioteca', label: 'Biblioteca', icon: 'library', match: (p) => p.startsWith('/biblioteca') },
  { to: '/ajustes', label: 'Ajustes', icon: 'settings', match: (p) => p.startsWith('/ajustes') },
];

function SessionBanner() {
  const me = useMe();
  if (!(me.error instanceof SessionExpiredError)) return null;
  return (
    <button type="button" className="banner banner--warning" onClick={() => reauthenticate()}>
      <Icon name="alert" size={18} />
      {me.error.message}
    </button>
  );
}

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
  return (
    <div className="shell">
      <nav className="nav" aria-label="Principal">
        <span className="nav__brand">
          <span className="nav__logo">
            <Icon name="masses" size={18} />
          </span>
          {APP_NAME}
        </span>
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
        <SessionBanner />
        <StatusBanners />
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
