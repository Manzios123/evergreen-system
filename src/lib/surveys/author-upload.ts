import {joinApiUrl} from '../api/api-url';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const validAuthorImageId=(value:string)=>uuid.test(value);
export const authorUploadKey=(actor:string,backend:string)=>`evergreen-author-uploads:${encodeURIComponent(backend)}:${encodeURIComponent(actor)}`;
export function parseAuthorReferences(value:string|null):string[]{try{const ids=JSON.parse(value??'[]');return Array.isArray(ids)?[...new Set<string>(ids.filter(id=>typeof id==='string'&&uuid.test(id)))].slice(0,50):[];}catch{return [];}}
export function checkAuthorUpload(value:any,id:string){
 const r=value?.data;if(value?.success!==true||r?.id!==id||!uuid.test(id)||!['image/jpeg','image/png','image/webp'].includes(r.mime)||!Number.isInteger(r.byte_size)||r.byte_size<1||r.byte_size>3145728||!Number.isInteger(r.width)||r.width<1||r.width>8192||!Number.isInteger(r.height)||r.height<1||r.height>8192||r.width*r.height>32000000)throw Error('The image upload could not be confirmed. Keep its reference.');return r;
}
export function uploadAuthorImage(file:File,id:string,backend:string,token:string,onProgress:(percent:number)=>void,signal:AbortSignal,purpose?:'activity'){
 if(!uuid.test(id)||!token||!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>3145728)return Promise.reject(Error('Choose a JPEG, PNG or WebP image up to 3 MiB and sign in again if needed.'));
 return new Promise<any>((resolve,reject)=>{
  const xhr=new XMLHttpRequest();let settled=false;
  const abort=()=>xhr.abort();
  const done=(error?:Error,value?:any)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);if(error)reject(error);else resolve(value);};
  xhr.open('PUT',joinApiUrl(backend,`/api/template-assets/${id}${purpose==='activity'?'?purpose=activity':''}`));xhr.setRequestHeader('Authorization','Bearer '+token);xhr.setRequestHeader('Content-Type',file.type);xhr.timeout=120000;
  xhr.upload.onprogress=e=>{if(e.lengthComputable&&e.total>0)onProgress(Math.min(100,Math.round(e.loaded/e.total*100)));};
  xhr.onload=()=>{let result:any;try{result=JSON.parse(xhr.responseText);}catch{done(Error('The upload result could not be read. Check its reference.'));return;}if(xhr.status>=200&&xhr.status<300){try{done(undefined,checkAuthorUpload(result,id));}catch(e){done(e as Error);}}else done(Object.assign(Error(result?.error||'The image upload could not be confirmed.'),{status:xhr.status}));};
  xhr.onerror=()=>done(Error('Connection interrupted. Check the same image reference.'));
  xhr.ontimeout=()=>done(Error('The upload timed out. Check the same image reference.'));
  xhr.onabort=()=>done(Error('Upload interrupted. Its result may still need checking.'));
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted){done(Error('Upload cancelled before sending.'));return;}xhr.send(file);
 });
}
