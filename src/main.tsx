import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ApiRequestError, SessionExpiredError } from './lib/api';
import { registerServiceWorker } from './offline/register';
import { AboutPage } from './routes/AboutPage';
import { ForgotPasswordPage } from './routes/ForgotPasswordPage';
import { LandingPage } from './routes/LandingPage';
import { ResetPasswordPage } from './routes/ResetPasswordPage';
import { Layout } from './routes/Layout';
import { LoginPage } from './routes/LoginPage';
import { RedirectIfSignedIn, RequireAuth } from './routes/RequireAuth';
import { SignupPage } from './routes/SignupPage';
import { LibraryPage } from './routes/LibraryPage';
import { MassEditorPage } from './routes/MassEditorPage';
import { MassesPage } from './routes/MassesPage';
import { PlayPage } from './routes/PlayPage';
import { SettingsPage } from './routes/SettingsPage';
import './styles.css';

registerServiceWorker();

// Any call answering "not signed in" makes the route guard re-check the session,
// which sends the person to /entrar (spec 0002, §5.6).
// (Not for the `me` query itself: that would refetch it in a loop.)
const recheckSession = (err: unknown) => {
  if (err instanceof SessionExpiredError) void queryClient.invalidateQueries({ queryKey: ['me'] });
};

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (err, query) => query.queryKey[0] !== 'me' && recheckSession(err) }),
  mutationCache: new MutationCache({ onError: recheckSession }),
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
  // Public pages (spec 0002).
  {
    path: '/',
    element: (
      <RedirectIfSignedIn>
        <LandingPage />
      </RedirectIfSignedIn>
    ),
  },
  {
    path: '/entrar',
    element: (
      <RedirectIfSignedIn>
        <LoginPage />
      </RedirectIfSignedIn>
    ),
  },
  {
    path: '/cadastro',
    element: (
      <RedirectIfSignedIn>
        <SignupPage />
      </RedirectIfSignedIn>
    ),
  },
  { path: '/sobre', element: <AboutPage /> },
  { path: '/esqueci-senha', element: <ForgotPasswordPage /> },
  { path: '/redefinir-senha', element: <ResetPasswordPage /> },
  {
    path: '/missas/:id/tocar',
    element: (
      <RequireAuth>
        <PlayPage />
      </RequireAuth>
    ),
  },
  {
    element: (
      <RequireAuth>
        <Layout />
      </RequireAuth>
    ),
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
