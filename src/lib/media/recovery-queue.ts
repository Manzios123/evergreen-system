import type {RecoveryQueuePage,RecoveryView} from '../api/media-recovery';
export interface RecoveryQueueState{phase:'idle'|'loading'|'ready'|'error';view:RecoveryView;page:RecoveryQueuePage|null;message:string;previous:boolean}
export const EMPTY_RECOVERY_QUEUE:RecoveryQueueState={phase:'idle',view:'open',page:null,message:'',previous:false};
const states=['reserved','preparing','prepared','sealed','purging','completed','needs_review','cancelled'];
const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const time=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
export function parseRecoveryQueue(value:any,view:RecoveryView):RecoveryQueuePage{
 const p=value?.data;
 if(value?.success!==true||!p||p.readOnly!==true||p.executionAvailable!==false||p.view!==view||p.limit!==20
  ||!Array.isArray(p.items)||p.items.length>20||!(p.nextCursor===null||typeof p.nextCursor==='string'&&/^[A-Za-z0-9_-]{1,256}$/.test(p.nextCursor))
  ||(p.nextCursor!==null&&p.items.length===0))throw Error('Invalid recovery queue response');
 const seen=new Set();
 const items=p.items.map((r:any)=>{
  if(!r||!uuid(r.operationId)||seen.has(r.operationId)||!states.includes(r.state)||!Number.isSafeInteger(r.revision)||r.revision<1
   ||!time(r.createdAt)||!time(r.updatedAt)||r.updatedAt<r.createdAt||!['none','active','expired'].includes(r.lease)
   ||![null,'operator_requested','recovery_unverified','technical_review'].includes(r.reviewReason)||typeof r.requiresInspection!=='boolean'||r.executionAvailable!==false)
   throw Error('Invalid recovery queue row');
  seen.add(r.operationId);
  return {operationId:r.operationId,state:r.state,revision:r.revision,createdAt:r.createdAt,updatedAt:r.updatedAt,lease:r.lease,reviewReason:r.reviewReason,requiresInspection:r.requiresInspection,executionAvailable:false as const};
 });
 return {items,nextCursor:p.nextCursor,view,limit:20,readOnly:true,executionAvailable:false};
}
const errorMessage=(e:any)=>e?.status===401?'Your session ended. Sign in again to view recovery operations.':e?.status===403?'Administrator access is unavailable. No previous results are shown.':e?.status===409?'The active pilot or queue changed. Refresh to load current results.':e?.status===503?'Recovery information is unavailable or has not been enabled. No files were changed.':'Unable to load recovery information. Refresh to try again.';
// In-memory per-workspace state only. No polling, retries or persistent copies
// of operation references; late responses cannot restore invalidated results.
export function createRecoveryQueue(fetchPage:(view:RecoveryView,cursor:string|null,signal:AbortSignal)=>Promise<unknown>){
 let state=EMPTY_RECOVERY_QUEUE,sequence=0,abort:AbortController|null=null,current:string|null=null,history:(string|null)[]=[];
 const listeners=new Set<()=>void>(),update=(next:RecoveryQueueState)=>{state=next;for(const listener of listeners)listener()};
 async function load(view:RecoveryView,cursor:string|null,previous:(string|null)[]){
  const request=++sequence;abort?.abort();const active=new AbortController();abort=active;
  update({phase:'loading',view,page:null,message:'',previous:false});
  try{
   const value=await fetchPage(view,cursor,active.signal);if(request!==sequence)return;
   const page=parseRecoveryQueue(value,view);current=cursor;history=previous;
   update({phase:'ready',view,page,message:'',previous:history.length>0});
  }catch(error){if(request!==sequence)return;current=null;history=[];update({phase:'error',view,page:null,message:errorMessage(error),previous:false})}
 }
 return {
  subscribe:(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener)}},getSnapshot:()=>state,
  refresh:()=>load(state.view,null,[]),
  setView:(view:RecoveryView)=>load(view,null,[]),
  next:()=>state.phase==='ready'&&state.page?.nextCursor?load(state.view,state.page.nextCursor,[...history,current]):Promise.resolve(),
  previous:()=>state.phase==='ready'&&history.length?load(state.view,history[history.length-1],history.slice(0,-1)):Promise.resolve(),
  invalidate:()=>{++sequence;abort?.abort();current=null;history=[];update({phase:'idle',view:state.view,page:null,message:'Refresh to load current recovery information.',previous:false})},
  dispose:()=>{++sequence;abort?.abort();listeners.clear()},
 };
}
