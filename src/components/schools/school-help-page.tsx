'use client';

import { FormEvent,useEffect,useMemo,useRef,useState,useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useApiQuery } from '@/lib/hooks/use-api';
import { schoolHelpApi,SchoolHelpOptions,SchoolHelpRecord,HelpChange,HelpDecision,HelpDuties,HelpDutyValues,HelpRequestSelection } from '@/lib/api/school-help';
import { createHelpOperation,EMPTY_HELP_OPERATION,helpActions,rwandaInputInstant } from '@/lib/schools/school-help-operation';
import { SchoolHelpOperationStatus } from './school-help-operation-status';
import { Card } from '@/components/ui/card';
import Alert from '@/components/ui/alert';
import Button from '@/components/ui/button';

const control='min-h-11 min-w-0 w-full rounded-lg border border-border bg-card px-3 py-2 text-base text-card-foreground [color-scheme:light] dark:[color-scheme:dark]';
const labels:Record<keyof HelpDuties,string>={can_assign_activities:'Assign activities to this school’s eligible facilitators',can_review_reports:'Review this school’s reports',can_manage_surveys:'Manage this school’s surveys'};
const actionLabels:Record<HelpDecision,string>={accept:'Accept',decline:'Decline',cancel:'Cancel invitation',revoke:'Revoke help'};
const time=(instant:number)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kigali',dateStyle:'medium',timeStyle:'short'}).format(instant);
interface Plan {change:HelpChange;school:string;person:string;summary:string;start?:number;end?:number;duties?:HelpDutyValues;record?:SchoolHelpRecord}

export function SchoolHelpPage({mode}:{mode:'admin'|'coordinator'}){
  const {user,isLoading}=useAuth(),allowed=user?.role===mode;
  const options=useApiQuery(['school-help-options',user?.id,mode],schoolHelpApi.options,{enabled:!!user&&allowed,retry:false,staleTime:0,refetchOnMount:'always',refetchOnWindowFocus:true});
  if(isLoading||allowed&&options.isLoading)return <p role="status">Loading school help…</p>;
  if(!user||!allowed)return <Alert type="warning" title="School help unavailable">Open this page from your own account's school area.</Alert>;
  if(options.error||!options.data)return <Alert type="error" title="School help unavailable"><p>{options.error?.message||'Unable to load help options.'}</p><Button className="mt-3" variant="outline" onClick={()=>void options.refetch()}>Reload school help</Button></Alert>;
  return <HelpWorkspace key={`${user.id}:${options.data.pilot?.id||'none'}`} actor={user.id} admin={mode==='admin'} options={options.data} refreshing={options.isFetching} reload={()=>void options.refetch()}/>;
}

