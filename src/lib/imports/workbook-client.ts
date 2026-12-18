import type { TemplateSpec, WorkbookData } from './workbook';

export function workbookTask<T>(payload: unknown, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve,reject) => {
    const worker = new Worker(new URL('./workbook.worker.ts',import.meta.url),{type:'module'});
    let done = false;
    const cleanup = () => { worker.terminate(); clearTimeout(timer); signal?.removeEventListener('abort',abort); };
    const finish = (error?: Error, data?: T) => { if(done)return; done=true;cleanup();if(error)reject(error);else resolve(data as T); };
    const abort = () => finish(new Error('Workbook operation cancelled.'));
    const timer = setTimeout(() => finish(new Error('Workbook processing timed out. Use a smaller file.')),15000);
    worker.onmessage = event => event.data.ok ? finish(undefined,event.data.data) : finish(new Error(event.data.error));
    worker.onerror = () => finish(new Error('Unable to process this workbook. Try a smaller supported file.'));
    signal?.addEventListener('abort',abort,{once:true});
    if(signal?.aborted)abort();else worker.postMessage(payload);
  });
}
export const readImportFile = async (file: File, signal?: AbortSignal) => {
  if (!file.size || file.size > 3145728) throw Error('Choose a nonempty .xlsx or UTF-8 .csv file of at most 3 MiB.');
  return workbookTask<WorkbookData>({action:'parse',name:file.name,buffer:await file.arrayBuffer()},signal);
};
export const downloadImportTemplate = async (spec: TemplateSpec, signal?: AbortSignal) => {
  const buffer=await workbookTask<ArrayBuffer>({action:'template',spec},signal);
  const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link=document.createElement('a');link.href=url;link.download=`evergreen-${spec.category}-v1.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
export const downloadCsvImportTemplate = async (spec:TemplateSpec) => {
  const {makeCsvTemplate}=await import('./template-guide');
  const url=URL.createObjectURL(new Blob([makeCsvTemplate(spec)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=`evergreen-${spec.category}-v1.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
