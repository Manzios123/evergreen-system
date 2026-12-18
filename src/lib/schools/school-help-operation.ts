import type { HelpAction,HelpChange,HelpWrite,HelpReceipt,HelpReference,SchoolHelpOptions,SchoolHelpRecord,HelpDecision } from '../api/school-help';

export interface HelpOperationState {phase:'idle'|'saving'|'checking'|'uncertain'|'not_found'|'saved'|'blocked';reference:HelpReference|null;receipt:HelpReceipt|null;message:string;canRetry:boolean}
export const EMPTY_HELP_OPERATION:HelpOperationState={phase:'idle',reference:null,receipt:null,message:'',canRetry:false};
const statuses:Record<HelpAction,string>={request:'pending',accept:'accepted',decline:'declined',cancel:'cancelled',revoke:'revoked'};
const id=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const validReference=(ref:any):ref is HelpReference=>!!ref&&typeof ref==='object'&&!Array.isArray(ref)&&uuid(ref.operation_id)&&id(ref.pilot_id)&&id(ref.school_id)&&id(ref.help_id)&&Object.hasOwn(statuses,ref.action);
const errorMessage=(error:unknown)=>typeof(error as {message?:unknown})?.message==='string'?(error as {message:string}).message:'Unable to confirm this help operation.';

export function helpActions(row:SchoolHelpRecord,actor:string,admin:boolean,options:SchoolHelpOptions):HelpDecision[]{
  if(!options.available||row.pilot_id!==options.pilot?.id)return [];
  const actions:HelpDecision[]=[];
  if(row.status==='pending'){
    if(row.recipient_id===actor&&row.display_status!=='expired'){
      if(options.can_accept&&row.authority_valid&&!admin)actions.push('accept');
      if(options.can_close)actions.push('decline');
    }
    if(options.can_close&&(row.requester_id===actor||admin))actions.push('cancel');
  }
  if(row.status==='accepted'&&options.can_close&&(row.requester_id===actor||admin))actions.push('revoke');
  return actions;
}
// Input values are Rwanda wall time, never the device's local timezone.
export function rwandaInputInstant(value:string):number{
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Choose a valid Rwanda date and time.');
  const instant=Date.parse(value+':00+02:00');
  if(!Number.isSafeInteger(instant)||new Date(instant+7200000).toISOString().slice(0,16)!==value)throw Error('Choose a valid Rwanda date and time.');
  return instant;
}

export function createHelpOperation(actor:string,deps:{storage:()=>Pick<Storage,'getItem'|'setItem'|'removeItem'>;uuid:()=>string;apply:(change:HelpWrite)=>Promise<HelpReceipt>;operation:(ref:HelpReference)=>Promise<HelpReceipt>}){
  const key='evergreen.school-help.pending.v1:'+actor,listeners=new Set<()=>void>();
  let state=EMPTY_HELP_OPERATION,initialized=false,write:HelpWrite|null=null;
  const update=(value:HelpOperationState)=>{state=value;for(const listener of listeners)listener()};
  const clear=()=>{try{deps.storage().removeItem(key)}catch{/* A resolved receipt can be read again after reload. */}};
  function finish(receipt:HelpReceipt){
    const ref=state.reference;
    if(!ref||!receipt||Object.keys(ref).some(key=>receipt[key as keyof HelpReference]!==ref[key as keyof HelpReference])||receipt.status!==statuses[ref.action]
      ||!Number.isSafeInteger(receipt.notification_jobs)||receipt.notification_jobs<0||typeof receipt.management_notice_queued!=='boolean'||typeof receipt.replayed!=='boolean')throw Error('The result does not match the complete help operation. Check again before continuing.');
    clear();write=null;update({...state,phase:'saved',receipt,message:'The operation was recorded. Reload the list for its current status.',canRetry:false});
  }
  async function send(retry=false){
    if(!write)return;update({...state,phase:'saving',message:'',canRetry:false});
    try{finish(await deps.apply(JSON.parse(JSON.stringify(write))))}
    catch(error){if(!retry&&(error as {errors?:{school_help_not_applied?:boolean}})?.errors?.school_help_not_applied===true){clear();write=null;update({...EMPTY_HELP_OPERATION,message:errorMessage(error)+' Review the current request before trying again.'})}
      else update({...state,phase:'uncertain',message:errorMessage(error),canRetry:false})}
  }
  return {
    getSnapshot:()=>state,
    subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener)}},
    restore(){if(initialized)return;initialized=true;try{const raw=deps.storage().getItem(key);if(!raw)return;const ref=JSON.parse(raw);if(!validReference(ref))throw Error('Invalid recovery reference');update({...EMPTY_HELP_OPERATION,phase:'uncertain',reference:{operation_id:ref.operation_id,pilot_id:ref.pilot_id,school_id:ref.school_id,help_id:ref.help_id,action:ref.action},message:'A previous help operation needs its result checked.'})}
      catch{update({...EMPTY_HELP_OPERATION,phase:'blocked',message:'Help recovery storage is unavailable or invalid. Enable session storage or ask the technical administrator to reconcile the previous operation before submitting.'})}},
    async start(change:HelpChange){
      if(!initialized||state.phase!=='idle')return;
      try{const operation_id=deps.uuid(),ref:HelpReference={operation_id,pilot_id:change.payload.pilot_id,school_id:change.school_id,help_id:change.action==='request'?operation_id:change.help_id,action:change.action};if(!validReference(ref))throw Error('Invalid operation');
        deps.storage().setItem(key,JSON.stringify(ref));if(deps.storage().getItem(key)!==JSON.stringify(ref))throw Error('Recovery reference was not stored');
        write=JSON.parse(JSON.stringify({...change,payload:{...change.payload,operation_id}}));update({...EMPTY_HELP_OPERATION,phase:'saving',reference:ref});
      }catch{update({...EMPTY_HELP_OPERATION,phase:'blocked',message:'No operation was sent. The recovery reference could not be stored; enable session storage and reload.'});return}
      await send();
    },
    async check(){if(!state.reference||!['uncertain','not_found'].includes(state.phase))return;update({...state,phase:'checking',message:'',canRetry:false});
      try{finish(await deps.operation({...state.reference!}))}catch(error){if((error as {status?:number})?.status===404)update({...state,phase:'not_found',canRetry:!!write,message:write?'No result was found yet. Check again or retry the exact same operation.':'No result was found yet. The original request is no longer in memory; ask the technical administrator to reconcile this reference.'});else update({...state,phase:'uncertain',message:errorMessage(error),canRetry:false})}},
    async retry(){if(state.phase==='not_found'&&state.canRetry&&write)await send(true)},
    acknowledge(){if(state.phase!=='saved')return;clear();update(EMPTY_HELP_OPERATION)},
  };
}
