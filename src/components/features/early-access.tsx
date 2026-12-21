'use client';
import {createContext,useContext,useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
type Access={ready:boolean;visible:boolean;can_write:boolean;state:string;can_manage?:boolean};
const CLOSED:Access={ready:false,visible:false,can_write:false,state:'off'},Context=createContext<Access>(CLOSED);
export const useEarlyAccess=()=>useContext(Context);
export function EarlyAccessProvider({children}:{children:React.ReactNode}){const {user}=useAuth();return user?<Audience key={`${process.env.NEXT_PUBLIC_API_BASE_URL}:${user.id}`} actor={user.id}>{children}</Audience>:<Context.Provider value={CLOSED}>{children}</Context.Provider>;}
function Audience({actor,children}:{actor:string;children:React.ReactNode}){const path=usePathname(),q=useApiQuery<{data:Access}>(['early-access',process.env.NEXT_PUBLIC_API_BASE_URL,actor],()=>apiRequest('/api/features/early-access'),{retry:false,placeholderData:undefined,staleTime:0,gcTime:0,refetchOnMount:'always',refetchOnWindowFocus:'always'});useEffect(()=>{void q.refetch();const refresh=()=>void q.refetch();window.addEventListener('evergreen-early-access-changed',refresh);return()=>window.removeEventListener('evergreen-early-access-changed',refresh);},[path]);return <Context.Provider value={q.error?CLOSED:q.data?.data||CLOSED}>{children}</Context.Provider>;}
export function EarlyAccessGate({children}:{children:React.ReactNode}){const access=useEarlyAccess();return access.visible?<>{children}</>:null;}
export function earlyAccessPage(path:string){return /\/(admin|coordinator|volunteer|facilitator)\/(phone-confirmations|imports|template-library|activity-library|school-access|school-help|survey-review|survey-offers|settings\/media-recovery)(\/|$)/.test(path);}
export function EarlyAccessRoute({children}:{children:React.ReactNode}){const path=usePathname(),access=useEarlyAccess();if(earlyAccessPage(path)&&!access.visible)return <p role="status" className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">This optional feature is not currently available for your account. Your usual dashboard, reports and other permitted work remain available.</p>;return <>{children}</>;}
