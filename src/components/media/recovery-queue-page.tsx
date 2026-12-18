'use client';
import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {useAuth} from '@/components/providers/AuthProvider';
import {mediaRecoveryApi,RecoveryState,RecoveryView} from '@/lib/api/media-recovery';
import {createRecoveryQueue,EMPTY_RECOVERY_QUEUE} from '@/lib/media/recovery-queue';
import {createRecoveryDetail} from '@/lib/media/recovery-detail';
import {RecoveryOperationDetails} from './recovery-operation-details';
import {createRecoveryDecision,EMPTY_RECOVERY_DECISION} from '@/lib/media/recovery-decision';
import {RecoveryDecisionPanel} from './recovery-decision-panel';
import {Card} from '@/components/ui/card';
import Alert from '@/components/ui/alert';
import Button from '@/components/ui/button';
const scope=process.env.NEXT_PUBLIC_API_BASE_URL||'';
const labels:Record<RecoveryState,string>={reserved:'Not started',preparing:'Preparing recovery',prepared:'Recovery prepared',sealed:'Committed',purging:'Removal in progress',completed:'Completed',needs_review:'Needs review',cancelled:'Cancelled'};
const views:Record<RecoveryView,string>={open:'Open operations',review:'Needs review',all:'All accessible operations'};
const tone=(state:RecoveryState)=>state==='needs_review'?'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200':['completed','cancelled'].includes(state)?'bg-muted text-muted-foreground':'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200';
const date=(value:number)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kigali',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(value);
export function RecoveryQueuePage(){
 const {user,isLoading}=useAuth();
 if(process.env.NEXT_PUBLIC_MEDIA_RECOVERY_UI_ENABLED!=='true')return <Alert title="Recovery queue unavailable">The recovery queue is not enabled for this deployment.</Alert>;
 if(isLoading)return <p role="status">Checking account access…</p>;
 if(!user||user.role!=='admin')return <Alert type="warning" title="Administrator access required">Sign in with your administrator account to view recovery information.</Alert>;
 return <QueueWorkspace actor={user.id} key={`${scope}:${user.id}:${(user.pilot_ids||[]).join(',')}`}/>;
}
function QueueWorkspace({actor}:{actor:string}){
 const queue=useMemo(()=>createRecoveryQueue(mediaRecoveryApi.page),[]);
 const details=useMemo(()=>createRecoveryDetail(mediaRecoveryApi),[]);
 const decisions=useMemo(()=>createRecoveryDecision(actor,scope,{...mediaRecoveryApi,storage:()=>window.sessionStorage,uuid:()=>crypto.randomUUID()}),[actor]);
 const decisionState=useSyncExternalStore(decisions.subscribe,decisions.getSnapshot,()=>EMPTY_RECOVERY_DECISION);
 const pending=!!decisionState.reference&&decisionState.phase!=='saved';
 useEffect(()=>{decisions.restore();return()=>decisions.dispose()},[decisions]);
 useEffect(()=>{if(!pending)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[pending]);
 const state=useSyncExternalStore(queue.subscribe,queue.getSnapshot,()=>EMPTY_RECOVERY_QUEUE),busy=state.phase==='loading';
 useEffect(()=>{const unsubscribe=queue.subscribe(()=>{if(queue.getSnapshot().phase!=='ready')details.close()});if(document.visibilityState==='hidden')queue.invalidate();else void queue.refresh();const hide=()=>{if(document.visibilityState==='hidden')queue.invalidate()};document.addEventListener('visibilitychange',hide);return()=>{unsubscribe();document.removeEventListener('visibilitychange',hide);queue.dispose();details.dispose()}},[queue,details]);
 return <div className="mx-auto min-w-0 max-w-5xl space-y-5">
  <header className="space-y-2"><h1 className="text-2xl font-semibold text-foreground">Media recovery</h1><p className="text-sm text-muted-foreground">Your operations for reports you can currently access in the active pilot. This view does not change files.</p></header>
  <Card className="min-w-0 space-y-4 p-4 sm:p-5"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><label className="min-w-0 sm:w-72"><span className="mb-2 block text-sm font-medium">Show operations</span><select className="min-h-11 w-full rounded-md border border-border bg-card px-3 text-base text-card-foreground [color-scheme:light] dark:[color-scheme:dark]" value={state.view} disabled={busy} onChange={e=>void queue.setView(e.target.value as RecoveryView)}>{(Object.keys(views) as RecoveryView[]).map(view=><option key={view} value={view}>{views[view]}</option>)}</select></label><Button type="button" variant="outline" disabled={busy} onClick={()=>void queue.refresh()}>Refresh operations</Button></div><p className="text-sm text-muted-foreground">Refresh to check for changes. Only the first page reloads; no automatic polling runs.</p></Card>
  <RecoveryDecisionPanel controller={decisions} onAcknowledge={()=>{decisions.acknowledge();void queue.refresh()}}/>
  <RecoveryOperationDetails controller={details} actionsBlocked={decisionState.phase!=='idle'} onAction={(detail,kind)=>void decisions.start(detail,kind)}/>
  <div aria-live="polite" aria-atomic="true">{busy?<p role="status">Loading current recovery operations…</p>:state.phase==='error'?<Alert type="warning" title="Recovery queue unavailable">{state.message}</Alert>:state.phase==='idle'?<p className="text-muted-foreground">{state.message||'Refresh to load recovery operations.'}</p>:<p className="text-sm text-muted-foreground">{state.page?.items.length?`${state.page.items.length} operations on this page. Times are in Rwanda time.`:'No operations match this view. Closed-pilot work and other administrators’ operations are not shown.'}</p>}</div>
  {state.phase==='ready'&&state.page&&<><ul aria-label="Recovery operations" className="min-w-0 space-y-3">{state.page.items.map(item=><li key={item.operationId}><Card className="min-w-0 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-foreground">{labels[item.state]}</h2><span className={`rounded-full px-3 py-1 text-xs font-medium ${tone(item.state)}`}>Revision {item.revision}</span></div><dl className="mt-4 grid min-w-0 gap-3 text-sm sm:grid-cols-2"><div className="min-w-0 sm:col-span-2"><dt className="text-muted-foreground">Reference</dt><dd className="break-all font-mono text-xs text-foreground">{item.operationId}</dd></div><div><dt className="text-muted-foreground">Created</dt><dd>{date(item.createdAt)}</dd></div><div><dt className="text-muted-foreground">Last updated</dt><dd>{date(item.updatedAt)}</dd></div>{item.lease!=='none'&&<div><dt className="text-muted-foreground">Preparation lease</dt><dd>{item.lease==='active'?'Active — a copy may still finish':'Expired — review is still required'}</dd></div>}{item.reviewReason&&<div><dt className="text-muted-foreground">Review reason</dt><dd>{item.reviewReason==='operator_requested'?'Administrator requested review':item.reviewReason==='recovery_unverified'?'Recovery copy could not be confirmed':'Technical review required'}</dd></div>}</dl><Button id={`recovery-open-${item.operationId}`} className="mt-4" type="button" variant="outline" aria-label={`View details for operation ${item.operationId}`} onClick={()=>void details.open(item.operationId)}>View details</Button>{item.requiresInspection&&<p className="mt-4 text-sm text-muted-foreground">Further inspection is required before any action. An expired lease does not unlock this operation.</p>}</Card></li>)}</ul><nav aria-label="Recovery queue pages" className="flex flex-wrap justify-between gap-3"><Button type="button" variant="outline" disabled={!state.previous} onClick={()=>void queue.previous()}>Previous page</Button><Button type="button" variant="outline" disabled={!state.page.nextCursor} onClick={()=>void queue.next()}>Next page</Button></nav></>}
 </div>;
}
