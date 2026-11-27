import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { EmptyState } from '../components/EmptyState';
import { NetworkError, SessionExpiredError } from '../lib/api';
import { useMe } from '../lib/me';
import { clearLocalData, loginPathFor, rememberedUser, rememberUser, safeReturnPath } from '../lib/session';

export type GuardDecision = 'render' | 'login' | 'wait' | 'offline-unknown';

/** Pure decision for the route guard (spec 0002, §5.6), unit-tested. */
export function guardDecision(state: { hasData: boolean; error: unknown; remembered: boolean }): GuardDecision {
  if (state.hasData) return 'render';
  if (state.error instanceof SessionExpiredError) return 'login';
  if (state.error instanceof NetworkError) return state.remembered ? 'render' : 'offline-unknown';
  if (state.error) return state.remembered ? 'render' : 'login';
  // Still loading: a remembered user sees the app right away (and offline it just works).
  return state.remembered ? 'render' : 'wait';
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe();
  const location = useLocation();
  const remembered = rememberedUser();
  const decision = guardDecision({ hasData: !!me.data, error: me.error, remembered: !!remembered });

  useEffect(() => {
    if (me.data) rememberUser(me.data);
  }, [me.data]);

  useEffect(() => {
    // The server says this session is gone: forget the account on this device.
    if (decision === 'login' && remembered) void clearLocalData();
  }, [decision, remembered]);

  if (decision === 'login') return <Navigate to={loginPathFor(location)} replace />;
  if (decision === 'wait') return <div className="page-loading" aria-busy="true" aria-label="Carregando" />;
  if (decision === 'offline-unknown') {
    return (
      <div className="content">
        <EmptyState icon="offline" title="Sem conexão">
          Conecte-se à internet para entrar na sua conta.
        </EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}

/**
 * Public pages (landing, /entrar, /cadastro) for someone who is already signed in:
 * the server decides, through the HttpOnly session cookie (`GET /api/me`). The
 * remembered user in localStorage is only a hint for opening the app offline.
 */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { hash, search } = useLocation();
  const me = useMe();
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  useEffect(() => {
    if (me.data) rememberUser(me.data);
  }, [me.data]);

  // A link to a landing section (e.g. "/#santa-cecilia" from /sobre) stays on the landing.
  if (hash) return <>{children}</>;
  if (me.data || (offline && rememberedUser())) {
    return <Navigate to={safeReturnPath(new URLSearchParams(search).get('volta'))} replace />;
  }
  return <>{children}</>;
}
