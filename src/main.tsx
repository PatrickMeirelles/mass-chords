import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ApiRequestError, SessionExpiredError } from './lib/api';
import { stripReauthParam } from './lib/reauth';
import { registerServiceWorker } from './offline/register';
import { AuthPlaceholderPage } from './routes/AuthPlaceholderPage';
import { LandingPage } from './routes/LandingPage';
import { Layout } from './routes/Layout';
import { LibraryPage } from './routes/LibraryPage';
import { MassEditorPage } from './routes/MassEditorPage';
import { MassesPage } from './routes/MassesPage';
import { PlayPage } from './routes/PlayPage';
import { SettingsPage } from './routes/SettingsPage';
import './styles.css';

stripReauthParam();
registerServiceWorker();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Run queries even when the browser says "offline": the service worker
      // answers downloaded Masses from the cache.
      networkMode: 'offlineFirst',
      retry: (count, err) =>
        !(err instanceof SessionExpiredError) && !(err instanceof ApiRequestError && err.status < 500) && count < 2,
    },
  },
});

const router = createBrowserRouter([
  // Modo Missa is full screen, outside the app shell.
  { path: '/missas/:id/tocar', element: <PlayPage /> },
  // Public pages (spec 0002): landing and, for now, placeholders for the account screens.
  { path: '/', element: <LandingPage /> },
  { path: '/entrar', element: <AuthPlaceholderPage title="Entrar" /> },
  { path: '/cadastro', element: <AuthPlaceholderPage title="Criar conta" /> },
  {
    element: <Layout />,
    children: [
      { path: '/missas', element: <MassesPage /> },
      { path: '/missas/:id', element: <MassEditorPage /> },
      { path: '/biblioteca', element: <LibraryPage /> },
      { path: '/ajustes', element: <SettingsPage /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
