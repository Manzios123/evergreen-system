'use client';
import Alert from '@/components/ui/alert';
import Button from '@/components/ui/button';
import type { HelpOperationState } from '@/lib/schools/school-help-operation';

export function SchoolHelpOperationStatus({state,retryAllowed,check,retry,acknowledge}:{state:HelpOperationState;retryAllowed:boolean;check:()=>void;retry:()=>void;acknowledge:()=>void}){
  if(state.phase==='idle')return state.message?<Alert type="error" title="Help was not submitted">{state.message}</Alert>:null;
  if(state.phase==='saved'&&state.receipt)return <Alert type="success" title="Help operation recorded"><div role="status" className="space-y-3"><p>{state.message}</p><p>{state.receipt.notification_jobs} notification jobs were created. Delivery may still be pending.</p>{!state.receipt.management_notice_queued&&<p>No management notification could be queued. Contact an administrator to check delivery.</p>}<Button type="button" variant="outline" onClick={acknowledge}>Reload current requests</Button></div></Alert>;
  const working=state.phase==='saving'||state.phase==='checking';
  return <Alert type={state.phase==='blocked'?'error':'warning'} title={state.phase==='saving'?'Submitting help operation…':state.phase==='checking'?'Checking result…':'Check the help result'}><div className="space-y-3"><p role="status">{working?'Please wait while this operation is checked.':state.message}</p>{state.reference&&<><p>Check this operation before editing or submitting another. A retry uses the original request.</p><div className="flex flex-col gap-2 sm:flex-row"><Button type="button" variant="outline" disabled={working} onClick={check}>Check result</Button>{state.canRetry&&<Button type="button" disabled={working||!retryAllowed} onClick={retry}>Retry same operation</Button>}</div>{state.canRetry&&!retryAllowed&&<p>Retry is currently unavailable for this pilot or action. You can still check the result.</p>}<details><summary className="cursor-pointer py-2 text-sm">Reference for technical support</summary><p className="select-all break-all text-sm">{state.reference.operation_id}</p></details></>}</div></Alert>;
}
