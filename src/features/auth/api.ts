import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { LoginBody, MeResponse, ResetBody, SignupBody } from '../../../shared/auth';
import { apiFetch, apiJson } from '../../lib/api';
import { clearLocalData, rememberedUser, rememberUser } from '../../lib/session';
import { markTutorialPending } from '../onboarding/tutorial';

const sessionUserSchema = z.object({ id: z.string(), email: z.string(), displayName: z.string() });
type SessionUser = z.infer<typeof sessionUserSchema>;

const post = (body?: unknown, method = 'POST'): RequestInit => ({
  method,
  headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** After login/sign-up: wipe the previous account's local data if it was someone else. */
async function onSignedIn(qc: ReturnType<typeof useQueryClient>, user: SessionUser) {
  const previous = rememberedUser();
  if (previous && previous.id !== user.id) await clearLocalData();
  qc.clear();
  rememberUser(user);
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginBody) => apiJson(sessionUserSchema, '/api/auth/login', post(body)),
    onSuccess: (user) => onSignedIn(qc, user),
  });
}

export function useSignup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SignupBody) => apiJson(sessionUserSchema, '/api/auth/signup', post(body)),
    onSuccess: async (user) => {
      await onSignedIn(qc, user);
      markTutorialPending(); // welcome tutorial, spec 0003
    },
  });
}

/** Logout (this device or all): the server session goes, then everything local. */
export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (everywhere: boolean) => {
      await apiFetch(everywhere ? '/api/auth/logout-all' : '/api/auth/logout', post()).catch(() => {
        // Already expired or offline: still forget everything on this device.
      });
    },
    onSettled: async () => {
      await clearLocalData();
      qc.clear();
    },
  });
}

export function useUpdateName() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string) => apiFetch('/api/me', post({ displayName }, 'PATCH')),
    onSuccess: (_res, displayName) => {
      qc.setQueryData<MeResponse>(['me'], (me) => (me ? { ...me, displayName } : me));
      const remembered = rememberedUser();
      if (remembered) rememberUser({ ...remembered, displayName });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => apiFetch('/api/me/password', post(body)),
  });
}

/** Always "ok" for any email (the server never says whether the account exists). */
export function useForgotPassword() {
  return useMutation({ mutationFn: (email: string) => apiFetch('/api/auth/forgot', post({ email })) });
}

/** New password from the emailed link; logs this device in. */
export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ResetBody) => apiJson(sessionUserSchema, '/api/auth/reset', post(body)),
    onSuccess: (user) => onSignedIn(qc, user),
  });
}
