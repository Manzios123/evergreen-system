'use client';

import { useEffect, useRef, useState } from 'react';
import { useApiQuery } from '@/lib/hooks/use-api';
import { schoolAccessApi, SchoolNoticeDeliveryResult } from '@/lib/api/school-access';
import { Card } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';

export function SchoolNoticeDeliveryPanel({ actor, pilotId }: {actor: string; pilotId: string}) {
  const status=useApiQuery(['school-notice-delivery',actor,pilotId],schoolAccessApi.deliveryStatus,
    {retry:false,staleTime:0,refetchOnMount:'always',refetchOnWindowFocus:true});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<SchoolNoticeDeliveryResult|null>(null);
  const locked=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  const data=status.data,current=data?.pilot?.id===pilotId;
  async function deliver(){
    if(locked.current||status.isFetching||!current||!data?.enabled||!data.status?.ready)return;
    locked.current=true;setBusy(true);setError('');setResult(null);
    try{const response=await schoolAccessApi.deliverNotices(pilotId);if(mounted.current)setResult(response)}
    catch(error){if(mounted.current)setError((error as {message?:string}).message||'Delivery result is unavailable. Refresh status before trying again.')}
    finally{locked.current=false;if(mounted.current){setBusy(false);void status.refetch()}}
  }
  if(status.isLoading)return <p role="status">Loading notification delivery status…</p>;
  if(status.error||!data||!current)return <Alert type="warning" title="Notification delivery status unavailable"><p>{status.error?.message||'The active pilot may have changed. Reload setup before delivering notices.'}</p><Button type="button" variant="outline" className="mt-3" disabled={busy||status.isFetching} onClick={()=>void status.refetch()}>Refresh delivery status</Button></Alert>;
  if(!data.available||!data.status)return null;
  const counts=data.status;
  return <Card className="space-y-4 p-4 sm:p-5">
    <div><h2 className="text-lg font-semibold">School and help notifications</h2><p className="mt-1 text-sm text-muted-foreground">In-app delivery for {data.pilot?.name}. Counts cover this pilot's school-team and help jobs.</p></div>
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      {([['Delivered',counts.delivered],['Ready',counts.ready],['Waiting to retry',counts.waiting],['Deferred',counts.deferred],['Needs attention',counts.exhausted],['All pending',counts.pending]] as const).map(([label,value])=><div key={label} className="min-w-0 rounded-lg border border-border p-3"><dt className="break-words text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>)}
    </dl>
    <p className="text-sm text-muted-foreground">Delivered includes past deliveries; inbox visibility follows current access. Deferred notices include outdated updates and currently ineligible recipients. They are retained without sending. Repeated failures stop for technical review.</p>
    {!data.enabled&&<p className="text-sm text-muted-foreground">Delivery is currently disabled. Queued jobs are retained.</p>}
    {error&&<Alert type="error" title="Delivery needs checking">{error}</Alert>}
    {result&&<p role="status" className="text-sm">{result.delivered} deliveries confirmed · {result.failed} failed · {result.conflicted} changed during processing. Refresh status for the current queue.</p>}
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"><Button type="button" disabled={busy||status.isFetching||!data.enabled||counts.ready===0} onClick={()=>void deliver()}>{busy?'Delivering…':'Deliver up to 10 notices'}</Button><Button type="button" variant="outline" disabled={busy||status.isFetching} onClick={()=>{setResult(null);void status.refetch()}}>Refresh delivery status</Button></div>
    <p className="text-xs text-muted-foreground">Delivery runs only when requested here. Automatic scheduling is not configured.</p>
  </Card>;
}
