import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from '@/utils/errorMessages';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) =>
        count < 1 && !(error instanceof ApiRequestError && [401, 403].includes(error.code)),
      refetchOnWindowFocus: false,
    },
  },
});
