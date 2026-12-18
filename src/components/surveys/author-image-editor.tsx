'use client';
import {useEffect,useRef,useState} from 'react';
import {useAuth} from '@/components/providers/AuthProvider';
import {apiRequest} from '@/lib/api/api';
import Button from '@/components/ui/button';
import {AuthorImage,AuthorImageValue} from './author-image';
import {authorUploadKey,parseAuthorReferences,checkAuthorUpload,uploadAuthorImage,validAuthorImageId} from '@/lib/surveys/author-upload';
import {prepareActivityImage} from '@/lib/activities/activity-image-prepare';
const backend=process.env.NEXT_PUBLIC_API_BASE_URL||'';
const control='min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground';
export function AuthorImageEditor({value,onChange,enabled,disabled,onActivity,purpose}:{value?:AuthorImageValue;onChange:(image:AuthorImageValue|undefined)=>void;enabled:boolean;disabled?:boolean;onActivity:(active:boolean)=>void;purpose?:'activity'}){
 const {user}=useAuth(),[pending,setPending]=useState(''),[manual,setManual]=useState(''),[busy,setBusy]=useState(false),[phase,setPhase]=useState<'upload'|'check'>('upload'),[percent,setPercent]=useState(0),[error,setError]=useState('');
 const file=useRef<File|null>(null),alive=useRef(true),abort=useRef<AbortController|null>(null),lock=useRef(false),notify=useRef(onActivity),change=useRef(onChange),current=useRef(value);
 const [prepared,setPrepared]=useState<{url:string;name:string}|null>(null);
 useEffect(()=>()=>{if(prepared)URL.revokeObjectURL(prepared.url);},[prepared]);
 notify.current=onActivity;change.current=onChange;current.current=value;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;abort.current?.abort();notify.current(false);};},[]);
 function remember(id:string,remove=false){
  if(!user)return;const key=authorUploadKey(user.id,backend);let refs:string[];
  try{refs=parseAuthorReferences(sessionStorage.getItem(key));}catch{return;}
  if(!remove&&!refs.includes(id)&&refs.length>=50)throw Error('Check the existing unresolved image references before starting more uploads.');
  try{sessionStorage.setItem(key,JSON.stringify(remove?refs.filter(x=>x!==id):[...new Set([id,...refs])]));window.dispatchEvent(new Event('evergreen-author-images-changed'));}catch{/* The visible reference remains available if storage is blocked. */}
 }
 async function perform(upload:boolean,newFile?:File){
  if(lock.current||disabled||!user)return;lock.current=true;setBusy(true);setPhase(upload?'upload':'check');setError('');
  const id=upload?(pending||crypto.randomUUID()):manual.trim();let referenced=!!pending;if(upload&&purpose==='activity')notify.current(true);
  try{
   if(!validAuthorImageId(id))throw Error('Enter a valid image reference.');
   if(upload){if(newFile){file.current=purpose==='activity'&&!pending?await prepareActivityImage(newFile):newFile;if(!alive.current)return;if(purpose==='activity')setPrepared({url:URL.createObjectURL(file.current),name:file.current.name});}if(!file.current)throw Error('Choose the exact original prepared image before retrying.');if(!['image/jpeg','image/png','image/webp'].includes(file.current.type)||!file.current.size||file.current.size>3145728)throw Error('Choose a prepared JPEG, PNG or WebP image up to 3 MiB.');setPercent(0);setPending(id);setManual(id);remember(id);referenced=true;notify.current(true);abort.current=new AbortController();await uploadAuthorImage(file.current,id,backend,localStorage.getItem('token')||'',p=>{if(alive.current)setPercent(p);},abort.current.signal,purpose);}
   else checkAuthorUpload(await apiRequest(`/api/template-assets/${id}`),id);
   remember(id,true);if(!alive.current)return;
   change.current({asset_id:id,alt:current.current?.alt||'',caption:current.current?.caption||''});setPending('');file.current=null;setPrepared(null);notify.current(false);
  }catch(e){if(alive.current){if(!upload&&(e as {status?:number}).status===404){setPending(id);remember(id);notify.current(true);setError('No completed record is visible yet. To retry, choose the original image file with this same reference. A missing record does not confirm failure.');}else setError((e as Error).message||'The upload result could not be confirmed. Keep its reference.');}}
  finally{lock.current=false;if(upload&&purpose==='activity'&&!referenced)notify.current(false);if(alive.current)setBusy(false);}
 }
 return <section className="min-w-0 space-y-3 rounded-lg border border-border bg-muted/30 p-3" aria-label="Author illustration">
  {value&&<AuthorImage image={value}/>}
  {purpose==='activity'&&<p className="text-sm text-muted-foreground">New source images may be up to 10 MiB. The browser preserves the whole illustration and resizes it to at most 1600 pixels per side. For a pending upload, re-select the exact prepared file instead.</p>}
  {prepared&&<a href={prepared.url} download={prepared.name} className="inline-flex min-h-11 items-center text-sm underline">Download prepared image for recovery</a>}
  <p className="text-sm text-muted-foreground">{purpose==='activity'?'Activity cover or learning illustration. Keep all activity images within 12 MiB, counting repeated images. Publishing preserves the image order with this version.':'Optional illustration shown with this questionnaire. Keep all illustrations within 12 MiB per questionnaire, including repeated images. Respondent file answers are a separate question type.'}</p>
  {enabled?<label className="block text-sm">{purpose==='activity'&&!pending?'Choose source JPEG, PNG or still WebP (up to 10 MiB)':'Upload exact JPEG, PNG or WebP (up to 3 MiB)'}<input className={`${control} file:mr-2 file:rounded file:border-0 file:bg-secondary file:px-3 file:py-2`} type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||busy||(!!pending&&!!file.current)} onChange={e=>{const selected=e.target.files?.[0];if(selected)void perform(true,selected);}}/></label>:<p className="text-sm text-muted-foreground">New image uploads are disabled until private storage and the authoring release are configured.</p>}
  {busy&&<div role="status" className="space-y-1 text-sm">{phase==='upload'&&<progress className="w-full" max={100} value={percent}/>}<p>{phase==='check'?'Checking image reference…':percent<100?`Uploading: ${percent}%`:'Confirming saved image…'}</p></div>}
  {pending&&<div className="space-y-2"><p className="break-all text-sm">Pending image reference: {pending}</p><Button type="button" variant="outline" disabled={busy||disabled||!enabled} onClick={()=>void perform(true)}>Retry original file with same reference</Button><Button type="button" variant="outline" disabled={busy||disabled} onClick={()=>{setPending('');file.current=null;notify.current(false);setError('The upload reference remains in this browser for review. No stored image was deleted.');}}>Continue without attaching this upload</Button></div>}
  <details><summary className="min-h-11 cursor-pointer py-2 text-sm">Check or use a previously uploaded image</summary><label className="block text-sm">Image reference<input className={control} value={manual} onChange={e=>setManual(e.target.value)} disabled={disabled||busy||!!pending}/></label><Button type="button" className="mt-2" variant="outline" disabled={disabled||busy||!manual} onClick={()=>void perform(false)}>Check and attach image</Button></details>
  {value&&<><label className="block text-sm">Alternative text (required)<input className={control} required maxLength={500} value={value.alt} disabled={disabled||busy} onChange={e=>onChange({...value,alt:e.target.value})}/></label><label className="block text-sm">Caption (optional)<input className={control} maxLength={1000} value={value.caption} disabled={disabled||busy} onChange={e=>onChange({...value,caption:e.target.value})}/></label><Button type="button" variant="outline" disabled={disabled||busy||!!pending} onClick={()=>onChange(undefined)}>Remove image from draft</Button></>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </section>;
}
export function AuthorUploadRecoveryHints(){
 const {user}=useAuth(),[refs,setRefs]=useState<string[]>([]);
 useEffect(()=>{const read=()=>{try{setRefs(user?parseAuthorReferences(sessionStorage.getItem(authorUploadKey(user.id,backend))):[]);}catch{setRefs([]);}};read();window.addEventListener('evergreen-author-images-changed',read);return()=>window.removeEventListener('evergreen-author-images-changed',read);},[user?.id]);
 if(!refs.length)return null;
 return <details className="rounded-lg border border-border bg-card p-4"><summary className="min-h-11 cursor-pointer py-2 font-medium">Unresolved image upload references ({refs.length})</summary><p className="text-sm text-muted-foreground">Keep these references. In the header or question illustration editor, use “Check or use a previously uploaded image” to attach a confirmed image. An absent receipt does not prove an upload failed. No files are deleted when removed from a draft.</p><ul className="mt-3 space-y-2">{refs.map(id=><li className="select-all break-all text-sm" key={id}>{id}</li>)}</ul></details>;
}
