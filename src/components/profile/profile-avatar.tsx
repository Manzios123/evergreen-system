'use client';
import {useEarlyAccess} from '@/components/features/early-access';
import {lookupProfilePhoto} from '@/lib/profile/photo-lookup';
import {useEffect,useState} from 'react';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import {photoSession} from '@/lib/profile/photo-session';
export function ProfileAvatar({user,size=40}:{user:any;size?:number}){const early=useEarlyAccess();const {user:actor}=useAuth(),name=user?.full_name||user?.name||user?.email||'User',initials=name.trim().split(/\s+/).filter(Boolean).slice(0,2).map((s:string)=>s[0]).join('').toUpperCase()||'U';const enabled=early.visible&&process.env.NEXT_PUBLIC_PROFILE_PHOTOS_UI_ENABLED==='true'&&!!actor&&!!user?.id;return <span className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-semibold leading-none text-secondary-foreground ring-1 ring-border" style={{width:size,height:size,minWidth:size}} aria-label={`${name} profile picture`}><span aria-hidden="true">{initials}</span>{enabled&&<PrivatePhoto key={`${actor!.id}:${user.id}`} actor={actor!.id} target={user.id}/>}</span>;}
function PrivatePhoto({actor,target}:{actor:string;target:string}) {
  const backend=process.env.NEXT_PUBLIC_API_BASE_URL||'';
  const session=photoSession(typeof window!=='undefined'?localStorage.getItem('token'):null);
  const meta=useApiQuery<{data:{asset_id:string|null;revision:number}}>(
    ['profile-photos',backend,actor,target,session?.key],
    async()=>({data:await lookupProfilePhoto(actor,backend,target)}),
    {enabled:!!session,retry:false,placeholderData:undefined,staleTime:30000,gcTime:60000,refetchOnMount:true}
  );
  const asset=session&&!meta.error?meta.data?.data.asset_id:null;
  const blob=useApiQuery<Blob>(
    ['profile-photo-bytes',backend,actor,target,asset,session?.key],
    ()=>apiRequest(`/api/profile-photos/users/${target}/content?asset_id=${asset}`,{headers:{Authorization:'Bearer '+session!.token}}),
    {enabled:!!asset&&!!session,retry:false,placeholderData:undefined,staleTime:60000,gcTime:60000}
  );
  const [photo,setPhoto]=useState<{asset:string;session:string;url:string}|null>(null);
  useEffect(()=>{
    if(!asset||!session||blob.error||!(blob.data instanceof Blob)){setPhoto(null);return;}
    const value=URL.createObjectURL(blob.data);
    setPhoto({asset,session:session.key,url:value});
    return()=>URL.revokeObjectURL(value);
  },[asset,session?.key,blob.data,blob.error]);
  return photo&&photo.asset===asset&&photo.session===session?.key&&!blob.error
    ?<img src={photo.url} alt="" className="absolute inset-0 h-full w-full object-cover"/>:null;
}
