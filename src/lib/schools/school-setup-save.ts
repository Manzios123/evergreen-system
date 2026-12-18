import type { SchoolSetupApply, SchoolSetupPreview, SchoolSetupReceipt, SchoolSetupReference } from '../api/school-access';

type Phase = 'idle' | 'saving' | 'checking' | 'uncertain' | 'not_found' | 'saved' | 'blocked';
export interface SchoolSaveState {
  phase: Phase; reference: SchoolSetupReference | null; receipt: SchoolSetupReceipt | null;
  message: string; canRetry: boolean;
}
interface Dependencies {
  apply: (request: SchoolSetupApply) => Promise<SchoolSetupReceipt>;
  operation: (reference: SchoolSetupReference) => Promise<SchoolSetupReceipt>;
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  uuid: () => string;
}
export const EMPTY_SCHOOL_SAVE: SchoolSaveState = { phase: 'idle', reference: null, receipt: null, message: '', canRetry: false };
const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
function referenceValid(value: any): value is SchoolSetupReference {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && typeof value.operation_id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.operation_id)
    && validId(value.pilot_id) && validId(value.school_id);
}
const message = (error: unknown) => typeof (error as { message?: unknown })?.message === 'string' ? (error as {message: string}).message : 'Unable to confirm the school setup result.';

// One explicit operation per administrator/tab. Only its reference is persisted;
// names, staff selection, reason, tokens and request body stay out of storage.
export function createSchoolSetupSave(actorId: string, deps: Dependencies) {
  const key = 'evergreen.school-setup.pending.v1:' + actorId;
  let state = EMPTY_SCHOOL_SAVE, initialized = false, request: SchoolSetupApply | null = null;
  const listeners = new Set<() => void>();
  const update = (next: SchoolSaveState) => { state = next; for (const listener of listeners) listener(); };
  const clearReference = () => { try { deps.storage().removeItem(key); } catch { /* A saved receipt can safely be checked again after reload. */ } };
  function finish(receipt: SchoolSetupReceipt) {
    const ref = state.reference;
    if (!ref || !receipt || receipt.operation_id !== ref.operation_id || receipt.pilot_id !== ref.pilot_id || receipt.school_id !== ref.school_id) throw Error('The returned result does not match this operation. Check again before continuing.');
    if (!['add','keep','replace'].includes(receipt.coordinator_action) || typeof receipt.message !== 'string' || typeof receipt.replayed !== 'boolean'
      || ![receipt.staff_added,receipt.staff_unchanged,receipt.notification_count].every(value => Number.isSafeInteger(value) && value >= 0)
      || !['queued','not_needed'].includes(receipt.notification_status)
      || (receipt.notification_status === 'not_needed') !== (receipt.notification_count === 0)) throw Error('The saved result is incomplete. Check again before continuing.');
    clearReference(); request = null;
    update({ ...state, phase: 'saved', receipt, message: receipt.message, canRetry: false });
  }
  async function send(isRetry = false) {
    if (!request) return;
    update({ ...state, phase: 'saving', message: '', canRetry: false });
    try { await Promise.resolve().then(() => deps.apply(JSON.parse(JSON.stringify(request)))).then(finish); }
    catch (error) {
      // A refused retry says nothing about whether the earlier uncertain attempt
      // committed. Only an initial request can be released by this marker.
      if (!isRetry && (error as { errors?: { school_setup_not_applied?: boolean } })?.errors?.school_setup_not_applied === true) {
        clearReference(); request = null;
        update({ ...EMPTY_SCHOOL_SAVE, message: message(error) + ' Review the selection again before saving.' });
      } else update({ ...state, phase: 'uncertain', message: message(error), canRetry: false });
    }
  }
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => state,
    restore() {
      if (initialized) return; initialized = true;
      try {
        const raw = deps.storage().getItem(key); if (!raw) return;
        const ref = JSON.parse(raw);
        if (!referenceValid(ref)) throw Error('Invalid pending operation');
        update({ ...EMPTY_SCHOOL_SAVE, phase: 'uncertain', reference: { operation_id: ref.operation_id, pilot_id: ref.pilot_id, school_id: ref.school_id }, message: 'A previous save needs its result checked before starting another.' });
      } catch { update({ ...EMPTY_SCHOOL_SAVE, phase: 'blocked', message: 'Pending-save recovery is unavailable. Enable session storage or ask the technical administrator to check the previous operation before saving.' }); }
    },
    async start(preview: SchoolSetupPreview) {
      if (!initialized || state.phase !== 'idle' || !preview.can_save) return;
      let operationId: string;
      try { operationId = deps.uuid(); const ref = { operation_id: operationId, pilot_id: preview.pilot.id, school_id: preview.school.id };
        if (!referenceValid(ref)) throw Error('Operation reference unavailable');
        deps.storage().setItem(key, JSON.stringify(ref));
        if (deps.storage().getItem(key) !== JSON.stringify(ref)) throw Error('Operation reference was not stored');
        request = { ...ref, coordinator_id: preview.coordinator.id, staff: preview.staff.map(({user_id,duty_role}) => ({user_id,duty_role})), reason: preview.reason, fingerprint: preview.fingerprint };
        update({ ...EMPTY_SCHOOL_SAVE, reference: ref, phase: 'saving' });
      } catch { update({ ...EMPTY_SCHOOL_SAVE, phase: 'blocked', message: 'The recovery reference could not be stored. No save was sent. Enable session storage and reload this page.' }); return; }
      await send();
    },
    async check() {
      if (!state.reference || !['uncertain','not_found'].includes(state.phase)) return;
      update({ ...state, phase: 'checking', message: '', canRetry: false });
      try { finish(await deps.operation({ ...state.reference! })); }
      catch (error) {
        if ((error as {status?: number})?.status === 404) update({ ...state, phase: 'not_found', canRetry: !!request,
          message: request ? 'No saved result was found yet. You may check again or retry the exact same request.' : 'No saved result was found yet. Check again or ask the technical administrator to reconcile this reference. The original request is no longer available for a safe retry.' });
        else update({ ...state, phase: 'uncertain', message: message(error), canRetry: false });
      }
    },
    async retry() { if (state.phase === 'not_found' && state.canRetry && request) await send(true); },
    acknowledge() { if (state.phase !== 'saved') return; clearReference(); update(EMPTY_SCHOOL_SAVE); },
  };
}
