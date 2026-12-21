'use client';
import {useEffect,useRef,useState} from 'react';
import {useAuth} from '@/components/providers/AuthProvider';
import {useEarlyAccess} from '@/components/features/early-access';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import {Card} from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';

type Row={id:string;full_name:string;email:string;phone:string;is_active:number;setup_complete:number;phone_revision:number;approval_revision:number;approval_status:'pending'|'approved'|'revoked'};
type Result={data:Row[];page:number;has_more:boolean;can_review:boolean;scope:'all_other_accounts'|'assigned_school_staff'};
export default function PhoneConfirmationsPage(){
 const {user}=useAuth(),early=useEarlyAccess();
 if(!user||!['admin','coordinator'].includes(user.role)||!early.visible||process.env.NEXT_PUBLIC_PHONE_CONFIRMATION_UI_ENABLED!=='true')return <p className="rounded-lg border border-border bg-card p-4 text-muted-foreground">Phone confirmation is not currently available for your account.</p>;
 return <Workbench key={user.id} actor={user.id}/>;
}
function Workbench({actor}:{actor:string}){
 const [input,setInput]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1),[selected,setSelected]=useState<Row|null>(null),[decision,setDecision]=useState<'approved'|'revoked'>('approved'),[reason,setReason]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const lock=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const query=useApiQuery<Result>(['phone-confirmations',actor,search,page],()=>apiRequest('/api/phone-confirmations',{}, {search,page}),{retry:false,placeholderData:undefined,gcTime:0,staleTime:15000,refetchOnWindowFocus:true});
 const canApprove=selected?.is_active===1&&selected.setup_complete===1;
 function review(row:Row){setSelected(row);setDecision(row.is_active===1&&row.setup_complete===1&&row.approval_status!=='approved'?'approved':'revoked');setReason('');setChecked(false);setError('');setNotice('');}
 async function reload(){if(lock.current)return;setBusy(true);lock.current=true;try{const result=await query.refetch();if(result.error)throw result.error;if(live.current){setSelected(null);setBlocked(false);setError('');}}catch(e){if(live.current)setError((e as Error).message||'The list could not be loaded.');}finally{lock.current=false;if(live.current)setBusy(false);}}
 async function save(event:React.FormEvent){
  event.preventDefault();if(lock.current||!selected||blocked||!query.data?.can_review)return;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const value=await apiRequest<{data:{saved:boolean;user_id:string;phone_revision:number;approval_revision:number;decision:string}}>('/api/phone-confirmations',{method:'POST',body:JSON.stringify({user_id:selected.id,phone_revision:selected.phone_revision,expected_approval_revision:selected.approval_revision,decision,reason,confirm_checked:checked})});
   const data=value.data;if(!data?.saved||data.user_id!==selected.id||data.phone_revision!==selected.phone_revision||data.approval_revision!==selected.approval_revision+1||data.decision!==decision)throw Error('The decision could not be confirmed. Reload before retrying.');
   if(!live.current)return;setSelected(null);setNotice(decision==='approved'?'Phone number confirmed.':'Phone confirmation revoked.');
   const result=await query.refetch();if(result.error)throw result.error;
  }catch(e){if(live.current){setError((e as {message?:string}).message||'The decision could not be confirmed.');setBlocked(true);}}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 return <div className="mx-auto max-w-4xl space-y-5">
  <div><h1 className="text-2xl font-semibold">Phone confirmations</h1><p className="mt-2 text-sm text-muted-foreground">Check the number directly with the person before approving it. Nobody can approve their own number. Email sign-in remains available.</p></div>
  {query.data?.scope==='assigned_school_staff'&&<p className="text-sm text-muted-foreground">Only eligible facilitators and volunteers in your assigned schools are listed.</p>}
  <form onSubmit={event=>{event.preventDefault();if(busy||selected)return;setSearch(input.trim());setPage(1);}} className="flex flex-wrap gap-2">
   <label className="min-w-0 flex-1 text-sm font-medium">Find a person<input type="search" value={input} maxLength={100} disabled={busy||!!selected} onChange={event=>setInput(event.target.value)} placeholder="Name, email or phone number" className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground"/></label>
   <Button type="submit" disabled={busy||!!selected} className="self-end">Search</Button><Button type="button" variant="outline" disabled={busy} className="self-end" onClick={()=>void reload()}>Reload list</Button>
  </form>
  {error&&<Alert type="error">{error} {blocked&&'Reload the list before making another decision.'}</Alert>}{notice&&<Alert type="success">{notice}</Alert>}
  {query.isLoading&&<p role="status">Loading phone numbers…</p>}
  {query.error&&<Alert type="warning">{query.error.message}</Alert>}
  {query.data&&!query.data.can_review&&<Alert type="info">Phone confirmation changes are paused.</Alert>}
  {selected&&<Card className="space-y-4 border-primary p-4 sm:p-6">
   <div><h2 className="break-words text-lg font-semibold">Review {selected.full_name}</h2><p className="break-all text-sm text-muted-foreground">{selected.email}</p><p className="mt-2 text-lg font-semibold tabular-nums">{selected.phone}</p></div>
   <form onSubmit={save} className="space-y-4">
    <label className="block text-sm font-medium">Decision<select value={decision} disabled={busy||blocked} onChange={event=>{setDecision(event.target.value as 'approved'|'revoked');setChecked(false);}} className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base"><option value="approved" disabled={!canApprove}>Confirm number</option><option value="revoked">Revoke confirmation</option></select></label>
    {decision==='approved'&&<label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" checked={checked} required disabled={busy||blocked} onChange={event=>setChecked(event.target.checked)} className="mt-1 h-5 w-5 shrink-0"/>I checked this exact phone number directly with this person.</label>}
    <label className="block text-sm font-medium">Reason<textarea required minLength={3} maxLength={1000} rows={3} value={reason} disabled={busy||blocked} onChange={event=>setReason(event.target.value)} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-base"/></label>
    <div className="flex flex-wrap gap-2"><Button type="submit" loading={busy} disabled={blocked||!query.data?.can_review||reason.trim().length<3||(decision==='approved'&&(!canApprove||!checked))}>Save reviewed decision</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>setSelected(null)}>Cancel</Button></div>
   </form>
  </Card>}
  <div className="space-y-3">{!query.error&&query.data?.data.map((row:Row)=><Card key={row.id} className="flex flex-wrap items-center justify-between gap-4 p-4"><div className="min-w-0 flex-1"><h2 className="break-words font-semibold">{row.full_name}</h2><p className="break-all text-sm text-muted-foreground">{row.email}</p><p className="mt-1 font-medium tabular-nums">{row.phone}</p><p className="mt-1 text-sm capitalize text-muted-foreground">{row.approval_status}{row.is_active!==1?' · Account inactive':row.setup_complete!==1?' · Account setup pending':''}</p></div><Button variant="outline" disabled={busy||blocked||!!selected||!query.data?.can_review} onClick={()=>review(row)}>Review</Button></Card>)}</div>
  {!query.isLoading&&!query.error&&query.data?.data.length===0&&<Card className="p-5 text-sm text-muted-foreground">No phone numbers match this view. People must save a number first; coordinators also need current pilot and school assignments.</Card>}
  <div className="flex items-center justify-between gap-3"><Button variant="outline" disabled={busy||!!selected||page===1} onClick={()=>setPage(value=>value-1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page}</span><Button variant="outline" disabled={busy||!!selected||!query.data?.has_more} onClick={()=>setPage(value=>value+1)}>Next</Button></div>
 </div>;
}
