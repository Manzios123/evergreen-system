import type {TemplateSpec} from './workbook';
const EXAMPLES:Record<string,Record<string,string>>={
 users:{full_name:'Example Person',email:'person@example.invalid',phone:'+250788123456',role:'facilitator',school_name:'Copy a school name from SchoolReferences'},
 schools:{name:'Example school (replace before uploading)',province:'Northern',district:'Example district',address:'Example address'},
 contacts:{school_name:'Copy a school name from SchoolReferences',name:'Example contact',email:'contact@example.invalid',phone:'0788000000',role:'Head teacher',is_primary:'no'},
 activities:{name:'Example activity (replace before uploading)',purpose:'Describe the learning goal',duration_minutes:'30',materials_needed:'Paper and pencils',facilitator_notes:'Describe each facilitation step',component_names:'Copy names from ComponentReferences; separate with semicolons'},
 surveys:{name:'Example questionnaire (replace before uploading)',survey_type:'student',survey_period:'post_activity',description:'Describe the purpose',question_text:'Did this activity help you?',question_type:'yes_no',is_required:'yes',component_name:''},
};
export function templateGuide(spec:TemplateSpec){
 const fields=spec.fields.filter(f=>!f.legacy);
 if(!EXAMPLES[spec.category]||!fields.length)throw Error('Choose a supported template category.');
 return {fields,instructions:[['Field','Requirement'],...fields.map(f=>[f.key,`${f.required?'Required':'Optional'}: ${f.label}`]),
 ['Start','Fill the blank Data sheet only. Examples are demonstrations; replace them with real data.'],
 ['Safety','Preview before saving. No matches are overwritten and no assignments or answers are imported.'],
 ['Limits','200 preview rows; save up to 10 new users or 5 other records at a time. Survey files contain one questionnaire with up to 50 questions.'],
 ['School names','Copy an available name from SchoolReferences; an exact unique match is required. Do not enter internal IDs.'],
 ['Component names','Copy names from ComponentReferences. For activities separate multiple names with semicolons.'],
 ['Phone numbers','Format phone columns as Text before entering data to preserve zeroes and +.'],
 ...(spec.category==='users'&&fields.some(f=>f.key==='phone')?[['User contact numbers','Optional. Use 0788123456 or +250788123456; use + and the country code outside Rwanda. Each number must belong to only one account. Saving a number does not enable phone sign-in. Email is still required.']]:[]),
 ['Survey rows','Repeat the same name, type, period and description on every question row. Row order is question order.'],
 ['Survey types','student; volunteer; activity_monitoring'],['Survey periods','pre_activity; post_activity'],
 ['Answer formats','agree_disagree_unsure; yes_no; likert_agreement; scale_1_5; scale_1_10; text; number; media; single_choice; multiple_choice; dropdown'],
 ['Custom choices','For single_choice, multiple_choice or dropdown, put 2–20 labels in options separated by semicolons. Other formats leave options blank. Saving custom formats requires the survey authoring release. Add images in the editor.'],
 ['English review','Text questions in reviewed collection need english_review=yes for narratives or no for names and identifiers. Leave this field blank for other answer formats. Originals are retained and English requires independent coordinator/admin approval.'],
 ['Yes/no fields','Use yes or no for is_required and is_primary.'],['User roles','facilitator; volunteer; coordinator. Admins cannot be imported.'],
 ['School access','Imported accounts stay inactive pending setup. School staff responsibilities still require the dedicated school-access workflow.'],
 ['Destination','The application shows the active pilot before saving. Publishing in the reusable library can be done independently of pilots.']],
 examples:[fields.map(f=>f.key),fields.map(f=>EXAMPLES[spec.category][f.key]??'')]};
}
export function makeCsvTemplate(spec:TemplateSpec){return '\uFEFF'+templateGuide(spec).fields.map(f=>'"'+f.key.replaceAll('"','""')+'"').join(',')+'\r\n';}
