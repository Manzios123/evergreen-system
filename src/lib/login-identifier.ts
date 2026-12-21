// Preserve the email request contract for existing clients and saved accounts.
export function loginPayload(identifier:string,password:string,allowPhone=false){
 return !allowPhone||identifier.includes('@')?{email:identifier,password}:{identifier,password};
}
export function phoneLoginUiEnabled(mode:string|undefined,query:string){
 return mode==='live'||(mode==='test'&&new URLSearchParams(query).get('phone-login')==='1');
}
