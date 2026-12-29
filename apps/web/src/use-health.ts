import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from './api.js';

/** Lit l'état de l'application toutes les dix secondes. */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 10_000,
    // La lecture se répète déjà toute seule : un échec doit se voir immédiatement.
    retry: false,
  });
}
