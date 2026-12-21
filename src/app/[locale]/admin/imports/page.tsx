'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useApiQuery } from '@/lib/hooks/use-api';
import { api, apiRequest } from '@/lib/api/api';
import { downloadImportTemplate, downloadCsvImportTemplate, readImportFile } from '@/lib/imports/workbook-client';
import {ReusableImportControls} from '@/components/imports/reusable-import-save';
import type { Cell, SheetData, WorkbookData } from '@/lib/imports/workbook';
import { Card } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import { ImportReceiptRecovery, UserImportSave } from '@/components/imports/user-import-save';

interface Field { key: string; label: string; required?: boolean; max: number; aliases?: string[]; legacy?: boolean }
interface Category { id: string; label: string; fields: Field[] }
interface Options { release?:{managed:boolean;available:boolean;state:string;reason:string}; user_apply_enabled?: boolean; reusable_apply_enabled?:boolean; pilot: { id: string; name: string }; categories: Category[]; schools: { id: string; name: string }[]; components: { id: string; name: string }[] }
interface PreviewRow { row_number: number; status: string; values: Record<string, Cell>; errors: string[]; notes: string[] }
interface Preview { fingerprint: string; message: string; summary: Record<string, number>; rows: PreviewRow[]; preview_only: true; can_apply: false }
const control = 'min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-base text-card-foreground sm:text-sm';
const normalize = (value: string) => value.toLowerCase().replace(/[_/\-]+/g,' ').replace(/\s+/g,' ').trim();
function autoMap(category: Category, sheet: SheetData) {
  return Object.fromEntries(category.fields.map(field => { const index = sheet.headers.findIndex(header => [field.key,field.label,...(field.aliases || [])].some(alias => normalize(alias) === normalize(header))); return [field.key,index < 0 ? '' : String(index)]; }));
}
const labels: Record<string,string> = { create:'Would create', already_present:'Already present', needs_review:'Needs review', blocked:'Blocked' };

export default function ImportPreviewPage() {
  const {user,isLoading} = useAuth();
  const {locale}=useParams<{locale:string}>();
  const options = useApiQuery<Options>(['import-preview-options',process.env.NEXT_PUBLIC_API_BASE_URL||'',user?.id],()=>api.get('/imports/options'),{enabled:!!user && user.role === 'admin',retry:false});
  if(isLoading || (user?.role === 'admin' && options.isLoading))return <p role="status">Loading import setup…</p>;
  if(!user || user.role !== 'admin')return <Alert type="warning" title="Administrator access required">Only administrators can preview spreadsheet imports.</Alert>;
  return <div className="space-y-5">
    <Link className="inline-flex min-h-11 items-center underline" href={`/${locale}/admin/template-library`}>Independent reusable template library</Link>
    <ImportReceiptRecovery key={user.id} actorId={user.id} />
    <ReusableImportControls key={`reusable:${user.id}`} actor={user.id}/>
    {options.error || !options.data ? <Alert type="warning" title="Import setup unavailable"><p>{options.error?.message || 'An active pilot is required.'}</p><Button className="mt-3" variant="outline" onClick={()=>void options.refetch()}>Reload setup</Button></Alert> : <ImportWorkspace key={`${user.id}:${options.data.pilot.id}`} actor={user.id} options={options.data} reload={()=>void options.refetch()} />}
  </div>;
}

