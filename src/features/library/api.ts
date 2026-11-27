import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sheetListSchema, sheetSchema, tagListSchema, type SheetPatch } from '../../../shared/sheets';
import { apiFetch, apiJson } from '../../lib/api';

export const libraryKeys = {
  all: ['sheets'] as const,
  list: (q: string, tag: string | null) => ['sheets', 'list', { q, tag }] as const,
  tags: ['tags'] as const,
};

export function useSheets(q: string, tag: string | null) {
  return useQuery({
    queryKey: libraryKeys.list(q, tag),
    queryFn: () => {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (tag) params.set('tag', tag);
      const qs = params.toString();
      return apiJson(sheetListSchema, `/api/sheets${qs ? `?${qs}` : ''}`);
    },
    placeholderData: (prev) => prev,
  });
}

export function useTags() {
  return useQuery({ queryKey: libraryKeys.tags, queryFn: () => apiJson(tagListSchema, '/api/tags') });
}

function useInvalidateLibrary() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: libraryKeys.all }), qc.invalidateQueries({ queryKey: libraryKeys.tags })]);
}

export function useUploadSheet() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (input: { file: File; title: string; tags: string[] }) => {
      const form = new FormData();
      form.set('file', input.file);
      form.set('title', input.title);
      input.tags.forEach((t) => form.append('tags', t));
      return apiJson(sheetSchema, '/api/sheets', { method: 'POST', body: form });
    },
    onSuccess: invalidate,
  });
}

export function useUpdateSheet() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SheetPatch }) =>
      apiJson(sheetSchema, `/api/sheets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }),
    onSuccess: invalidate,
  });
}

export function useDeleteSheet() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiFetch(`/api/sheets/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    onSuccess: invalidate,
  });
}
