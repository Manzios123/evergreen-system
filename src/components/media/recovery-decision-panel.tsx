'use client';
import {useSyncExternalStore} from 'react';
import {createRecoveryDecision,EMPTY_RECOVERY_DECISION} from '@/lib/media/recovery-decision';
import Alert from '@/components/ui/alert';
import Button from '@/components/ui/button';
export function RecoveryDecisionPanel({controller,onAcknowledge}:{controller:ReturnType<typeof createRecoveryDecision>;onAcknowledge:()=>void}){
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot,()=>EMPTY_RECOVERY_DECISION);
 if(state.phase==='idle'&&!state.message)return null;
 return <Alert type={state.phase==='saved'?'success':'warning'} title={state.phase==='saved'?'Action recorded':state.phase==='blocked'?'Recovery actions blocked':'Recovery action status'}><div className="space-y-3" aria-live="polite"><p>{state.phase==='saving'?'Sending the confirmed action. Keep this reference until its result is known.':state.phase==='checking'?'Checking the recorded result…':state.message}</p>{state.reference&&<dl className="min-w-0 text-sm"><dt>Action reference</dt><dd className="break-all font-mono text-xs">{state.reference.decisionId}</dd><dt className="mt-2">Operation</dt><dd className="break-all font-mono text-xs">{state.reference.operationId}</dd></dl>}<div className="flex flex-wrap gap-2">{state.phase==='uncertain'&&<><Button type="button" variant="outline" onClick={()=>void controller.check()}>Check action result</Button>{state.retryAllowed&&<Button type="button" variant="outline" onClick={()=>void controller.retry()}>Retry same action</Button>}</>}{state.phase==='saved'&&<Button type="button" variant="outline" onClick={onAcknowledge}>Refresh queue</Button>}</div></div></Alert>;
}
