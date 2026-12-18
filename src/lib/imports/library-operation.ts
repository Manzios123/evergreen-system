export type LibraryReference={kind:'version'|'use';id:string};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const libraryStorageKey=(actor:string,backend:string)=>`evergreen-library:${encodeURIComponent(backend)}:${encodeURIComponent(actor)}`;
export function readLibraryReference(value:string|null):LibraryReference|null{
 try{const v=JSON.parse(value??'null');return v&&['version','use'].includes(v.kind)&&uuid.test(v.id)&&Object.keys(v).length===2?v:null;}catch{return null;}
}
export function verifyLibraryReceipt(data:any,ref:LibraryReference){
 if(data?.success!==true||data?.data?.kind!==ref.kind||data?.data?.operation_id!==ref.id||!uuid.test(data?.data?.version_id??'')||(ref.kind==='version'&&data.data.version_id!==ref.id)||(ref.kind==='use'&&data.data.template_id!==ref.id))throw Error('The operation receipt does not match. Check the same reference again.');
 return data.data;
}
