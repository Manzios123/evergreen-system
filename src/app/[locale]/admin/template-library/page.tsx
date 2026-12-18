'use client';

import {useEffect,useRef,useState,FormEvent,Suspense} from 'react';
import Link from 'next/link';
import {useParams,useSearchParams} from 'next/navigation';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import {Card} from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import {libraryStorageKey,readLibraryReference,verifyLibraryReceipt,LibraryReference} from '@/lib/imports/library-operation';
import {AuthorImageEditor,AuthorUploadRecoveryHints} from '@/components/surveys/author-image-editor';
import {AuthorImage,AuthorImageValue} from '@/components/surveys/author-image';
import {ActivityImageEditor} from '@/components/activities/activity-image-editor';
import {SurveyDraftPreview} from '@/components/surveys/survey-draft-preview';
import {ANSWER_LABELS} from '@/lib/surveys/question-presentation';
import {DraftQuestion,draftQuestion,publishedQuestions,moveQuestion,duplicateQuestion} from '@/lib/surveys/survey-draft';

type Component={id:string;name:string};
type Question=DraftQuestion;
type Version={id:string;root_id:string;version:number;kind:'activity'|'survey';name:string;content?:any;cover_image?:AuthorImageValue};
type Setup={data:{pilot:{id:string;name:string}|null;components:Component[];question_types:string[];survey_types:string[];survey_periods:string[];author_images_enabled?:boolean;activity_images_enabled?:boolean}};
const control='min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground';
const emptyQuestion=()=>draftQuestion();
const backend=process.env.NEXT_PUBLIC_API_BASE_URL||'';
export default function TemplateLibraryPage(){
 const {user,isLoading}=useAuth();
 if(isLoading)return <p role="status">Loading account…</p>;
 if(!user||user.role!=='admin')return <Alert type="warning" title="Administrator access required">Only administrators can manage published templates.</Alert>;
 return <Suspense fallback={<p role="status">Loading library...</p>}><Library key={`${backend}:${user.id}`} actor={user.id}/></Suspense>;
}
function Library({actor}:{actor:string}){
 const {locale}=useParams<{locale:string}>(),scope=[backend,actor],source=useSearchParams().get('source');
 const setup=useApiQuery<Setup>(['template-library-options',...scope],()=>apiRequest('/api/template-library/options'),{retry:false});
 const [offset,setOffset]=useState(0);
 const list=useApiQuery<{data:Version[];next_offset:number|null}>(['template-library-versions',...scope,offset],()=>apiRequest('/api/template-library/versions',{}, {offset}),{enabled:!!setup.data,retry:false});
 const [kind,setKind]=useState<'activity'|'survey'>('activity'),[name,setName]=useState(''),[previous,setPrevious]=useState<string|null>(null);
 const [purpose,setPurpose]=useState(''),[duration,setDuration]=useState(''),[materials,setMaterials]=useState(''),[notes,setNotes]=useState(''),[components,setComponents]=useState<string[]>([]);
 const [coverImage,setCoverImage]=useState<AuthorImageValue|undefined>(),[learningImages,setLearningImages]=useState<AuthorImageValue[]>([]);
 const [surveyType,setSurveyType]=useState('student'),[period,setPeriod]=useState('post_activity'),[description,setDescription]=useState(''),[questions,setQuestions]=useState<Question[]>([emptyQuestion()]);
 const [headerImage,setHeaderImage]=useState<AuthorImageValue|undefined>(),[view,setView]=useState<'edit'|'preview'>('edit'),[reviewed,setReviewed]=useState(false),[uploadBlocks,setUploadBlocks]=useState<string[]>([]);
 const uploadActivity=(id:string,active:boolean)=>setUploadBlocks(old=>active?(old.includes(id)?old:[...old,id]):old.includes(id)?old.filter(item=>item!==id):old);
 useEffect(()=>setReviewed(false),[kind,name,purpose,duration,materials,notes,components,surveyType,period,description,questions,headerImage,coverImage,learningImages]);
 const [chosen,setChosen]=useState<Version|null>(null),[copyName,setCopyName]=useState(''),[confirmed,setConfirmed]=useState(false);
 const [pending,setPending]=useState<LibraryReference|null>(null),[recoveryId,setRecoveryId]=useState(''),[recoveryKind,setRecoveryKind]=useState<'version'|'use'>('version'),[ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const lock=useRef(false),alive=useRef(true),abort=useRef<AbortController|null>(null);
 const prefilled=useRef(''),[sourceLoading,setSourceLoading]=useState(!!source&&process.env.NEXT_PUBLIC_ACTIVITY_IMAGES_UI_ENABLED==='true');
 useEffect(()=>{if(!source||prefilled.current===source||process.env.NEXT_PUBLIC_ACTIVITY_IMAGES_UI_ENABLED!=='true')return;setSourceLoading(true);const controller=new AbortController();let live=true;void (async()=>{try{const item=await apiRequest<any>('/api/activity-templates/'+encodeURIComponent(source),{signal:controller.signal});const illustrations=await apiRequest<any>('/api/activity-learning/templates/'+encodeURIComponent(source),{signal:controller.signal});if(!live)return;prefilled.current=source;setKind('activity');setName(item.name);setPurpose(item.purpose);setDuration(item.duration_minutes?.toString()||'');setMaterials(item.materials_needed||'');setNotes(item.facilitator_notes||'');setComponents((item.components||[]).map((c:any)=>c.id));setPrevious(illustrations.data?.version_id||null);setCoverImage(illustrations.data?.cover_image?{asset_id:illustrations.data.cover_image.asset_id,alt:illustrations.data.cover_image.alt,caption:illustrations.data.cover_image.caption}:undefined);setLearningImages((illustrations.data?.learning_images||[]).map(({position,...image}:any)=>image));}catch(e){if(live)setError((e as Error).message||'Source activity is unavailable.');}finally{if(live)setSourceLoading(false);}})();return()=>{live=false;controller.abort();};},[source]);
 useEffect(()=>{alive.current=true;try{const ref=readLibraryReference(sessionStorage.getItem(libraryStorageKey(actor,backend)));setPending(ref);if(ref){setRecoveryId(ref.id);setRecoveryKind(ref.kind);}}catch{/* Manual reference recovery remains available. */}setReady(true);return()=>{alive.current=false;abort.current?.abort();};},[actor]);
 const remember=(ref:LibraryReference|null)=>{setPending(ref);if(ref){setRecoveryId(ref.id);setRecoveryKind(ref.kind);}try{if(ref)sessionStorage.setItem(libraryStorageKey(actor,backend),JSON.stringify(ref));else sessionStorage.removeItem(libraryStorageKey(actor,backend));}catch{/* Displayed references still support manual result checking. */}};
 async function run(task:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{await task();}catch(e){if(alive.current)setError((e as {message?:string}).message||'The request could not be confirmed.');}finally{lock.current=false;if(alive.current)setBusy(false);}}
 async function write(type:'version'|'use',body:any){
  if(pending||!ready)throw Error('Check the pending reference before another write.');
  const ref:LibraryReference={kind:type,id:crypto.randomUUID()};remember(ref);
  abort.current=new AbortController();
  try{
   const result=await apiRequest(`/api/template-library/${type==='version'?'versions':'uses'}`,{method:'POST',body:JSON.stringify({...body,operation_id:ref.id}),signal:abort.current.signal});
   verifyLibraryReceipt(result,ref);
   if(!alive.current)return;remember(null);setMessage(type==='version'?'Published. The saved version is preserved; use it in a pilot when ready.':'A pilot copy was created. Assigning it remains a separate step.');setConfirmed(false);await Promise.all([list.refetch(),setup.refetch()]);
  }catch(e){if(alive.current&&[400,403,404,409].includes((e as {status:number}).status))remember(null);throw e;}
 }
 async function recover(){
  const ref=readLibraryReference(JSON.stringify({kind:recoveryKind,id:recoveryId.trim()}));if(!ref)throw Error('Enter a valid operation reference.');
  if(pending&&(pending.id!==ref.id||pending.kind!==ref.kind))throw Error('Check the pending reference first.');
  const result=await apiRequest(`/api/template-library/operations/${ref.kind}/${ref.id}`);verifyLibraryReceipt(result,ref);
  if(!alive.current)return;remember(null);setMessage('The saved operation is confirmed. Reload the library to see its current contents.');await Promise.all([list.refetch(),setup.refetch()]);
 }
 async function edit(v:Version,revise:boolean){
  abort.current=new AbortController();const r=await apiRequest<{data:Version}>(`/api/template-library/versions/${v.id}`,{signal:abort.current.signal});if(!alive.current)return;
  const c=r.data.content;setKind(v.kind);setName(v.name);setPrevious(revise?v.id:null);setChosen(null);
  if(v.kind==='activity'){setPurpose(c.purpose);setDuration(c.duration_minutes?.toString()||'');setMaterials(c.materials_needed);setNotes(c.facilitator_notes);setComponents(c.component_ids);setCoverImage(c.cover_image);setLearningImages(c.learning_images||[]);}else{setSurveyType(c.survey_type);setPeriod(c.survey_period);setDescription(c.description);setHeaderImage(c.header_image);setQuestions(c.questions.map((q:any)=>draftQuestion(q)));}setView('edit');
  document.getElementById('publish-template')?.scrollIntoView({behavior:'smooth',block:'start'});
 }
 function submit(e:FormEvent){e.preventDefault();if(uploadBlocks.length||!reviewed)return;if(kind==='activity'&&(coverImage||learningImages.length)&&(process.env.NEXT_PUBLIC_ACTIVITY_IMAGES_UI_ENABLED!=='true'||[...(coverImage?[coverImage]:[]),...learningImages].some(i=>!i.asset_id||!i.alt.trim()))){setError('Review every activity image and its alternative text before publishing.');return;}void run(async()=>write('version',{kind,name,previous_id:previous,content:kind==='activity'?{purpose,duration_minutes:duration?Number(duration):null,materials_needed:materials,facilitator_notes:notes,component_ids:components,...(coverImage?{cover_image:coverImage}:{}),...(learningImages.length?{learning_images:learningImages}:{})}:{survey_type:surveyType,survey_period:period,description,questions:publishedQuestions(questions),...(headerImage?{header_image:headerImage}:{})}}));}
 const options=setup.data?.data,blocked=busy||!!pending||!ready||sourceLoading;
 return <div className="min-w-0 space-y-6">
  <header className="space-y-2"><h1 className="text-2xl font-semibold">Reusable template library</h1><p className="text-sm text-muted-foreground">Publish activities and questionnaires independently of pilots. Each explicit pilot copy keeps the version it was created from.</p><Link className="inline-flex min-h-11 items-center underline" href={`/${locale}/admin/imports`}>Import spreadsheet data</Link></header>
  <Card className="space-y-3 p-4"><h2 className="font-semibold">Check an operation result</h2><p className="text-sm">If a connection is interrupted, keep the reference and check it before creating another copy. A missing receipt does not confirm that a pending request failed.</p>
   <label className="block text-sm">Operation type<select className={control} value={recoveryKind} onChange={e=>setRecoveryKind(e.target.value as 'version'|'use')} disabled={busy||!!pending}><option value="version">Publish version</option><option value="use">Create pilot copy</option></select></label>
   <label className="block text-sm">Operation reference<input className={control} value={recoveryId} onChange={e=>setRecoveryId(e.target.value)} disabled={busy||!!pending}/></label>
   {pending&&<p role="status" className="break-all text-sm">Unconfirmed {pending.kind}: {pending.id}</p>}<Button variant="outline" disabled={busy||!ready||!recoveryId} onClick={()=>void run(recover)}>Check same reference</Button>
  </Card>
  <AuthorUploadRecoveryHints/>
  {error&&<Alert type="error" title="Action needs attention">{error}</Alert>}{message&&<Alert type="success">{message}</Alert>}
  {setup.isLoading?<p role="status">Loading library setup…</p>:setup.error||!options?<Alert type="warning" title="Library unavailable"><p>{setup.error?.message||'Reviewed setup is unavailable.'}</p><Button variant="outline" disabled={busy} onClick={()=>void setup.refetch()}>Reload setup</Button></Alert>:<>
  <Card className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{previous?'Publish next version':'Publish a new template'}</h2>{kind==='survey'&&<Button type="button" variant="outline" disabled={busy||uploadBlocks.length>0} onClick={()=>setView(old=>old==='edit'?'preview':'edit')}>{view==='edit'?'Preview questionnaire':'Back to editor'}</Button>}</div><p className="text-sm text-muted-foreground">Publishing does not assign work or expose responses. Existing published versions remain unchanged.</p>
  {view==='preview'&&kind==='survey'?<SurveyDraftPreview name={name} description={description} headerImage={headerImage} questions={questions}/>:<form id="publish-template" onSubmit={submit} className="space-y-4">
   <fieldset disabled={blocked} className="min-w-0 space-y-4">
    <label className="block">Template type<select className={control} value={kind} disabled={uploadBlocks.length>0} onChange={e=>{setKind(e.target.value as typeof kind);setPrevious(null);}}><option value="activity">Activity</option><option value="survey">Survey questionnaire</option></select></label>
    <label className="block">Name<input className={control} value={name} maxLength={160} required onChange={e=>setName(e.target.value)}/></label>
    {kind==='activity'?<>
     <label className="block">Purpose<textarea className={control} required maxLength={8000} rows={3} value={purpose} onChange={e=>setPurpose(e.target.value)}/></label>
     <label className="block">Duration in minutes (optional)<input type="number" min={1} max={1440} step={1} className={control} value={duration} onChange={e=>setDuration(e.target.value)}/></label>
     <label className="block">Materials<textarea className={control} maxLength={4000} value={materials} onChange={e=>setMaterials(e.target.value)}/></label>
     <label className="block">Facilitator instructions<textarea className={control} rows={4} maxLength={12000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
     <fieldset className="space-y-2"><legend className="font-medium">Components (up to 10)</legend>{options.components.map(c=><label key={c.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={components.includes(c.id)} disabled={!components.includes(c.id)&&components.length>=10} onChange={e=>setComponents(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/>{c.name}</label>)}</fieldset>
     {process.env.NEXT_PUBLIC_ACTIVITY_IMAGES_UI_ENABLED==='true'&&<ActivityImageEditor cover={coverImage} images={learningImages} setCover={setCoverImage} setImages={setLearningImages} enabled={!!options.activity_images_enabled} disabled={blocked} uploading={uploadBlocks.length>0} onActivity={uploadActivity}/>}
    </>:<>
     <label className="block">Survey type<select className={control} value={surveyType} onChange={e=>setSurveyType(e.target.value)}>{options.survey_types.map(t=><option key={t} value={t}>{t.replaceAll('_',' ')}</option>)}</select></label>
     <label className="block">Timing<select className={control} value={period} onChange={e=>setPeriod(e.target.value)}>{options.survey_periods.map(t=><option key={t} value={t}>{t.replaceAll('_',' ')}</option>)}</select></label>
     <label className="block">Description<textarea className={control} maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
     <details className="rounded-lg border border-border p-3" open={!!headerImage}><summary className="min-h-11 cursor-pointer py-2 font-medium">Survey header image (optional)</summary><AuthorImageEditor value={headerImage} onChange={setHeaderImage} enabled={!!options.author_images_enabled} disabled={blocked} onActivity={active=>uploadActivity('header',active)}/></details>
     {questions.map((q,i)=><fieldset key={q.editor_id} className="min-w-0 space-y-3 rounded-xl border border-border border-l-4 border-l-green-600 bg-card p-4"><legend className="px-1 font-medium">Question {i+1}</legend>
      <label className="block">Question text<textarea required rows={2} maxLength={4000} className={control} value={q.question_text} onChange={e=>setQuestions(old=>old.map((item,j)=>j===i?{...item,question_text:e.target.value}:item))}/></label>
      <label className="block">Answer format<select className={control} value={q.question_type} onChange={e=>{const type=e.target.value;setQuestions(old=>old.map((item,j)=>j===i?{...item,question_type:type,english_review:type==='text'?item.english_review??true:undefined,options:['single_choice','multiple_choice','dropdown'].includes(type)?item.options||['Option 1','Option 2']:undefined}:item));}}>{[...new Set([...options.question_types,q.question_type])].map(t=><option key={t} value={t}>{ANSWER_LABELS[t]||t.replaceAll('_',' ')}{!options.question_types.includes(t)?' (saved version)':''}</option>)}</select></label>
      {['single_choice','multiple_choice','dropdown'].includes(q.question_type)&&<label className="block">Choices (one per line, 2–20)<textarea className={control} rows={4} required value={(q.options||[]).join('\n')} onChange={e=>setQuestions(old=>old.map((item,j)=>j===i?{...item,options:e.target.value.split('\n')}:item))}/><span className="mt-1 block text-sm text-muted-foreground">Labels are stored exactly with this published version. Changing choices later requires a new version.</span></label>}
      {q.question_type==='text'&&<label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1" checked={q.english_review===true} onChange={e=>setQuestions(old=>old.map((item,j)=>j===i?{...item,english_review:e.target.checked}:item))}/><span>Require reviewed English for this answer<span className="block text-sm text-muted-foreground">Use for narrative answers. Turn off for names, school references and identifiers that must remain unchanged.</span></span></label>}
      <label className="block">Component<select className={control} value={q.component_id||''} onChange={e=>setQuestions(old=>old.map((item,j)=>j===i?{...item,component_id:e.target.value||null}:item))}><option value="">No component</option>{options.components.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={q.is_required} onChange={e=>setQuestions(old=>old.map((item,j)=>j===i?{...item,is_required:e.target.checked}:item))}/>Required answer</label>
      <details open={!!q.image}><summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Question illustration (optional)</summary><AuthorImageEditor value={q.image} onChange={image=>setQuestions(old=>old.map(item=>item.editor_id===q.editor_id?{...item,image}:item))} enabled={!!options.author_images_enabled} disabled={blocked} onActivity={active=>uploadActivity(q.editor_id,active)}/></details>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={i===0||uploadBlocks.length>0} onClick={()=>setQuestions(old=>moveQuestion(old,i,i-1))}>Move up</Button><Button type="button" variant="outline" disabled={i===questions.length-1||uploadBlocks.length>0} onClick={()=>setQuestions(old=>moveQuestion(old,i,i+1))}>Move down</Button><Button type="button" variant="outline" disabled={questions.length>=50||uploadBlocks.length>0} onClick={()=>setQuestions(old=>duplicateQuestion(old,i))}>Duplicate</Button><Button type="button" variant="outline" disabled={questions.length===1||uploadBlocks.length>0} onClick={()=>setQuestions(old=>old.filter((_,j)=>j!==i))}>Remove question</Button></div>
     </fieldset>)}
     <Button type="button" variant="outline" disabled={questions.length>=50} onClick={()=>setQuestions(old=>[...old,emptyQuestion()])}>Add question</Button>
    </>}
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" required checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>I reviewed the content and images. Publishing preserves this version.</label>
    {uploadBlocks.length>0&&<p role="status" className="text-sm text-muted-foreground">Finish or check the pending image upload before publishing or reordering questions.</p>}
    <div className="flex flex-wrap gap-3"><Button type="submit" disabled={uploadBlocks.length>0||!reviewed}>Publish {previous?'next version':'template'}</Button>{previous&&<Button type="button" variant="outline" onClick={()=>setPrevious(null)}>Publish as independent template</Button>}</div>
   </fieldset>
  </form>}</Card>
  <section className="space-y-3" aria-label="Published library versions"><h2 className="text-lg font-semibold">Published versions</h2>{list.isFetching?<p role="status">Loading versions…</p>:list.error?<Alert type="error">{list.error.message}</Alert>:!list.data?.data.length?<p>No published versions yet.</p>:list.data.data.map(v=><Card key={v.id} className="space-y-3 p-4">{process.env.NEXT_PUBLIC_ACTIVITY_IMAGES_UI_ENABLED==='true'&&v.cover_image&&<AuthorImage image={v.cover_image}/>}<h3 className="break-words font-semibold">{v.name}</h3><p className="text-sm text-muted-foreground">{v.kind} · Version {v.version}</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={blocked||uploadBlocks.length>0} onClick={()=>void run(()=>edit(v,true))}>Revise</Button><Button variant="outline" disabled={blocked||uploadBlocks.length>0} onClick={()=>void run(()=>edit(v,false))}>Clone as independent</Button><Button disabled={blocked||!options.pilot} onClick={()=>{setChosen(v);setCopyName(`${v.name} — ${options.pilot?.name} v${v.version}`.slice(0,160));setConfirmed(false);}}>Use in active pilot</Button></div></Card>)}
   <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy||offset===0} onClick={()=>setOffset(Math.max(0,offset-50))}>Previous</Button><Button variant="outline" disabled={busy||list.isFetching||list.data?.next_offset==null} onClick={()=>setOffset(list.data!.next_offset!)}>Next</Button><Button variant="outline" disabled={busy} onClick={()=>void list.refetch()}>Reload library</Button></div>
  </section>
  {!options.pilot&&<Alert type="info">There is no active pilot. You can publish independent templates now and create pilot copies after a pilot is activated.</Alert>}
  {chosen&&options.pilot&&<Card className="space-y-3 p-4"><h2 className="text-lg font-semibold">Create a pilot copy</h2><p className="break-words">{chosen.name}, version {chosen.version} → {options.pilot.name}</p><label className="block">Pilot copy name<input className={control} required maxLength={160} value={copyName} disabled={blocked} onChange={e=>setCopyName(e.target.value)}/></label><label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={confirmed} disabled={blocked} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed the pilot and the version.</label><Button disabled={blocked||!confirmed||!copyName.trim()||setup.isFetching||!!setup.error} onClick={()=>void run(()=>write('use',{version_id:chosen.id,pilot_id:options.pilot!.id,name:copyName}))}>Create copy for {options.pilot.name}</Button></Card>}
  </>}
 </div>;
}
