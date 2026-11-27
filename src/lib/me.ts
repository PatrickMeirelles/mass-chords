import { useQuery } from '@tanstack/react-query';
import { meResponseSchema } from '../../shared/api';
import { apiJson } from './api';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => apiJson(meResponseSchema, '/api/me'),
    staleTime: 5 * 60_000,
  });
}
