import type { FeatureKey,ReleaseChange,ReleaseEnvironment,ReleaseReceipt,ReleaseState,ReleaseWrite } from '../api/feature-releases';

export interface ReleaseReference {operation_id:string;environment:ReleaseEnvironment;feature_key:FeatureKey;expected_revision:number;state:ReleaseState;tester_count:number}
export interface ReleaseOperationState {phase:'idle'|'saving'|'checking'|'uncertain'|'not_found'|'saved'|'blocked';reference:ReleaseReference|null;receipt:ReleaseReceipt|null;canRetry:boolean;message:string}
export const EMPTY_RELEASE_OPERATION:ReleaseOperationState={phase:'idle',reference:null,receipt:null,canRetry:false,message:''};
const keys=['school_access','profile_photos','spreadsheet_imports'],states=['off','test','live','paused'];
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const valid=(ref:any):ref is ReleaseReference=>!!ref&&typeof ref==='object'&&!Array.isArray(ref)&&uuid(ref.operation_id)&&['preview','production'].includes(ref.environment)&&keys.includes(ref.feature_key)&&states.includes(ref.state)&&Number.isSafeInteger(ref.expected_revision)&&ref.expected_revision>=1&&ref.expected_revision<Number.MAX_SAFE_INTEGER&&Number.isSafeInteger(ref.tester_count)&&ref.tester_count>=0&&ref.tester_count<=200;
const message=(error:unknown)=>typeof(error as {message?:unknown})?.message==='string'?(error as {message:string}).message:'Unable to confirm this release change.';

// Persist only an actor/backend/environment-scoped operation reference, never
// the reason, tester identities, token or request. Exact retries stay in memory.
export function createReleaseOperation(actor:string,environment:ReleaseEnvironment,backendScope:string,deps:{
  storage:()=>Pick<Storage,'getItem'|'setItem'|'removeItem'>;uuid:()=>string;
  save:(key:FeatureKey,change:ReleaseWrite)=>Promise<ReleaseReceipt>;
  operation:(id:string)=>Promise<ReleaseReceipt>;
}){
  const storageKey='evergreen.feature-release.pending.v1:'+encodeURIComponent(backendScope)+':'+environment+':'+actor;
  let state=EMPTY_RELEASE_OPERATION,initialized=false,write:{key:FeatureKey;body:ReleaseWrite}|null=null;
  const listeners=new Set<()=>void>();
  const update=(next:ReleaseOperationState)=>{state=next;for(const listener of listeners)listener()};
  const clear=()=>{try{deps.storage().removeItem(storageKey)}catch{/* A confirmed operation can be checked again after reload. */}};
  function finish(receipt:ReleaseReceipt){
    const ref=state.reference;
    if(!ref||!receipt||receipt.operation_id!==ref.operation_id||receipt.environment!==ref.environment||receipt.feature_key!==ref.feature_key
      ||receipt.revision!==ref.expected_revision+1||receipt.state!==ref.state||receipt.tester_count!==ref.tester_count||typeof receipt.replayed!=='boolean')throw Error('The result does not match this release change. Check its status before continuing.');
    clear();write=null;update({...state,phase:'saved',receipt,canRetry:false,message:'The change was recorded. Reload settings to see the current version.'});
  }
  async function send(retry=false){
    if(!write)return;update({...state,phase:'saving',canRetry:false,message:''});
    try{finish(await deps.save(write.key,JSON.parse(JSON.stringify(write.body))))}
    catch(error){
      if(!retry&&(error as {errors?:{feature_release_not_applied?:boolean}})?.errors?.feature_release_not_applied===true){clear();write=null;update({...EMPTY_RELEASE_OPERATION,message:message(error)+' No change was applied. Review the current settings before saving again.'})}
      else update({...state,phase:'uncertain',canRetry:false,message:message(error)});
    }
  }
  return {
    getSnapshot:()=>state,
    subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener)}},
    restore(){
      if(initialized)return;initialized=true;
      try{const raw=deps.storage().getItem(storageKey);if(!raw)return;if(raw.length>2048)throw Error();const ref=JSON.parse(raw);if(!valid(ref)||ref.environment!==environment)throw Error();
        const reference:ReleaseReference={operation_id:ref.operation_id.toLowerCase(),environment:ref.environment,feature_key:ref.feature_key,expected_revision:ref.expected_revision,state:ref.state,tester_count:ref.tester_count};
        update({...EMPTY_RELEASE_OPERATION,phase:'uncertain',reference,message:'A previous release change needs its result checked.'});
      }catch{update({...EMPTY_RELEASE_OPERATION,phase:'blocked',message:'Recovery storage is unavailable or invalid. No new change was sent. Reconcile any previous operation before enabling storage and reloading.'})}
    },
    async start(key:FeatureKey,change:ReleaseChange){
      if(!initialized||state.phase!=='idle')return;
      try{
        const operation_id=deps.uuid().toLowerCase(),reference:ReleaseReference={operation_id,environment,feature_key:key,expected_revision:change.expected_revision,state:change.state,tester_count:change.test_user_ids.length};
        if(!valid(reference)||!Array.isArray(change.test_user_ids)||new Set(change.test_user_ids).size!==change.test_user_ids.length||!change.test_user_ids.every(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id))||typeof change.reason!=='string'||change.reason.trim().length<3||change.reason.trim().length>2000)throw Error('Review the release selection and reason.');
        const stored=JSON.stringify(reference);deps.storage().setItem(storageKey,stored);if(deps.storage().getItem(storageKey)!==stored)throw Error('Recovery reference was not stored.');
        write={key,body:JSON.parse(JSON.stringify({...change,operation_id}))};update({...EMPTY_RELEASE_OPERATION,phase:'saving',reference});
      }catch(error){clear();update({...EMPTY_RELEASE_OPERATION,phase:'blocked',message:message(error)+' No change was sent. Enable reliable session storage and reload before continuing.'});return}
      await send();
    },
    async check(){
      if(!state.reference||!['uncertain','not_found'].includes(state.phase))return;
      update({...state,phase:'checking',canRetry:false,message:''});
      try{finish(await deps.operation(state.reference!.operation_id))}
      catch(error){if((error as {status?:number})?.status===404)update({...state,phase:'not_found',canRetry:!!write,message:write?'No result was found yet. Check again or retry the same change with its existing reference.':'No result was found yet. The original request was not retained after reload. Reconcile this reference before creating another change.'});else update({...state,phase:'uncertain',canRetry:false,message:message(error)})}
    },
    async retry(){if(state.phase==='not_found'&&state.canRetry&&write)await send(true)},
    acknowledge(){if(state.phase==='saved'){clear();update(EMPTY_RELEASE_OPERATION)}},
  };
}
