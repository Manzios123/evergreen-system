'use client';
import {useEarlyAccess} from '@/components/features/early-access';
import {useEffect,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import {prepareSchoolPicture} from '@/lib/schools/picture-client';
import {photoReceipt} from '@/lib/profile/photo-client';
import {reviewOperationId,reviewOperationKey} from '@/lib/surveys/review-operation';
import {SchoolPicture} from './school-picture';
import {Card} from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
type Pending={id:string;upload:string|null;expected:number};
type Props={kind:'school'|'contact';id:string;name:string};
export function SchoolPictureEditor(props:Props){const early=useEarlyAccess();const {user}=useAuth();if(!early.visible||process.env.NEXT_PUBLIC_SCHOOL_PICTURES_UI_ENABLED!=='true'||!user)return null;return <Editor key={`${user.id}:${props.kind}:${props.id}`} {...props} actor={user.id}/>;}
function Editor({actor,kind,id,name}:Props&{actor:string}){
 const backend=process.env.NEXT_PUBLIC_API_BASE_URL||'',base=`/api/school-pictures/${kind}/${id}`,storageKey=reviewOperationKey(actor,backend,`school-picture-${kind}-${id}`),cache=useQueryClient();
 const query=useApiQuery<{data:{asset_id:string|null;revision:number;can_edit:boolean;write_enabled:boolean}}>(['school-picture-editor',backend,actor,kind,id],()=>apiRequest(base),{retry:false,placeholderData:undefined,refetchOnMount:'always'});
 const [pending,setPending]=useState<Pending|null>(null),[blocked,setBlocked]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[preview,setPreview]=useState(''),[crop,setCrop]=useState(kind==='contact');
 const file=useRef<File|null>(null),live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;try{const raw=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(raw&&reviewOperationId(raw.id)&&(raw.upload===null||reviewOperationId(raw.upload))&&Number.isSafeInteger(raw.expected)&&raw.expected>=0)setPending(raw);else if(raw!==null)throw Error('Malformed reference');}catch{setBlocked(true);setError('Stored recovery reference could not be read. Keep any earlier reference before starting another change.');}setReady(true);return()=>{live.current=false;};},[storageKey]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 function remember(p:Pending|null){setPending(p);try{if(p)sessionStorage.setItem(storageKey,JSON.stringify(p));else sessionStorage.removeItem(storageKey);}catch{}}
 async function run(task:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await task();}catch(e){if(live.current)setError((e as Error).message||'Keep the original change reference.');}finally{lock.current=false;if(live.current)setBusy(false);}}
 async function confirmed(value:any,p:Pending){photoReceipt(value,p.id,p.upload,p.expected);if(!live.current)return;remember(null);file.current=null;setPreview('');setNotice('Picture change confirmed.');await cache.invalidateQueries({queryKey:['school-pictures']});await cache.invalidateQueries({queryKey:['school-picture-editor']});}
 async function save(remove=false,retry=false){
  const p=retry?pending:{id:crypto.randomUUID(),upload:remove?null:crypto.randomUUID(),expected:query.data!.data.revision};if(!p)throw Error('No pending change is available.');remember(p);
  try{if(p.upload){let registered=false;try{const r=await apiRequest<any>(base+'/uploads/'+p.upload);registered=r.data?.id===p.upload;}catch(e){if((e as any).status!==404)throw e;}
    if(!registered){if(!live.current)throw Error('School/contact context changed; keep the original references.');if(!file.current)throw Error('Re-select the exact prepared picture to retry the original upload reference.');const r=await apiRequest<any>(base+'/uploads/'+p.upload,{method:'PUT',headers:{'Content-Type':file.current.type},body:file.current});if(r.data?.id!==p.upload)throw Error('Upload registration is unconfirmed.');}}
   if(!live.current)throw Error('School/contact context changed; keep the original references.');
   await confirmed(await apiRequest(base,{method:'POST',body:JSON.stringify({operation_id:p.id,asset_id:p.upload,expected_revision:p.expected})}),p);
  }catch(e){if([400,403,409,413,429].includes((e as any).status)&&live.current){if(!retry)remember(null);await query.refetch();}throw e;}
 }
 const data=!query.error?query.data?.data:undefined,disabled=blocked||busy||!!pending||!ready||query.isFetching||!data?.write_enabled;
 return <Card className="space-y-4 p-4">
  <h2 className="text-lg font-semibold">{kind==='school'?'School picture or logo':'Contact portrait'}</h2>
  <SchoolPicture kind={kind} id={id} name={name} size={80}/>
  {query.error&&<Alert type="warning">Picture setup is unavailable. {query.error.message}</Alert>}
  {error&&<Alert type="error">{error}</Alert>}{notice&&<Alert type="success">{notice}</Alert>}
  {data&&!data.write_enabled&&<p className="text-sm text-muted-foreground">Picture changes are paused, outside your current school duties or need technical setup.</p>}
  {kind==='school'&&<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={crop} disabled={busy||!!pending} onChange={e=>{setCrop(e.target.checked);file.current=null;setPreview('');}}/>Center-crop as a photo</label>}
  <label className="block text-sm">{pending?'Re-select the exact prepared picture for this pending upload':'Choose JPEG, PNG or still WebP (up to 10 MiB)'}
   <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block min-h-11 w-full text-sm" disabled={blocked||busy||!ready||(!pending&&!data?.write_enabled)} onChange={e=>{const selected=e.target.files?.[0];if(!selected)return;void run(async()=>{if(pending&&(!selected.size||selected.size>3145728||!['image/jpeg','image/png','image/webp'].includes(selected.type)))throw Error('Re-select the prepared JPEG/PNG/WebP up to 3 MiB.');const prepared=pending?selected:await prepareSchoolPicture(selected,crop);if(live.current){file.current=prepared;setPreview(URL.createObjectURL(prepared));}});}}/>
  </label>
  <p className="text-sm text-muted-foreground">Logos fit inside a transparent 512-pixel square. Cropped photos export as JPEG. Download the prepared copy if you may need to recover an interrupted upload. Replaced files remain private.</p>
  {preview&&<img src={preview} alt="Prepared picture preview" className={'h-40 w-40 border border-border object-contain '+(kind==='contact'?'rounded-full':'rounded-lg')}/>}
  <div className="flex flex-wrap gap-2">{preview&&<a href={preview} download={file.current?.name||'prepared-picture.png'} className="inline-flex min-h-11 items-center underline">Download prepared picture</a>}<Button type="button" disabled={disabled||!preview} onClick={()=>void run(()=>save())}>Save picture</Button><Button type="button" variant="outline" disabled={disabled||!data?.asset_id} onClick={()=>void run(()=>save(true))}>Remove picture</Button></div>
  {pending&&<div className="space-y-2 rounded-lg border border-border p-3"><p className="break-all text-sm">Change reference: {pending.id}</p>{pending.upload&&<p className="break-all text-sm">Upload reference: {pending.upload}</p>}<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>void run(async()=>confirmed(await apiRequest('/api/school-pictures/operations/'+pending.id),pending))}>Check saved result</Button><Button type="button" variant="outline" disabled={blocked||busy||!data?.write_enabled} onClick={()=>void run(()=>save(false,true))}>Retry same change</Button></div><p className="text-xs text-muted-foreground">A missing receipt does not prove failure. Retain these references. Image bytes are not kept in browser storage.</p></div>}
  <Button type="button" variant="ghost" disabled={busy} onClick={()=>void query.refetch()}>Reload picture status</Button>
 </Card>;
}
