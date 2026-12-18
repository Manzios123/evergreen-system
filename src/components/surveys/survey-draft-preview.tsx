'use client';
import {useState} from 'react';
import {AuthorImage,AuthorImageValue} from './author-image';
import {SurveyQuestionField,SurveyQuestionShape} from './survey-question-field';
import Button from '@/components/ui/button';
export function SurveyDraftPreview({name,description,headerImage,questions}:{name:string;description:string;headerImage?:AuthorImageValue;questions:(SurveyQuestionShape&{editor_id:string;image?:AuthorImageValue})[]}){
 const [phone,setPhone]=useState(false),[answers,setAnswers]=useState<Record<string,unknown>>({});
 return <section className="min-w-0 space-y-4" aria-label="Questionnaire preview"><div className="flex flex-wrap items-center gap-3"><p className="text-sm text-muted-foreground">Preview only. Responses and selected files are never submitted.</p><Button type="button" variant="outline" aria-pressed={phone} onClick={()=>setPhone(v=>!v)}>{phone?'Use full width':'Use phone width'}</Button><Button type="button" variant="outline" onClick={()=>setAnswers({})}>Clear preview answers</Button></div>
  <div className={`${phone?'mx-auto max-w-[360px]':'w-full'} min-w-0 space-y-4`}>
   <header className="space-y-3 rounded-xl border border-border border-t-4 border-t-green-600 bg-card p-4 text-card-foreground sm:p-6">{headerImage&&<AuthorImage image={headerImage}/>}<h2 className="break-words text-2xl font-semibold">{name||'Untitled questionnaire'}</h2>{description&&<p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{description}</p>}<p className="text-sm text-muted-foreground">* Required question</p></header>
   {questions.map((q,i)=><section key={q.editor_id} className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6"><h3 className="break-words font-medium">{i+1}. {q.question_text||'Untitled question'}{q.is_required&&<span className="ml-1 text-destructive">*</span>}</h3>{q.image&&<AuthorImage image={q.image}/>}<SurveyQuestionField question={{...q,is_required:false}} name={`preview-${q.editor_id}`} value={answers[q.editor_id]??''} onChange={value=>setAnswers(old=>({...old,[q.editor_id]:value}))}/></section>)}
  </div>
 </section>;
}
