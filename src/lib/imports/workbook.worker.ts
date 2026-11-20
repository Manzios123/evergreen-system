import { makeTemplate, parseWorkbook } from './workbook';

self.onmessage = (event: MessageEvent) => {
  try {
    const { action, name, buffer, spec } = event.data;
    if (action === 'parse') self.postMessage({ok:true,data:parseWorkbook(name,buffer)});
    else if (action === 'template') { const output=makeTemplate(spec); self.postMessage({ok:true,data:output}, {transfer:[output]}); }
    else throw Error('Unsupported workbook action.');
  } catch (error) { self.postMessage({ok:false,error:(error as Error).message || 'Unable to read this workbook.'}); }
};
