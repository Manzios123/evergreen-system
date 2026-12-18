import type {AuthorImageValue} from '@/components/surveys/author-image';
export type DraftQuestion={editor_id:string;question_text:string;question_type:string;is_required:boolean;component_id:string|null;image?:AuthorImageValue;options?:string[];english_review?:boolean};
export function draftQuestion(value:Partial<Omit<DraftQuestion,'editor_id'>>={}):DraftQuestion{return {question_text:'',question_type:'yes_no',is_required:true,component_id:null,...value,...(value.question_type==='text'?{english_review:value.english_review??true}:{}),editor_id:crypto.randomUUID()};}
export function publishedQuestions(questions:DraftQuestion[]){return questions.map(({editor_id,...question})=>question);}
export function moveQuestion(questions:DraftQuestion[],from:number,to:number){if(from<0||to<0||from>=questions.length||to>=questions.length)return questions;const next=[...questions],[item]=next.splice(from,1);next.splice(to,0,item);return next;}
export function duplicateQuestion(questions:DraftQuestion[],index:number){if(questions.length>=50||!questions[index])return questions;const next=[...questions];next.splice(index+1,0,draftQuestion(questions[index]));return next;}
