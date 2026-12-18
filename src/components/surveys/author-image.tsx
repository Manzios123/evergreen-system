'use client';
import {useEffect,useState,useRef} from 'react';
import {useAuth} from '@/components/providers/AuthProvider';
import {useEarlyAccess} from '@/components/features/early-access';
import {apiRequest} from '@/lib/api/api';
export type AuthorImageValue={asset_id:string;alt:string;caption:string};
export function AuthorImage({image,assignmentId,templateId,offerId,activityId,activityTemplateId}:{image:AuthorImageValue;assignmentId?:string;templateId?:string;offerId?:string;activityId?:string;activityTemplateId?:string}){
 const early=useEarlyAccess();
 const {user}=useAuth(),[url,setUrl]=useState(''),[loadedFor,setLoadedFor]=useState(''),[error,setError]=useState(false);
 const readKey=`${user?.id||''}:${image.asset_id}:${assignmentId||''}:${templateId||''}:${offerId||''}:${activityId||''}:${activityTemplateId||''}`;
 const element=useRef<HTMLElement|null>(null),[visible,setVisible]=useState(false);
 useEffect(()=>{if(!element.current)return;if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'300px'});observer.observe(element.current);return()=>observer.disconnect();},[]);
 useEffect(()=>{
  let live=true,objectUrl='';const abort=new AbortController();setUrl('');setError(false);
  if(!early.visible||!user||!visible)return()=>abort.abort();
  const activity=!!(activityId||activityTemplateId),query=activityId?{activity_id:activityId}:activityTemplateId?{activity_template_id:activityTemplateId}:offerId?{offer_id:offerId}:assignmentId?{assignment_id:assignmentId}:templateId?{template_id:templateId}:undefined;
  apiRequest<Blob>(`/api/${activity?'activity-learning/assets':'template-assets'}/${image.asset_id}/content`,{signal:abort.signal},query).then(blob=>{if(!live)return;if(!(blob instanceof Blob))throw Error('Image unavailable');objectUrl=URL.createObjectURL(blob);setLoadedFor(readKey);setUrl(objectUrl);}).catch(()=>{if(live&&!abort.signal.aborted)setError(true);});
  return()=>{live=false;abort.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[image.asset_id,assignmentId,templateId,offerId,activityId,activityTemplateId,user?.id,visible,early.visible]);
 if(!early.visible)return null;
 return <figure ref={element} className="min-w-0 space-y-2">{url&&loadedFor===readKey?<img src={url} alt={image.alt} className="max-h-96 w-full rounded-lg object-contain" loading="lazy" onError={()=>{URL.revokeObjectURL(url);setUrl('');setError(true);}}/>:<p role="status" className="rounded-lg border border-border bg-muted p-4 text-sm text-muted-foreground">{error?`Image unavailable: ${image.alt}`:'Loading illustration…'}</p>}{image.caption&&<figcaption className="break-words text-sm text-muted-foreground">{image.caption}</figcaption>}</figure>;
}
