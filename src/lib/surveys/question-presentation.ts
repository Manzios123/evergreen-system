export const QUESTION_CHOICES:Record<string,{value:string;label:string}[]>={
 agree_disagree_unsure:[{value:'agree',label:'Agree (Ndabyemera)'},{value:'disagree',label:'Disagree (Simbyemera)'},{value:'unsure',label:'Unsure (Simbizi neza)'}],
 yes_no:[{value:'yes',label:'Yes'},{value:'no',label:'No'}],
 likert_agreement:['strongly_disagree','disagree','neutral','agree','strongly_agree'].map(value=>({value,label:value.replaceAll('_',' ')})),
};
export const ANSWER_LABELS:Record<string,string>={agree_disagree_unsure:'Agree / disagree / unsure',yes_no:'Yes / no',likert_agreement:'Agreement scale',scale_1_5:'Scale from 1 to 5',scale_1_10:'Scale from 1 to 10',text:'Paragraph',number:'Number',media:'Image or file answer',single_choice:'Multiple choice (one answer)',multiple_choice:'Checkboxes (several answers)',dropdown:'Dropdown (one answer)'};
export function customQuestionChoices(raw:unknown):string[]{
 try{const value=typeof raw==='string'?JSON.parse(raw):raw;return Array.isArray(value)&&value.length>=2&&value.length<=20&&value.every(x=>typeof x==='string'&&!!x.trim())?value:[];}catch{return [];}
}
