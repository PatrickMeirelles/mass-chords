import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { massDocSchema, massListSchema, versionConflictSchema, type CreateMassInput, type MassDoc, type PutMassInput } from '../../../shared/masses';
import { apiFetch, apiJson, ApiRequestError } from '../../lib/api';
import { SaveConflict } from './autosave';

export const massKeys = {
  list: ['masses'] as const,
  doc: (id: string) => ['masses', id] as const,
};

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export function useMasses() {
  return useQuery({ queryKey: massKeys.list, queryFn: () => apiJson(massListSchema, '/api/masses') });
}

export function useMassDoc(id: string) {
  return useQuery({
    queryKey: massKeys.doc(id),
    queryFn: () => apiJson(massDocSchema, `/api/masses/${encodeURIComponent(id)}`),
    // The editor owns the document while open; don't refetch under the user's fingers.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

/** PUT the whole document; throws SaveConflict(latestDoc) on 409. */
export async function putMass(id: string, body: PutMassInput): Promise<MassDoc> {
  try {
    return await apiJson(massDocSchema, `/api/masses/${encodeURIComponent(id)}`, json('PUT', body));
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 409) {
      const parsed = versionConflictSchema.safeParse(err.body);
      if (parsed.success) throw new SaveConflict(parsed.data.mass);
    }
    throw err;
  }
}

export function useCreateMass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMassInput) => apiJson(massDocSchema, '/api/masses', json('POST', input)),
    onSuccess: (doc) => {
      qc.setQueryData(massKeys.doc(doc.id), doc);
      return qc.invalidateQueries({ queryKey: massKeys.list, exact: true });
    },
  });
}

export function useDuplicateMass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiJson(massDocSchema, `/api/masses/${encodeURIComponent(id)}/duplicate`, json('POST', {})),
    onSuccess: (doc) => {
      qc.setQueryData(massKeys.doc(doc.id), doc);
      return qc.invalidateQueries({ queryKey: massKeys.list, exact: true });
    },
  });
}

export function useDeleteMass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiFetch(`/api/masses/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: massKeys.doc(id) });
      return qc.invalidateQueries({ queryKey: massKeys.list, exact: true });
    },
  });
}
