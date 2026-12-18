import type {RecoveryDetail,RecoveryInspection} from '../api/media-recovery';
const states=['reserved','preparing','prepared','sealed','purging','completed','needs_review','cancelled'];
const uuid=(v:any)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const base=(p:any,id:string)=>p&&p.operationId===id&&uuid(id)&&states.includes(p.state)&&Number.isSafeInteger(p.revision)&&p.revision>0&&['none','active','expired'].includes(p.lease)&&['executionAvailable','canResume','canCancel','canDelete'].every(k=>p[k]===false);
const take=(p:any,keys:string[])=>Object.fromEntries(keys.map(k=>[k,p[k]]));
export const inspectionLabels:Record<string,string>={
 attention_required:'Changes or verification problems need attention',recorded_preparation_verified:'Recorded recovery preparation verified',not_started:'Recovery preparation has not started',in_progress:'Preparation is in progress',manual_review_required:'Manual review is required',
 metadata_matches:'Reserved identity and size match',missing_as_reserved:'Missing, as originally recorded',not_observed:'Not found during this check',changed:'Changed since reservation',unconfirmed:'Could not be confirmed',over_limit:'Exceeds the current verification limit',recorded_content_matches:'Content matches recorded evidence',
 not_recorded:'No recovery copy recorded',not_expected:'No copy expected for a missing original',untrusted_reference:'Recovery location needs technical review',changed_during_inspection:'Changed during inspection',mismatch:'Does not match recorded evidence',recorded_copy_verified:'Recorded copy content verified',matches_current_source_unrecorded:'Matches current source but is not recorded',
 matches_recorded:'Matches recorded metadata',matches_current_source:'Matches current source metadata',
};
const sourceStates=['metadata_matches','missing_as_reserved','not_observed','changed','unconfirmed','over_limit','recorded_content_matches'];
const copyStates=['not_recorded','not_expected','untrusted_reference','not_observed','unconfirmed','over_limit','changed_during_inspection','mismatch','recorded_copy_verified','matches_current_source_unrecorded'];
export function parseRecoveryDetail(value:any,id:string):RecoveryDetail{
 const p=value?.data,validTime=(n:any)=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
 if(value?.success!==true||!base(p,id)||p.readOnly!==true||!validTime(p.createdAt)||!validTime(p.updatedAt)||p.updatedAt<p.createdAt
  ||![1,2].includes(p.objectCount)||typeof p.sealed!=='boolean'||typeof p.inspectionEnabled!=='boolean'
  ||!['preview','production'].includes(p.environment)||typeof p.actions?.hold!=='boolean'||typeof p.actions?.cancel_unstarted!=='boolean'
  ||p.inspectionEnabled&&(p.sealed||['completed','cancelled'].includes(p.state)))throw Error('Invalid recovery detail');
 return {...take(p,['operationId','state','revision','createdAt','updatedAt','objectCount','lease','sealed','inspectionEnabled','environment','readOnly','executionAvailable','canResume','canCancel','canDelete']),actions:{hold:p.actions.hold,cancel_unstarted:p.actions.cancel_unstarted}} as unknown as RecoveryDetail;
}
export function parseRecoveryInspection(value:any,detail:RecoveryDetail):RecoveryInspection{
 const p=value?.data;
 if(value?.success!==true||!base(p,detail.operationId)||p.state!==detail.state||p.revision!==detail.revision
  ||!['attention_required','recorded_preparation_verified','not_started','in_progress','manual_review_required'].includes(p.assessment)
  ||!['sourceSnapshotMatches','schemaMatches','sharedReferencesObserved','manualReviewRequired'].every(k=>typeof p[k]==='boolean')
  ||![true,false,null].includes(p.manifestValid)||!Array.isArray(p.objects)||p.objects.length!==detail.objectCount)throw Error('Invalid or stale recovery inspection');
 const objects=p.objects.map((o:any,index:number)=>{
  if(o?.index!==index||!['original','thumbnail','original_and_thumbnail'].includes(o.slots)||!sourceStates.includes(o.source)||!copyStates.includes(o.copy)||!['unconfirmed','matches_recorded','matches_current_source','mismatch'].includes(o.metadata))throw Error('Invalid inspection observation');
  return take(o,['index','slots','source','copy','metadata']);
 });
 return {...take(p,['operationId','state','revision','lease','assessment','sourceSnapshotMatches','schemaMatches','sharedReferencesObserved','manifestValid','manualReviewRequired','executionAvailable','canResume','canCancel','canDelete']),objects} as unknown as RecoveryInspection;
}
export interface RecoveryDetailState{phase:'idle'|'loading'|'ready'|'inspecting'|'error';operationId:string|null;detail:RecoveryDetail|null;inspection:RecoveryInspection|null;message:string}
export const EMPTY_RECOVERY_DETAIL:RecoveryDetailState={phase:'idle',operationId:null,detail:null,inspection:null,message:''};
export function createRecoveryDetail(api:{detail:(id:string,signal:AbortSignal)=>Promise<unknown>;inspect:(id:string,signal:AbortSignal)=>Promise<unknown>}){
 let state=EMPTY_RECOVERY_DETAIL,sequence=0,abort:AbortController|null=null;const listeners=new Set<()=>void>();
 const update=(next:RecoveryDetailState)=>{state=next;for(const f of listeners)f()};
 const failure=(id:string)=>update({phase:'error',operationId:id,detail:null,inspection:null,message:'Current details could not be confirmed. Refresh the queue and open the operation again.'});
 return {
  subscribe:(f:()=>void)=>{listeners.add(f);return()=>{listeners.delete(f)}},getSnapshot:()=>state,
  open:async(id:string)=>{const request=++sequence;abort?.abort();abort=new AbortController();update({...EMPTY_RECOVERY_DETAIL,phase:'loading',operationId:id});try{if(!uuid(id))throw Error();const value=await api.detail(id,abort.signal);if(request!==sequence)return;update({phase:'ready',operationId:id,detail:parseRecoveryDetail(value,id),inspection:null,message:''})}catch{if(request===sequence)failure(id)}},
  inspect:async()=>{if(state.phase!=='ready'||!state.detail?.inspectionEnabled)return;const detail=state.detail,id=detail.operationId,request=++sequence;abort?.abort();abort=new AbortController();update({...state,phase:'inspecting',inspection:null});try{const value=await api.inspect(id,abort.signal);if(request!==sequence)return;update({phase:'ready',operationId:id,detail,inspection:parseRecoveryInspection(value,detail),message:''})}catch{if(request===sequence)failure(id)}},
  close:()=>{++sequence;abort?.abort();update(EMPTY_RECOVERY_DETAIL)},
  dispose:()=>{++sequence;abort?.abort();listeners.clear()},
 };
}