function ImportWorkspace({actor,options,reload}:{actor:string;options:Options;reload:()=>void}) {
  const [categoryId,setCategoryId]=useState('users'),[book,setBook]=useState<WorkbookData|null>(null),[sheetName,setSheetName]=useState(''),[fileName,setFileName]=useState('');
  const [mapping,setMapping]=useState<Record<string,string>>({}),[ignoreExtra,setIgnoreExtra]=useState(false),[error,setError]=useState(''),[task,setTask]=useState(''),[reviewing,setReviewing]=useState(false);
  const [preview,setPreview]=useState<Preview|null>(null),[filter,setFilter]=useState('all'),[visible,setVisible]=useState(20);
  const generation=useRef(0),alive=useRef(true),parseAbort=useRef<AbortController|null>(null),previewAbort=useRef<AbortController|null>(null),busy=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;parseAbort.current?.abort();previewAbort.current?.abort();};},[]);
  const category=options.categories.find(item=>item.id===categoryId)!;
  const sheet=book?.sheets.find(item=>item.name===sheetName);
  const invalidate=()=>{generation.current++;previewAbort.current?.abort();setReviewing(false);setPreview(null);setError('');setVisible(20);setFilter('all');};
  async function load(file?:File) {
    invalidate();parseAbort.current?.abort();setBook(null);setFileName('');setMapping({});setIgnoreExtra(false);
    if(!file)return;
    const controller=new AbortController();parseAbort.current=controller;const version=generation.current;setTask('Reading workbook…');
    try{const parsed=await readImportFile(file,controller.signal);if(!alive.current||version!==generation.current)return;const target=options.categories.find(item=>item.id===(parsed.category||category.id))!;setCategoryId(target.id);setBook(parsed);setFileName(file.name);setSheetName(parsed.sheets[0].name);setMapping(autoMap(target,parsed.sheets[0]));}
    catch(failure){if(alive.current&&version===generation.current&&!controller.signal.aborted)setError((failure as Error).message);}
    finally{if(alive.current&&version===generation.current)setTask('');}
  }
  async function download() {
    if(task)return;const controller=new AbortController();parseAbort.current=controller;setTask('Preparing Excel template…');setError('');
    try{await downloadImportTemplate({category:category.id,fields:category.fields.filter(field=>!field.legacy),schools:options.schools,components:options.components},controller.signal);}
    catch(failure){if(alive.current&&!controller.signal.aborted)setError((failure as Error).message);}
    finally{if(alive.current)setTask('');}
  }
  const used=Object.values(mapping).filter(value=>value!=='');
  const repeated=new Set(used).size!==used.length;
  const missing=category.fields.some(field=>field.required&&!(field.key==='school_name'&&mapping.school_id)&&!(mapping[field.key]||mapping[field.key]==='0'));
  const unmapped=sheet?.headers.filter((_,index)=>!used.includes(String(index)))||[];
  async function review() {
    if(busy.current||!sheet||missing||repeated||(unmapped.length&&!ignoreExtra))return;
    busy.current=true;setReviewing(true);setError('');setPreview(null);const version=generation.current;
    const controller=new AbortController();previewAbort.current=controller;
    try{
      const rows=sheet.rows.map(row=>({row_number:row.row_number,values:Object.fromEntries(category.fields.filter(field=>mapping[field.key]!=='').map(field=>[field.key,row.cells[Number(mapping[field.key])]??'']))}));
      const body=JSON.stringify({category:category.id,pilot_id:options.pilot.id,rows});
      if(new TextEncoder().encode(body).length>262144)throw Error('Selected data exceeds the 256 KiB preview limit. Use fewer rows.');
      const result=await apiRequest<Preview>('/imports/preview',{method:'POST',body,signal:controller.signal});
      if(alive.current&&version===generation.current)setPreview(result);
    }catch(failure){if(alive.current&&version===generation.current&&!controller.signal.aborted)setError((failure as {message?:string}).message||'Unable to preview this data.');}
    finally{busy.current=false;if(alive.current&&version===generation.current)setReviewing(false);}
  }
  const matching=preview?.rows.filter(row=>filter==='all'||row.status===filter)||[];
  return <div className="min-w-0 space-y-5">
    <div><h1 className="text-2xl font-semibold">Import data</h1><p className="mt-1 text-sm text-muted-foreground break-words">Review spreadsheet data for {options.pilot.name} before saving.</p></div>
    <Alert type="info" title="Review before saving">Preview every file and correct conflicts before saving. Enabled save controls appear below the preview. User accounts stay inactive until secure setup; imports do not send emails or assign work.</Alert>
    {options.release?.managed&&<Alert type={options.release.available?'info':'warning'} title="Import release status">{options.release.available?'Import saving is available for your account under release settings. Each writer still needs technical setup and permission checks.':'New import saving is paused, restricted to selected test accounts, or needs technical setup. Spreadsheet preview and your saved receipt checks remain available.'} Test users write to the actual data in the selected environment; use designated test accounts and clearly identified test records.</Alert>}
    <Card className="min-w-0 space-y-4 p-4 sm:p-6">
      <div><label htmlFor="import-category" className="mb-1 block text-sm font-medium">Data to import</label><select id="import-category" className={control} value={categoryId} disabled={!!task} onChange={event=>{invalidate();setCategoryId(event.target.value);setIgnoreExtra(false);if(sheet)setMapping(autoMap(options.categories.find(item=>item.id===event.target.value)!,sheet));}}>{options.categories.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
      <div className="flex flex-col flex-wrap gap-2 sm:flex-row"><Button variant="outline" disabled={!!task||reviewing} onClick={()=>void download()}>Download Excel template</Button><Button variant="outline" disabled={!!task||reviewing} onClick={()=>void downloadCsvImportTemplate({category:category.id,fields:category.fields,schools:options.schools,components:options.components}).catch(failure=>setError(failure.message))}>Download CSV headers</Button><Button variant="outline" disabled={!!task||reviewing} onClick={()=>{invalidate();reload();}}>Reload setup</Button></div>
      <p className="text-sm text-muted-foreground">For Excel, fill the blank Data sheet. Instructions and examples are guidance only. CSV contains headers; add your own rows. Survey files hold one questionnaire: repeat its name, type and period on every question row, in the desired question order.</p>
      <p className="text-sm text-muted-foreground">Use .xlsx or UTF-8 .csv, up to 3 MiB and 200 data rows per sheet. Put headers in row 1. Formulas, merged cells, macros and embedded links are not supported. Enter phone numbers as text. Put the school name in the school_name column; the system resolves its internal reference.</p>
      <div><label htmlFor="import-file" className="mb-1 block text-sm font-medium">Choose spreadsheet</label><input id="import-file" type="file" accept=".xlsx,.csv" disabled={!!task} className={`${control} min-w-0 file:mr-3 file:rounded file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-secondary-foreground`} onChange={event=>void load(event.target.files?.[0])}/></div>
      {!!task&&<div className="flex flex-wrap items-center gap-3"><p role="status">{task}</p><Button variant="outline" onClick={()=>{parseAbort.current?.abort();generation.current++;setTask('');}}>Cancel</Button></div>}
      {book&&sheet&&<>
        <p className="break-words text-sm text-muted-foreground">{fileName} · {sheet.rows.length} data rows</p>
        <div><label htmlFor="import-sheet" className="mb-1 block text-sm font-medium">Worksheet</label><select id="import-sheet" className={control} value={sheetName} onChange={event=>{invalidate();setSheetName(event.target.value);setIgnoreExtra(false);setMapping(autoMap(category,book.sheets.find(item=>item.name===event.target.value)!));}}>{book.sheets.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}</select></div>
        <fieldset className="min-w-0 space-y-3"><legend className="mb-2 font-semibold">Match spreadsheet columns</legend>{category.fields.filter(field=>!field.legacy||!!mapping[field.key]).map(field=><div key={field.key} className="grid min-w-0 gap-1 sm:grid-cols-2 sm:items-center sm:gap-4"><label htmlFor={`map-${field.key}`} className="text-sm font-medium">{field.label}{field.required?' *':''}</label><select id={`map-${field.key}`} className={control} value={mapping[field.key]??''} onChange={event=>{invalidate();setMapping(old=>({...old,[field.key]:event.target.value}));setIgnoreExtra(false);}}><option value="">{field.required?'Choose column':'Not provided'}</option>{sheet.headers.map((header,index)=><option key={index} value={String(index)}>{header}</option>)}</select></div>)}</fieldset>
        {repeated&&<p role="alert" className="text-sm text-red-700 dark:text-red-300">Each spreadsheet column can be mapped only once.</p>}
        {!!unmapped.length&&<label className="flex min-w-0 items-start gap-3 rounded-md border border-border p-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={ignoreExtra} onChange={event=>{invalidate();setIgnoreExtra(event.target.checked);}}/><span className="break-words [overflow-wrap:anywhere]">Ignore these unused columns: {unmapped.join(', ')}</span></label>}
        <Button onClick={()=>void review()} disabled={reviewing||!!task||!sheet.rows.length||missing||repeated||(!ignoreExtra&&!!unmapped.length)} loading={reviewing}>Preview import</Button>
      </>}
      {error&&<Alert type="error" title="Preview unavailable">{error}</Alert>}
    </Card>
    {!!options.schools.length&&<details className="rounded-lg border border-border bg-card p-4"><summary className="cursor-pointer font-medium">Available school names</summary><ul className="mt-3 space-y-3 text-sm">{options.schools.map(school=><li key={school.id} className="min-w-0 break-words"><span className="block">{school.name}</span></li>)}</ul></details>}
    {['activities','surveys'].includes(category.id)&&!!options.components.length&&<details className="rounded-lg border border-border bg-card p-4"><summary className="cursor-pointer font-medium">Available component names</summary><ul className="mt-3 space-y-3 text-sm">{options.components.map(component=><li key={component.id} className="min-w-0 break-words">{component.name}</li>)}</ul></details>}
    {preview&&<section className="min-w-0 space-y-4" aria-label="Import preview results">
      <h2 className="text-lg font-semibold">Preview results</h2><p className="text-sm text-muted-foreground">{preview.message}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(labels).map(([status,label])=><Card key={status} className="min-w-0 p-3"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{preview.summary[status]||0}</p></Card>)}</div>
      {category.id==='users' && options.user_apply_enabled && <UserImportSave key={preview.fingerprint} pilotId={options.pilot.id} pilotName={options.pilot.name} fingerprint={preview.fingerprint} rows={preview.rows} />}
      {category.id!=='users'&&<ReusableImportControls key={`reusable:${category.id}:${preview.fingerprint}`} actor={actor} pilot={options.pilot} category={category.id} preview={preview} enabled={options.reusable_apply_enabled}/>}
      <div><label htmlFor="preview-filter" className="mb-1 block text-sm font-medium">Show results</label><select id="preview-filter" className={control} value={filter} onChange={event=>{setFilter(event.target.value);setVisible(20);}}><option value="all">All rows</option>{Object.entries(labels).map(([status,label])=><option key={status} value={status}>{label}</option>)}</select></div>
      {matching.slice(0,visible).map(row=><Card key={row.row_number} className="min-w-0 space-y-3 p-4 [overflow-wrap:anywhere]"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Row {row.row_number}</h3><span className={`rounded-full px-3 py-1 text-xs font-medium ${row.status==='blocked'?'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200':row.status==='needs_review'?'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200':'bg-secondary text-secondary-foreground'}`}>{labels[row.status]}</span></div><p className="text-sm">{String(row.values.full_name||row.values.name||row.values.email||'')}</p>{!!row.errors.length&&<ul className="space-y-1 text-sm text-red-700 dark:text-red-300">{row.errors.map((message,i)=><li key={i}>{message}</li>)}</ul>}{!!row.notes.length&&<ul className="space-y-1 text-sm text-muted-foreground">{row.notes.map((message,i)=><li key={i}>{message}</li>)}</ul>}<details><summary className="cursor-pointer py-2 text-sm font-medium">View mapped values</summary><dl className="mt-2 space-y-3 text-sm">{category.fields.filter(field=>!field.legacy).map(field=><div key={field.key}><dt className="font-medium">{field.label}</dt><dd className="whitespace-pre-wrap text-muted-foreground">{String(row.values[field.key]??'')}</dd></div>)}</dl></details></Card>)}
      {!matching.length&&<p>No rows match this filter.</p>}{matching.length>visible&&<Button variant="outline" onClick={()=>setVisible(value=>value+20)}>Show more rows</Button>}
    </section>}
  </div>;
}
