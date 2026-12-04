import { useQuery } from '@tanstack/react-query';
import { fetchSystemStatus } from '../services/api';

export function useSystemStatus() {
  return useQuery({
    queryKey: ['system', 'status'],
    queryFn: ({ signal }) => fetchSystemStatus(signal),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
