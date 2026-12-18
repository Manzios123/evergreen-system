'use client';

import Alert from '@/components/ui/alert';
import Button from '@/components/ui/button';
import type { SchoolSaveState } from '@/lib/schools/school-setup-save';

export function SchoolTeamSaveStatus({ state, retryAllowed, check, retry, acknowledge }: {
  state: SchoolSaveState; retryAllowed: boolean;
  check: () => void; retry: () => void; acknowledge: () => void;
}) {
  if (state.phase === 'idle') return state.message ? <Alert type="error" title="Setup was not saved">{state.message}</Alert> : null;
  if (state.phase === 'saved' && state.receipt) return <Alert type="success" title="School team confirmed">
    <div role="status" className="space-y-3">
      <p>{state.receipt.staff_added} staff duties added · {state.receipt.staff_unchanged} already configured.</p>
      <p>{state.receipt.coordinator_action === 'replace' ? 'The previous primary coordinator was replaced; their responsibility history is retained.' : state.receipt.coordinator_action === 'add' ? 'The primary coordinator was assigned.' : 'The primary coordinator is unchanged.'}</p>
      <p>{state.receipt.notification_status === 'queued' ? `${state.receipt.notification_count} notification jobs were created. Delivery progress is tracked separately.` : 'No notification delivery was needed.'}</p>
      <Button type="button" variant="outline" onClick={acknowledge}>Review current team</Button>
    </div>
  </Alert>;
  const working = state.phase === 'saving' || state.phase === 'checking';
  return <Alert type={state.phase === 'blocked' ? 'error' : 'warning'} title={state.phase === 'saving' ? 'Saving school team…' : state.phase === 'checking' ? 'Checking saved result…' : 'Check the save result'}>
    <div className="space-y-3">
      <p role="status">{state.phase === 'saving' ? 'Keep this page open while the school duties are saved together.' : state.message || 'Please wait while the saved result is checked.'}</p>
      {state.reference && <>
        <p>Finish checking this operation before editing the selection or starting another save. Retrying uses the original request.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button type="button" variant="outline" disabled={working} onClick={check}>Check result</Button>
          {state.canRetry && <Button type="button" disabled={working || !retryAllowed} onClick={retry}>Retry same request</Button>}
        </div>
        {!retryAllowed && state.canRetry && <p>Saving is currently unavailable for this pilot. You can still check its result.</p>}
        <details className="text-sm"><summary className="cursor-pointer py-2">Reference for technical support</summary><p className="select-all break-all">{state.reference.operation_id}</p></details>
      </>}
    </div>
  </Alert>;
}
