const memory=new Map<string,string>();
export const reusableReferenceEvent='evergreen-reusable-import-reference';
export const reusableReferenceKey=(actor:string,backend:string)=>`evergreen-reusable-import:${encodeURIComponent(backend)}:${encodeURIComponent(actor)}`;
export const validReusableReference=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id);
export function getReusableReference(key:string){
 if(memory.has(key))return memory.get(key)||'';
 try{const value=sessionStorage.getItem(key);return validReusableReference(value)?value:'';}catch{return '';}
}
export function setReusableReference(key:string,id:string){
 if(id&&!validReusableReference(id))throw Error('Invalid import reference.');
 memory.set(key,id);try{if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key);}catch{/* Keep only the safe reference in memory and on screen. */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(reusableReferenceEvent));
}
export function clearReusableReference(key:string,id:string){if(getReusableReference(key)===id)setReusableReference(key,'');}
export function verifyReusableReceipt(value:any,id:string){
 const r=value?.data;
 if(value?.success!==true||r?.status!=='completed'||r?.operation_id!==id||!['schools','contacts','activities','surveys'].includes(r?.category)||!Array.isArray(r?.rows)||!r.rows.length||r.rows.length>5||r.rows.some((row:any)=>!validReusableReference(row.id)||!Number.isInteger(row.row_number)||typeof row.name!=='string'))throw Error('The import receipt could not be confirmed. Keep the same reference.');
 return r as {operation_id:string;category:string;pilot_id:string;status:'completed';rows:{id:string;row_number:number;name:string}[]};
}
