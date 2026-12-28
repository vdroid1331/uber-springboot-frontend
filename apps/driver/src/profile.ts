import { api } from '@ride/api';
import { soon } from '@ride/rides';
import { useQuery } from '@tanstack/react-query';

export const DRIVER = ['driver'];
/** Looks again while someone checks the documents. */
export const useDriver = () =>
  useQuery({ queryKey: DRIVER, queryFn: api.driver.get, refetchInterval: ({ state }) => state.data !== undefined && state.data.approvalStatus !== 'APPROVED' && 10_000, ...soon });
