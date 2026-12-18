/** Accept existing origin-only and /api-suffixed deployment configurations. */
export function joinApiUrl(base:string,endpoint:string){
 const root=base.replace(/\/+$/,'');
 const path=/\/api$/i.test(root)&&/^\/api(?:\/|\?|$)/i.test(endpoint)?endpoint.slice(4):endpoint;
 return root+path;
}
