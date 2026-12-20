import { QueryClient } from '@tanstack/react-query';
import '../services/networkStatus';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { 
      staleTime: 1000 * 60 * 5,  
      gcTime: Infinity, 
       
      networkMode: 'offlineFirst',
       
      refetchOnWindowFocus: false,
      
      retry: 1,
    },
  },
});
