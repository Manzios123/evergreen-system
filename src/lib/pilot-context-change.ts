export const PILOT_CONTEXT_EVENT='evergreen:pilot-context-changed';
export const PILOT_CONTEXT_STORAGE='evergreen.pilot-context.changed';
// An invalidation signal only: no account, token, pilot ID or report data.
export function notifyPilotContextChange(){
 if(typeof window==='undefined')return;
 window.dispatchEvent(new Event(PILOT_CONTEXT_EVENT));
 try{window.localStorage.setItem(PILOT_CONTEXT_STORAGE,Date.now()+':'+Math.random())}catch{/* Same-tab invalidation still applies. */}
}