function HelpWorkspace({actor,admin,options,refreshing,reload}:{actor:string;admin:boolean;options:SchoolHelpOptions;refreshing:boolean;reload:()=>void}){
  const {locale}=useParams<{locale:string}>();
  const [offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[plan,setPlan]=useState<Plan|null>(null),[confirmed,setConfirmed]=useState(false),[decisionReason,setDecisionReason]=useState(''),[error,setError]=useState(''),[loadingDetail,setLoadingDetail]=useState(false);
  const generation=useRef(0),mounted=useRef(true),detailLock=useRef(false);
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  const operation=useMemo(()=>createHelpOperation(actor,{storage:()=>window.sessionStorage,uuid:()=>crypto.randomUUID(),apply:schoolHelpApi.change,operation:schoolHelpApi.operation}),[actor]);
  const state=useSyncExternalStore(operation.subscribe,operation.getSnapshot,()=>EMPTY_HELP_OPERATION);
  const pending=!!state.reference||state.phase==='saving'||state.phase==='checking',pilotId=options.pilot?.id;
  const rows=useApiQuery(['school-help-list',actor,pilotId,offset,revision],()=>schoolHelpApi.list(pilotId!,offset),{enabled:!!pilotId&&options.available&&!refreshing&&!pending,retry:false,staleTime:0,refetchOnMount:'always',refetchOnWindowFocus:true});
  useEffect(()=>{operation.restore()},[operation]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++}},[]);
  useEffect(()=>{if(refreshing||rows.isFetching||pending||state.phase==='idle'&&state.message){generation.current++;setPlan(null);setConfirmed(false)}},[refreshing,rows.isFetching,pending,state.phase,state.message]);
  useEffect(()=>{if(!state.reference||state.phase==='saved')return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[state.phase,state.reference]);
  const blocked=pending||refreshing||rows.isFetching||loadingDetail;
  useEffect(()=>{if(plan&&!blocked)reviewHeading.current?.focus()},[plan,blocked]);
  const retryAllowed=!!pilotId&&state.reference?.pilot_id===pilotId&&!refreshing&&(state.reference.action==='request'?options.can_request:state.reference.action==='accept'?options.can_accept:options.can_close);
  function invalidate(){generation.current++;setPlan(null);setConfirmed(false);setError('')}
  async function prepare(row:SchoolHelpRecord,action:HelpDecision){
    if(blocked||detailLock.current||state.phase!=='idle'||!pilotId)return;
    detailLock.current=true;setLoadingDetail(true);invalidate();const version=generation.current;
    try{const current=await schoolHelpApi.detail(pilotId,row.id);if(!mounted.current||version!==generation.current||operation.getSnapshot().phase!=='idle')return;
      if(!helpActions(current,actor,admin,options).includes(action))throw Error('This action is no longer available. Reload the current requests.');
      setDecisionReason('');setPlan({change:{action,help_id:current.id,school_id:current.school_id,payload:{pilot_id:pilotId,fingerprint:current.fingerprint}},record:current,school:current.school_name,person:current.recipient_name,summary:actionLabels[action],start:current.starts_at,end:current.expires_at,duties:current});
    }catch(error){if(mounted.current&&version===generation.current)setError((error as {message?:string})?.message||'Unable to review this request.')}
    finally{detailLock.current=false;if(mounted.current)setLoadingDetail(false)}
  }
  function submit(){
    if(!plan||!confirmed||blocked||state.phase!=='idle'||plan.change.payload.pilot_id!==pilotId)return;
    if(plan.change.action==='request'){if(options.can_request)void operation.start(plan.change);return}
    if(!plan.record||!helpActions(plan.record,actor,admin,options).includes(plan.change.action))return;
    const required=plan.change.action==='cancel'||plan.change.action==='revoke',text=decisionReason.trim();
    if(required&&text.length<10||text&&text.length<10||decisionReason.length>1000){setError('Give a reason of 10–1000 characters.');return}
    void operation.start({...plan.change,payload:{...plan.change.payload,...(text?{reason:text}:{})}});
  }
  const reasonRequired=plan?.change.action==='cancel'||plan?.change.action==='revoke',needsReason=plan&&plan.change.action!=='request'&&plan.change.action!=='accept';
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><Link className="text-sm text-muted-foreground underline" href={`/${locale}/${admin?'admin/school-access':'coordinator/schools'}`}>Back to {admin?'school teams':'schools'}</Link><h1 className="mt-2 text-2xl font-semibold">Temporary school help</h1><p className="mt-1 text-sm text-muted-foreground">{options.pilot?`Requests for ${options.pilot.name}.`:'No active pilot.'} All times are shown in Rwanda time (UTC+02:00).</p></div><Button variant="outline" disabled={pending||refreshing} onClick={reload}>Reload school help</Button></div>
    <SchoolHelpOperationStatus state={state} retryAllowed={retryAllowed} check={()=>void operation.check()} retry={()=>{if(retryAllowed)void operation.retry()}} acknowledge={()=>{invalidate();setOffset(0);setRevision(old=>old+1);operation.acknowledge();reload()}}/>
    {pending&&state.reference&&state.reference.pilot_id!==pilotId&&<Alert type="warning" title="This operation belongs to another pilot">Ask an administrator to reconcile that pilot's operation before starting another.</Alert>}
    {!options.available?<Alert type="info" title="School help setup pending">School help is not available yet. Existing school duties are unchanged.</Alert>:!options.pilot?<Alert type="info" title="No active pilot">An administrator must activate the intended pilot before school help can be opened.</Alert>:<>
      {!options.can_accept&&<Alert type="info" title="New help is currently unavailable">New invitations and acceptance are unavailable. Existing invitations or grants can still be closed when your account permits it.</Alert>}
      {options.schools.length>0&&<HelpRequestForm key={revision} options={options} disabled={blocked||state.phase!=='idle'||!options.can_request} invalidate={invalidate} review={next=>{setConfirmed(false);setDecisionReason('');setError('');setPlan(next)}}/>}
      {options.schools.length===0&&<p className="text-sm text-muted-foreground">{admin?'Review this pilot’s help requests below.':'You can review requests involving you here.'} A current primary coordinator creates invitations for their own assigned schools.</p>}
      {loadingDetail&&<p role="status">Loading the current request for review…</p>}
      {error&&<Alert type="error" title="Help needs review">{error}</Alert>}
      {plan&&!blocked&&<Card className="space-y-4 p-4 sm:p-5"><h2 ref={reviewHeading} tabIndex={-1} className="text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">Confirm: {plan.summary}</h2><p className="break-words"><strong>{plan.school}</strong> · {plan.person}</p><p className="text-sm">{plan.start!==undefined?time(plan.start):'Immediate start'} → {plan.end!==undefined?time(plan.end):''} (Rwanda)</p><ul className="space-y-1 text-sm">{Object.entries(labels).filter(([key])=>plan.duties?.[key as keyof HelpDuties]).map(([key,label])=><li key={key}>{label}</li>)}</ul>{plan.change.action==='request'&&<p className="whitespace-pre-wrap break-words text-sm">Reason: {plan.change.payload.reason}</p>}{plan.record&&<details><summary className="cursor-pointer py-2 text-sm font-medium">Original reason for help</summary><p className="whitespace-pre-wrap break-words text-sm">{plan.record.reason}</p></details>}{plan.change.action==='revoke'&&<p className="text-sm font-medium">This ends temporary help immediately. Previously submitted work is retained.</p>}{plan.change.action==='cancel'&&<p className="text-sm font-medium">This cancels the pending invitation before acceptance.</p>}
        {needsReason&&<div><label htmlFor="help-decision-reason" className="mb-2 block font-medium">Reason {reasonRequired?'(required)':'(optional)'}</label><textarea id="help-decision-reason" className={`${control} min-h-24`} maxLength={1000} value={decisionReason} onChange={event=>{setDecisionReason(event.target.value);setConfirmed(false)}}/></div>}
        <p className="text-sm text-muted-foreground">{plan.change.action==='request'?'The named coordinator must accept before any temporary access begins.':'The server rechecks the current request, role, school and dates before recording this decision.'}</p>
        <label className="flex min-h-11 items-start gap-3 py-2"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/><span>I reviewed the school, coordinator, duties, dates and this action.</span></label><div className="flex flex-col gap-2 sm:flex-row"><Button type="button" disabled={!confirmed||!!reasonRequired&&decisionReason.trim().length<10} onClick={submit}>Confirm {plan.change.action==='request'?'invitation':plan.change.action}</Button><Button type="button" variant="outline" onClick={invalidate}>Back to review</Button></div>
      </Card>}
      <section className="min-w-0 space-y-3" aria-labelledby="help-requests-title"><h2 id="help-requests-title" className="text-lg font-semibold">{admin?'Pilot help requests':'Sent and received requests'}</h2>
        {rows.isLoading||rows.isFetching?<p role="status">Loading current requests…</p>:rows.error?<Alert type="error" title="Requests unavailable"><p>{rows.error.message}</p><Button className="mt-3" variant="outline" disabled={pending} onClick={()=>void rows.refetch()}>Reload requests</Button></Alert>:rows.data?.data.length===0?<p className="text-sm text-muted-foreground">No requests on this page.</p>:rows.data?.data.map(row=><Card key={row.id} className="space-y-3 p-4 sm:p-5"><div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><h3 className="min-w-0 break-words font-semibold">{row.school_name}</h3><span className="rounded-full border border-border bg-muted px-3 py-1 text-xs capitalize">{row.display_status}</span></div><p className="break-words text-sm">{row.requester_name} → {row.recipient_name}</p><p className="text-sm text-muted-foreground">{time(row.starts_at)} → {time(row.expires_at)} (Rwanda)</p><ul className="space-y-1 text-sm">{Object.entries(labels).filter(([key])=>row[key as keyof HelpDuties]).map(([key,label])=><li key={key}>{label}</li>)}</ul><details><summary className="cursor-pointer py-2 text-sm font-medium">Reason for help</summary><p className="whitespace-pre-wrap break-words text-sm">{row.reason}</p></details><div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">{helpActions(row,actor,admin,options).map(action=><Button key={action} type="button" variant={action==='revoke'?'destructive':'outline'} disabled={blocked||state.phase!=='idle'} onClick={()=>void prepare(row,action)}>{actionLabels[action]}</Button>)}</div></Card>)}
        {rows.data&&<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted-foreground">{rows.data.pagination.total} requests · page {offset/10+1}</p><div className="flex gap-2"><Button type="button" variant="outline" disabled={blocked||offset===0} onClick={()=>{invalidate();setOffset(value=>Math.max(0,value-10))}}>Previous</Button><Button type="button" variant="outline" disabled={blocked||offset+10>=rows.data.pagination.total} onClick={()=>{invalidate();setOffset(value=>value+10)}}>Next</Button></div></div>}
      </section>
      {admin&&<Link className="inline-block py-2 text-sm underline" href={`/${locale}/admin/school-access`}>Open school notification delivery</Link>}
    </>}
  </div>;
}

function HelpRequestForm({options,disabled,invalidate,review}:{options:SchoolHelpOptions;disabled:boolean;invalidate:()=>void;review:(plan:Plan)=>void}){
  const [school,setSchool]=useState(''),[coordinator,setCoordinator]=useState(''),[reason,setReason]=useState(''),[scheduled,setScheduled]=useState(false),[start,setStart]=useState(''),[end,setEnd]=useState(''),[error,setError]=useState('');
  const [duties,setDuties]=useState<HelpDuties>({can_assign_activities:false,can_review_reports:false,can_manage_surveys:false});
  function change(fn:()=>void){invalidate();setError('');fn()}
  function prepare(event:FormEvent){event.preventDefault();if(disabled||!options.pilot)return;try{const selected=options.schools.find(row=>row.id===school),recipient=options.coordinators.find(row=>row.id===coordinator);if(!selected||!recipient)throw Error('Choose a currently eligible school and coordinator.');if(reason.trim().length<10||reason.length>1000||!Object.values(duties).some(Boolean))throw Error('Give a reason of 10–1000 characters and choose at least one duty.');const starts_at=scheduled?rwandaInputInstant(start):undefined,expires_at=rwandaInputInstant(end);if(expires_at<=(starts_at??Date.now()))throw Error('The end must be after the start.');if(expires_at>Date.now()+options.max_window_days*86400000)throw Error(`Choose an end within ${options.max_window_days} days.`);const payload:HelpRequestSelection={pilot_id:options.pilot.id,school_id:selected.id,responsibility_id:selected.responsibility_id,recipient_id:recipient.id,reason:reason.trim(),expires_at,duties:{...duties},...(starts_at===undefined?{}:{starts_at})};setError('');review({change:{action:'request',school_id:selected.id,payload},school:selected.name,person:recipient.full_name,summary:'Send help invitation',start:starts_at,end:expires_at,duties:{...duties}})}catch(error){setError((error as {message?:string})?.message||'Review the school help dates and duties.')}}
  return <Card className="p-4 sm:p-5"><form onSubmit={prepare} className="space-y-4"><h2 className="text-lg font-semibold">Request another coordinator's help</h2><p className="text-sm text-muted-foreground">Choose an eligible coordinator, then agree the duties and dates. This list does not confirm their calendar availability.</p><div className="grid min-w-0 gap-4 sm:grid-cols-2"><div><label htmlFor="help-school" className="mb-2 block font-medium">Your school</label><select id="help-school" className={control} required disabled={disabled} value={school} onChange={event=>change(()=>setSchool(event.target.value))}><option value="">Choose a school…</option>{options.schools.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></div><div><label htmlFor="help-coordinator" className="mb-2 block font-medium">Invited coordinator</label><select id="help-coordinator" className={control} required disabled={disabled} value={coordinator} onChange={event=>change(()=>setCoordinator(event.target.value))}><option value="">Choose a coordinator…</option>{options.coordinators.map(row=><option key={row.id} value={row.id}>{row.full_name}</option>)}</select></div></div>
    <fieldset className="space-y-2" disabled={disabled}><legend className="mb-2 font-medium">Permitted duties</legend>{Object.entries(labels).map(([key,label])=><label key={key} className="flex min-h-11 items-start gap-3 py-2"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={duties[key as keyof HelpDuties]} onChange={event=>{const value=event.target.checked;change(()=>setDuties(old=>({...old,[key]:value})))}}/><span>{label}</span></label>)}</fieldset>
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5" disabled={disabled} checked={scheduled} onChange={event=>change(()=>setScheduled(event.target.checked))}/><span>Schedule a later start</span></label><div className="grid min-w-0 gap-4 sm:grid-cols-2">{scheduled&&<div className="min-w-0"><label htmlFor="help-start" className="mb-2 block font-medium">Start in Rwanda time</label><input id="help-start" type="datetime-local" required className={control} value={start} disabled={disabled} onChange={event=>change(()=>setStart(event.target.value))}/></div>}<div className="min-w-0"><label htmlFor="help-end" className="mb-2 block font-medium">End in Rwanda time</label><input id="help-end" type="datetime-local" required className={control} value={end} max={options.pilot?.end_date?`${options.pilot.end_date}T23:59`:undefined} disabled={disabled} onChange={event=>change(()=>setEnd(event.target.value))}/></div></div><p className="text-sm text-muted-foreground">Maximum {options.max_window_days} days, within the pilot and your responsibility dates. Immediate help still waits for the invited coordinator to accept.</p>
    <div><label htmlFor="help-reason" className="mb-2 block font-medium">Reason for help</label><textarea id="help-reason" className={`${control} min-h-28`} required minLength={10} maxLength={1000} disabled={disabled} value={reason} onChange={event=>change(()=>setReason(event.target.value))}/></div>{error&&<Alert type="error" title="Review this invitation">{error}</Alert>}<Button type="submit" disabled={disabled}>Review invitation</Button>
  </form></Card>;
}
