'use client';
import {useEffect,useRef,useState} from 'react';
import {useParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import {Card} from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import {SurveyQuestionField} from './survey-question-field';
import {reviewOperationId,reviewOperationKey,checkReviewOperation} from '@/lib/surveys/review-operation';
type Answer={question_id:string;question_text:string;question_type:string;original:any;narrative:boolean};
type Detail={id:string;collector_id:string;source:'student'|'volunteer'|'activity';response_id:string;assignment_id:string|null;revision_id:string;revision:number;source_hash:string;original_language:string;answers:Answer[];questions:any[];draft_english:Record<string,string>|null;reviewed_english:Record<string,string>|null;review_status:string;translation:{state:string;error_code:string|null}|null;can_approve:boolean;can_edit_original:boolean;actions_enabled:boolean};
type Summary={id:string;school_name:string;template_name:string;current_revision:number;review_status:string;translation_state:string;created_at:string};
const backend=process.env.NEXT_PUBLIC_API_BASE_URL||'',control='min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground';
export default function SurveyReviewWorkbench(){
 const {user,isLoading}=useAuth();
 if(isLoading)return <p role="status">Loading account…</p>;
 if(!user)return <Alert type="warning">Sign in to see survey history.</Alert>;
 return <Workbench key={`${backend}:${user.id}:${user.role}`} actor={user.id} role={user.role}/>;
}
function Workbench({actor,role}:{actor:string;role:string}){
 const params=useParams<{locale:string;id?:string}>(),router=useRouter(),prefix=`/${params.locale}/${role==='admin'?'admin':role==='coordinator'?'coordinator':'volunteer'}/survey-review`;
 const [view,setView]=useState(role==='admin'||role==='coordinator'?'review':'mine'),[offset,setOffset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [pending,setPending]=useState(''),[reference,setReference]=useState(''),[ready,setReady]=useState(false);
 const alive=useRef(true),lock=useRef(false),retry=useRef<{path:string;method:string;body:any}|null>(null),scope=reviewOperationKey(actor,backend,'workbench');
 useEffect(()=>{alive.current=true;try{const id=sessionStorage.getItem(scope);if(reviewOperationId(id)){setPending(id);setReference(id);}}catch{/* Manual reference recovery remains available. */}setReady(true);return()=>{alive.current=false;};},[scope]);
 const list=useApiQuery<{data:Summary[];next_offset:number|null;legacy_history:string}>(['survey-review-history',backend,actor,role,view,offset],()=>apiRequest('/api/survey-review/submissions',{}, {view,offset}),{enabled:!params.id,retry:false,placeholderData:undefined});
 const detail=useApiQuery<{data:Detail}>(['survey-review-detail',backend,actor,role,params.id],()=>apiRequest(`/api/survey-review/submissions/${params.id}`),{enabled:!!params.id,retry:false,placeholderData:undefined});
 function remember(id:string){setPending(id);setReference(id);try{if(id)sessionStorage.setItem(scope,id);else sessionStorage.removeItem(scope);}catch{/* Keep the visible reference. */}}
 async function run(task:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await task();}catch(e){if(alive.current)setError((e as {message?:string}).message||'The operation is unconfirmed. Keep its reference.');}finally{lock.current=false;if(alive.current)setBusy(false);}}
 async function check(){
  const id=(pending||reference).trim();if(!reviewOperationId(id))throw Error('Enter a valid survey operation reference.');
  const receipt=checkReviewOperation(await apiRequest(`/api/survey-review/operations/${id}`),id);
  if(!alive.current)return;remember('');retry.current=null;setNotice('The saved operation is confirmed.');router.push(`${prefix}/${receipt.submission_id}`);await detail.refetch();
 }
 async function write(path:string,method:string,body:any,isRetry=false){
  if(!ready||(!isRetry&&pending))throw Error('Check the pending operation before another save.');
  const id=isRetry?pending:crypto.randomUUID();if(!reviewOperationId(id))throw Error('The original operation reference is unavailable.');
  const payload={...body,operation_id:id};remember(id);retry.current={path,method,body:payload};
  let saved=false;
  try{
   await apiRequest(path,{method,body:JSON.stringify(payload)});saved=true;
   checkReviewOperation(await apiRequest(`/api/survey-review/operations/${id}`),id);
   if(!alive.current)return;remember('');retry.current=null;setNotice('Saved. English approval applies to this exact original-answer revision.');await detail.refetch();
  }catch(e){if(!saved&&alive.current&&[400,403,404,409,413].includes((e as {status:number}).status)){remember('');retry.current=null;}throw e;}
 }
 const reload=async()=>{await (params.id?detail.refetch():list.refetch());};
 return <div className="min-w-0 space-y-5">
  <header className="space-y-2"><h1 className="text-2xl font-semibold">Survey history and English review</h1><p className="text-sm text-muted-foreground">Original answers are preserved. Machine translations stay drafts until another authorized coordinator or administrator approves them.</p><Link className="inline-flex min-h-11 items-center underline" href={prefix}>Back to current-pilot history</Link></header>
  <Card className="space-y-3 p-4"><h2 className="font-semibold">Check a saved operation</h2><label className="block text-sm">Operation reference<input className={control} value={pending||reference} disabled={busy||!!pending} onChange={e=>setReference(e.target.value)}/></label>{pending&&<p role="status" className="break-all text-sm">Unconfirmed operation: {pending}</p>}<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!ready||busy||!(pending||reference)} onClick={()=>void run(check)}>Check same reference</Button>{pending&&retry.current&&<Button variant="outline" disabled={busy} onClick={()=>void run(()=>write(retry.current!.path,retry.current!.method,retry.current!.body,true))}>Retry identical request</Button>}<Button variant="outline" disabled={busy} onClick={()=>void run(reload)}>Reload current data</Button></div><p className="text-sm text-muted-foreground">A missing receipt does not confirm failure. Keep this reference; retries use the original operation.</p></Card>
  {error&&<Alert type="error">{error}</Alert>}{notice&&<Alert type="success">{notice}</Alert>}
  {!params.id?<>
   <div className="flex flex-wrap gap-2"><Button variant={view==='mine'?'default':'outline'} disabled={busy} onClick={()=>{setView('mine');setOffset(0);}}>My recorded submissions</Button>{(role==='admin'||role==='coordinator')&&<Button variant={view==='review'?'default':'outline'} disabled={busy} onClick={()=>{setView('review');setOffset(0);}}>My school review queue</Button>}</div>
   {list.isFetching?<p role="status">Loading current school history…</p>:list.error?<Alert type="warning" title="History unavailable">{list.error.message}</Alert>:<><p className="text-sm text-muted-foreground">{list.data?.legacy_history}</p>{!list.data?.data.length?<p>No reviewed-workflow submissions are visible in the active pilot.</p>:list.data.data.map(row=><Card key={row.id} className="space-y-2 p-4"><h2 className="break-words font-semibold">{row.template_name}</h2><p className="break-words text-sm">{row.school_name} · Revision {row.current_revision}</p><p className="text-sm text-muted-foreground">English: {row.review_status} · Translation: {row.translation_state?.replaceAll('_',' ')}</p><Link className="inline-flex min-h-11 items-center underline" href={`${prefix}/${row.id}`}>Open exact submission</Link></Card>)}<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy||offset===0} onClick={()=>setOffset(Math.max(0,offset-20))}>Previous</Button><Button variant="outline" disabled={busy||list.data?.next_offset==null} onClick={()=>setOffset(list.data!.next_offset!)}>Next</Button></div></>}
  </>:detail.isFetching?<p role="status">Loading exact original revision…</p>:detail.error||!detail.data?<Alert type="warning" title="Submission unavailable">{detail.error?.message||'Reload this submission.'}</Alert>:<ReviewDetail key={`${detail.data.data.id}:${detail.data.data.revision_id}`} row={detail.data.data} prefix={prefix} actor={actor} busy={busy||!!pending||!ready} write={(path,method,body)=>run(()=>write(path,method,body))} translate={()=>run(async()=>{await apiRequest(`/api/survey-review/submissions/${params.id}/translate`,{method:'POST',body:JSON.stringify({revision_id:detail.data!.data.revision_id})});await detail.refetch();})}/>} 
 </div>;
}
function ReviewDetail({row,prefix,actor,busy,write,translate}:{row:Detail;prefix:string;actor:string;busy:boolean;write:(path:string,method:string,body:any)=>Promise<void>;translate:()=>Promise<void>}){
 const [showOriginal,setShowOriginal]=useState(false),[editing,setEditing]=useState(false),[confirmed,setConfirmed]=useState(false),[language,setLanguage]=useState(row.original_language);
 const [english,setEnglish]=useState<Record<string,string>>(row.reviewed_english||row.draft_english||{}),[original,setOriginal]=useState<Record<string,unknown>>(()=>Object.fromEntries(row.answers.map(a=>[a.question_id,a.original])));
 const narrative=row.answers.filter(a=>a.narrative),actions=row.actions_enabled;
 const rolePrefix=prefix.replace(/\/survey-review$/,'');
 return <section className="min-w-0 space-y-4">
  <Card className="space-y-3 p-4"><h2 className="text-xl font-semibold">Submission revision {row.revision}</h2><p className="text-sm">English review: <strong>{row.review_status}</strong></p><p className="text-sm text-muted-foreground">Translation: {row.translation?.state.replaceAll('_',' ')||'pending'}. Automatic drafts never approve the response.</p>{row.translation?.state==='manual'&&<p className="text-sm">Automatic translation is bounded to 20 narrative answers and 5,000 characters per revision. Complete English review manually for this response.</p>}{['failed','waiting_configuration','running'].includes(row.translation?.state||'')&&<p className="text-sm">The original is saved. You can reload its status or provide English manually. Failed or running provider attempts are not automatically repeated.</p>}
   <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>setShowOriginal(v=>!v)}>{showOriginal?'Hide original text':'Show original text'}</Button>{row.can_edit_original&&<Button variant="outline" disabled={busy} onClick={()=>{setEditing(v=>!v);setConfirmed(false);}}>Correct my original answers</Button>}<Button variant="outline" disabled={busy||!actions||!['pending','waiting_configuration'].includes(row.translation?.state||'')} onClick={()=>void translate()}>Generate/check English draft</Button></div>
   {row.draft_english&&!row.reviewed_english&&row.can_approve&&<Button variant="outline" disabled={busy} onClick={()=>{setEnglish(row.draft_english!);setConfirmed(false);}}>Use machine draft for review</Button>}
   {row.assignment_id&&<Link className="inline-flex min-h-11 items-center underline" href={`${rolePrefix}/surveys/assignment/${row.assignment_id}`}>Return to assigned questionnaire</Link>}
  </Card>
  {editing?<Card className="p-4"><form className="space-y-4" onSubmit={e=>{e.preventDefault();void write(`/api/survey-responses/${row.source}/${row.response_id}`,'PUT',{responses:original,source_language:language});}}><h3 className="font-semibold">Correct original answers</h3><p className="text-sm text-muted-foreground">This creates a retained revision and requires a fresh English review. Previous originals and approvals stay in history.</p><label className="block text-sm">Source language<select className={control} value={language} disabled={busy} onChange={e=>setLanguage(e.target.value)}><option value="auto">Detect automatically</option><option value="rw">Kinyarwanda</option><option value="en">English</option><option value="fr">French</option></select></label>{row.questions.map(q=><div key={q.id} className="space-y-2"><h4 className="break-words font-medium">{q.question_text}</h4>{q.question_type==='media'?<p className="text-sm">The existing file answer is preserved. File replacement is not part of this correction form.</p>:<SurveyQuestionField question={{...q,is_required:!!q.is_required}} name={`original-${q.id}`} value={original[q.id]} disabled={busy} onChange={value=>setOriginal(old=>({...old,[q.id]:value}))}/>}</div>)}<Button type="submit" disabled={busy}>Save a new original revision</Button></form></Card>:<>
   {row.answers.map(answer=><Card key={answer.question_id} className="space-y-3 p-4"><h3 className="break-words font-semibold">{answer.question_text}</h3>{showOriginal&&<div className="rounded-lg border border-border bg-muted p-3"><p className="text-xs font-medium text-muted-foreground">Original</p><p className="whitespace-pre-wrap break-words text-sm">{typeof answer.original==='string'?answer.original:JSON.stringify(answer.original)}</p></div>}{answer.narrative?row.can_approve?<label className="block text-sm">English for approval<textarea className={control} rows={4} maxLength={12000} required disabled={busy} value={english[answer.question_id]||''} onChange={e=>{setEnglish(old=>({...old,[answer.question_id]:e.target.value}));setConfirmed(false);}}/></label>:<p className="whitespace-pre-wrap break-words">{row.reviewed_english?.[answer.question_id]||'Awaiting reviewed English.'}</p>:<p className="whitespace-pre-wrap break-words">{typeof answer.original==='string'?answer.original:JSON.stringify(answer.original)}</p>}</Card>)}
   {row.can_approve&&<Card className="space-y-3 p-4"><h3 className="font-semibold">Approve reviewed English</h3><p className="text-sm">Review every narrative against the original. Names, identifiers, numbers and selected choices remain unchanged.</p><label className="flex min-h-11 items-center gap-3"><input type="checkbox" disabled={busy||!actions} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed the English and confirm it represents this original revision.</label><Button disabled={busy||!actions||!confirmed||narrative.some(a=>!english[a.question_id]?.trim())} onClick={()=>void write(`/api/survey-review/submissions/${row.id}/approve`,'POST',{revision_id:row.revision_id,source_hash:row.source_hash,english_answers:Object.fromEntries(narrative.map(a=>[a.question_id,english[a.question_id]])),english_confirmed:true})}>Approve this revision</Button></Card>}
   {row.collector_id===actor&&<p className="text-sm text-muted-foreground">Your original response requires review by another authorized coordinator or administrator.</p>}
  </>}
 </section>;
}
