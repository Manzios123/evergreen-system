'use client';
import {useEffect,useRef,useState} from 'react';
import {apiRequest} from '@/lib/api/api';
import Button from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import Alert from '@/components/ui/alert';
import {reusableReferenceKey,reusableReferenceEvent,getReusableReference,setReusableReference,clearReusableReference,validReusableReference,verifyReusableReceipt} from '@/lib/imports/reusable-reference';
type Preview={fingerprint:string;rows:{row_number:number;status:string;values:Record<string,unknown>}[]};
const control='min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground';
const backend=process.env.NEXT_PUBLIC_API_BASE_URL||'';
export function ReusableImportControls({actor,pilot,category,preview,enabled=false}:{actor:string;pilot?:{id:string;name:string};category?:string;preview?:Preview;enabled?:boolean}){
 const key=reusableReferenceKey(actor,backend),[pending,setPending]=useState(''),[manual,setManual]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState<ReturnType<typeof verifyReusableReceipt>|null>(null);
 const [selected,setSelected]=useState<number[]>(()=>preview?.rows.filter(row=>row.status==='create').slice(0,category==='surveys'?50:5).map(row=>row.row_number)||[]);
 const [prepared,setPrepared]=useState<Preview|null>(()=>preview&&preview.rows.length<=(category==='surveys'?50:5)&&preview.rows.every(row=>row.status==='create')?preview:null);
 const alive=useRef(true),lock=useRef(false);
 useEffect(()=>{alive.current=true;const sync=()=>{const id=getReusableReference(key);setPending(id);if(id)setManual(id);};sync();setReady(true);window.addEventListener(reusableReferenceEvent,sync);return()=>{alive.current=false;window.removeEventListener(reusableReferenceEvent,sync);};},[key]);
 const saving=!!preview&&!!category&&category!=='users';
 const max=category==='surveys'?50:5,canSave=saving&&enabled&&pilot&&prepared&&prepared.rows.length<=max&&prepared.rows.every(row=>row.status==='create');
 async function prepare(){
  if(lock.current||!preview||!pilot||!category||!selected.length||selected.length>max||getReusableReference(key))return;
  lock.current=true;setBusy(true);setError('');setConfirmed(false);setPrepared(null);
  try{const rows=preview.rows.filter(row=>selected.includes(row.row_number));const result=await apiRequest<Preview>('/api/imports/preview',{method:'POST',body:JSON.stringify({category,pilot_id:pilot.id,rows:rows.map(row=>({row_number:row.row_number,values:row.values}))})});if(!alive.current)return;if(result.rows.length!==rows.length||result.rows.some(row=>row.status!=='create'))throw Error('The selected batch changed or contains conflicts. Reload the full preview.');setPrepared(result);}
  catch(e){if(alive.current)setError((e as {message?:string}).message||'The selected batch could not be reviewed.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 async function action(save:boolean){
  if(lock.current||!ready)return;lock.current=true;setBusy(true);setError('');setReceipt(null);
  const id=save?crypto.randomUUID():manual.trim();
  try{
   if(!validReusableReference(id))throw Error('Enter a valid import reference.');
   const current=getReusableReference(key);
   if(current&&(save||current!==id))throw Error('Check the pending import reference first.');
   if(save){if(!canSave||!confirmed)throw Error('Review and confirm a create-only preview first.');setReusableReference(key,id);}
   const r=save?await apiRequest('/api/imports/reusable-apply',{method:'POST',body:JSON.stringify({operation_id:id,category,pilot_id:pilot!.id,preview_fingerprint:prepared!.fingerprint,rows:prepared!.rows.map(row=>({row_number:row.row_number,values:row.values})),confirm_create_only:true})}):await apiRequest(`/api/imports/reusable-operations/${id}`);
   const verified=verifyReusableReceipt(r,id);clearReusableReference(key,id);if(!alive.current)return;setReceipt(verified);setConfirmed(false);
  }catch(e){if(save&&[400,403,404,409].includes((e as {status:number}).status)&&getReusableReference(key)===id)setReusableReference(key,'');if(alive.current)setError((e as {message?:string}).message||'The result could not be confirmed. Check the same reference before retrying.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <Card className="space-y-3 p-4">
  <h2 className="text-lg font-semibold">{saving?'Save new records':'Check a reusable-data import'}</h2>
  {saving&&<><p className="text-sm">Create {category==='surveys'?'one questionnaire from all ordered question rows':`${prepared?.rows.length??selected.length} new ${category}`} in {pilot?.name}. Existing matches, assignments and submitted answers stay unchanged.</p><p className="text-sm text-muted-foreground">Activity and survey imports also publish an independent reusable version. Imported schools receive an explicit link to the active pilot.</p>
   {category!=='surveys'&&(preview!.rows.length>5||preview!.rows.some(row=>row.status!=='create'))&&<fieldset className="space-y-2"><legend className="font-medium">Choose up to 5 new records for this batch</legend>{preview!.rows.map(row=><label key={row.row_number} className="flex min-h-11 items-center gap-3 break-words"><input type="checkbox" checked={selected.includes(row.row_number)} disabled={busy||!!pending||!!receipt||row.status!=='create'||(!selected.includes(row.row_number)&&selected.length>=5)} onChange={e=>{setSelected(old=>e.target.checked?[...old,row.row_number]:old.filter(n=>n!==row.row_number));setPrepared(null);setConfirmed(false);}}/>Row {row.row_number}: {String(row.values.name||row.values.question_text||'')} ({row.status})</label>)}<Button variant="outline" disabled={busy||!!pending||!!receipt||!selected.length} onClick={()=>void prepare()}>Review selected batch</Button></fieldset>}
   {prepared&&<ul className="space-y-2 text-sm" aria-label="Reviewed records to create">{prepared.rows.map(row=><li key={row.row_number} className="break-words">Row {row.row_number}: {String(row.values.name||row.values.question_text||'')}</li>)}</ul>}
   {!canSave&&<p className="text-sm">Saving requires enabled setup and a reviewed new batch of up to {max} {category==='surveys'?'question rows':'records'}. Correct conflicts and review the selected batch before confirming.</p>}<label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={confirmed} disabled={busy||!!pending||!canSave||!!receipt} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed the destination and these new records.</label><Button disabled={!ready||busy||!!pending||!canSave||!confirmed||!!receipt} onClick={()=>void action(true)}>Save new records</Button></>}
  <label className="block text-sm">Import operation reference<input className={control} value={manual} disabled={busy||!!pending} onChange={e=>setManual(e.target.value)}/></label>
  {pending&&<p role="status" className="break-all text-sm">Unconfirmed import: {pending}</p>}<Button variant="outline" disabled={!ready||busy||!manual} onClick={()=>void action(false)}>Check same reference</Button>
  <p className="text-sm text-muted-foreground">A missing receipt does not prove a pending request failed. Keep its reference; do not submit a replacement while the result is uncertain.</p>
  {error&&<Alert type="error">{error}</Alert>}{receipt&&<Alert type="success" title="Import confirmed"><p>{receipt.rows.length} {receipt.category==='surveys'?'questionnaire':'records'} saved.</p><ul className="mt-2 space-y-2">{receipt.rows.map(row=><li className="break-words" key={row.id}>Row {row.row_number}: {row.name}</li>)}</ul><p>Preview a new file or reload setup before another save.</p></Alert>}
 </Card>;
}
