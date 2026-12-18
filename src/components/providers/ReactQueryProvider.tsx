// src/components/providers/ReactQueryProvider.tsx
'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useEffect,useState } from 'react';
import {PILOT_CONTEXT_EVENT,PILOT_CONTEXT_STORAGE} from '@/lib/pilot-context-change';

export default function ReactQueryProvider({ 
  children 
}: { 
  children: React.ReactNode 
}) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute
        gcTime: 5 * 60 * 1000, // 5 minutes (previously cacheTime)
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  }));

  useEffect(()=>{const reset=()=>{void queryClient.resetQueries({}, {cancelRefetch:true})};const otherTab=(event:StorageEvent)=>{if(event.key===PILOT_CONTEXT_STORAGE)reset()};window.addEventListener(PILOT_CONTEXT_EVENT,reset);window.addEventListener('storage',otherTab);return()=>{window.removeEventListener(PILOT_CONTEXT_EVENT,reset);window.removeEventListener('storage',otherTab)}},[queryClient]);
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
