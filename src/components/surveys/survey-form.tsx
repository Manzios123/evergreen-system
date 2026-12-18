// components/surveys/survey-form.tsx - UPDATED WITH MULTI-SUBMIT SUPPORT
'use client';

import { useState, useEffect, useRef } from 'react';
import {useEarlyAccess} from '@/components/features/early-access';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import { api,apiRequest } from '@/lib/api/api';
import { useRouter,useParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useApiQuery } from '@/lib/hooks/use-api';
import { useQueryClient } from '@tanstack/react-query';
import {SurveyQuestionField} from './survey-question-field';
import {AuthorImage,AuthorImageValue} from './author-image';
import {reviewOperationId,reviewOperationKey,checkReviewOperation} from '@/lib/surveys/review-operation';

const SURVEY_MEDIA_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const SURVEY_MEDIA_ACCEPT = SURVEY_MEDIA_ALLOWED_TYPES.join(',');
const SURVEY_MEDIA_MAX_SIZE = 10 * 1024 * 1024;

interface SurveyFormProps {
  survey: any;
  onComplete: () => void;
  assignmentId: string;
  surveyType: string;
}

interface SurveyMediaAnswer {
  media_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  media_url: string;
}

function SurveyFormContent({ survey, onComplete, assignmentId, surveyType }: SurveyFormProps) {
  const router = useRouter();
  const {user}=useAuth();
  const actor=user?.id;
  const early=useEarlyAccess();
  const {locale}=useParams<{locale:string}>();
  const reviewScope=reviewOperationKey(actor||'',process.env.NEXT_PUBLIC_API_BASE_URL||'',assignmentId);
  const [surveyOperation,setSurveyOperation]=useState(''),[sourceLanguage,setSourceLanguage]=useState('auto');
  const retryBody=useRef<any>(null);
  useEffect(()=>{try{const id=sessionStorage.getItem(reviewScope);setSurveyOperation(reviewOperationId(id)?id:'');}catch{/* Copy the displayed reference when storage is unavailable. */}},[reviewScope]);
  const rememberSurveyOperation=(id:string)=>{setSurveyOperation(id);try{if(id)sessionStorage.setItem(reviewScope,id);else sessionStorage.removeItem(reviewScope);}catch{/* The visible ID remains usable. */}};
  const showReviewedSubmission=(id:string)=>{const role=user?.role==='admin'?'admin':user?.role==='coordinator'?'coordinator':'volunteer';rememberSurveyOperation('');router.push(`/${locale}/${role}/survey-review/${id}`);};
  const authoring=useApiQuery<{data:{library_backed:true;header_image:AuthorImageValue|null;images:{position:number;image:AuthorImageValue}[]}|null}>(
    ['survey-illustrations',process.env.NEXT_PUBLIC_API_BASE_URL||'',actor,survey.id,assignmentId],()=>apiRequest(`/api/survey-authoring/${encodeURIComponent(survey.id)}?assignment_id=${encodeURIComponent(assignmentId)}`),
    {enabled:Boolean(early.visible&&actor&&survey.id&&assignmentId),placeholderData:undefined,retry:false});
  const queryClient=useQueryClient();
  const busy=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [schoolId,setSchoolId]=useState('');
  const options=useApiQuery<{pilot_id:string;school_required:boolean;review_mode?:'review';schools:{id:string;name:string}[]}>(
    ['survey-submission-options',actor,assignmentId],()=>api.get(`/survey-assignments/${encodeURIComponent(assignmentId)}/submission-options`),
    {enabled:Boolean(actor&&assignmentId),placeholderData:undefined,staleTime:0,refetchOnMount:'always'});
  useEffect(()=>{if(options.data?.schools.length===1)setSchoolId(options.data.schools[0].id);},[options.data]);
  useEffect(()=>()=>{if(actor)queryClient.removeQueries({queryKey:['survey-submission-options',actor,assignmentId]});},[actor,assignmentId,queryClient]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  
  // Note: student surveys are one form per student (the backend always
  // stores total_students = 1 per submission - see submit-response in
  // survey-assignment.routes.ts) - there used to be a "Total Number of
  // Students" question here asking for an aggregate count, but that assumed
  // a form could represent multiple students at once, which isn't how this
  // survey is actually used. Removed per explicit product decision.
  const [responses, setResponses] = useState<Record<string, any>>({});
  const [mediaUploadStatus, setMediaUploadStatus] = useState<Record<string, 'uploading' | 'uploaded' | 'error'>>({});

  useEffect(() => {
    const questions = getQuestions();
    if (questions.length > 0 && !isInitialized) {
      const initialResponses: Record<string, any> = {};
      questions.forEach((question: any) => {
        initialResponses[question.id] = '';
      });
      setResponses(initialResponses);
      setIsInitialized(true);
    }
  }, [survey, isInitialized, assignmentId, surveyType]);

  const getQuestions = () => {
    if (!survey) return [];
    
    if (survey.template?.questions) {
      return survey.template.questions;
    } else if (survey.questions) {
      return survey.questions;
    } else if (Array.isArray(survey)) {
      return survey;
    }
    return [];
  };

  const questions = getQuestions();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(busy.current||surveyOperation)return;
    if(!options.data||options.isFetching||options.error){setError('Reload the survey setup before submitting.');return;}
    if((options.data.school_required||options.data.schools.length>1)&&!schoolId){setError('Select the school for this response.');return;}
    busy.current=true;
    const submittingToken=localStorage.getItem('token');
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      // Validate required questions
      const requiredQuestions = questions.filter((q: any) => q.is_required);
      const missingRequired = requiredQuestions.filter((q: any) => {
        const response = responses[q.id];
        return response === undefined || response === null || response === '' || (Array.isArray(response) && response.length === 0);
      });
      
      if (missingRequired.length > 0) {
        setError(`Please answer all required questions: ${missingRequired.map((q: any, index: number) => questions.indexOf(q) + 1).join(', ')}`);
        busy.current=false;
        setIsSubmitting(false);
        return;
      }

      if (Object.values(mediaUploadStatus).includes('uploading')) {
        setError('Please wait for media uploads to finish before submitting.');
        busy.current=false;
        setIsSubmitting(false);
        return;
      }

      if (Object.values(mediaUploadStatus).includes('error')) {
        setError('Please replace any media files that failed to upload before submitting.');
        busy.current=false;
        setIsSubmitting(false);
        return;
      }

      // Prepare final responses
      let finalResponses = { ...responses };

      // Submit response
      const payload = {
        assignment_id: assignmentId,
        responses: finalResponses,
        ...(schoolId?{school_id:schoolId}:{}),
        ...(options.data.review_mode==='review'?{operation_id:surveyOperation||crypto.randomUUID(),source_language:sourceLanguage}:{})
      };



      if(options.data.review_mode==='review'){rememberSurveyOperation(payload.operation_id!);retryBody.current=payload;}
      const saved=await api.post<any>('/survey-assignments/submit-response', payload);
      if(!mounted.current||localStorage.getItem('token')!==submittingToken)return;
      if(options.data.review_mode==='review'){
        if(!reviewOperationId(saved.collection_submission_id)||saved.response_id!==payload.operation_id)throw Error('The saved survey could not be confirmed. Check its operation reference.');
        retryBody.current=null;showReviewedSubmission(saved.collection_submission_id);return;
      }

      // For student surveys, reset the form and show success message
      if (surveyType === 'student') {
        // Clear form for next submission
        const resetResponses: Record<string, any> = {};
        questions.forEach((question: any) => {
          resetResponses[question.id] = '';
        });
        setResponses(resetResponses);
        setMediaUploadStatus({});

        // Show success message
        setSuccessMessage('Student survey submitted successfully! You can submit another survey.');

        // Call onComplete which will refresh stats but not redirect
        onComplete();

        // Clear success message after 5 seconds
        setTimeout(() => {
          setSuccessMessage(null);
        }, 5000);
      } else {
        // For volunteer surveys, call onComplete which will refresh and redirect
        onComplete();
      }
      
    } catch (err: any) {
      if(options.data?.review_mode==='review'&&[400,403,404,409,413].includes(err.status)){rememberSurveyOperation('');retryBody.current=null;}
      console.error('Survey submission error:', err);
      
      let errorMessage = 'Failed to submit survey. Please try again.';
      
      if (err.response) {
        try {
          const errorData = await err.response.json();
          errorMessage = errorData.message || errorData.error || errorMessage;
        } catch (parseError) {
          errorMessage = err.message || errorMessage;
        }
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      setError(errorMessage);
    } finally {
      busy.current=false;
      setIsSubmitting(false);
    }
  };

  const handleMediaChange = async (questionId: string, file: File | null) => {
    setError(null);

    if (!file) {
      setResponses((current) => ({ ...current, [questionId]: '' }));
      setMediaUploadStatus((current) => {
        const next = { ...current };
        delete next[questionId];
        return next;
      });
      return;
    }

    if (!SURVEY_MEDIA_ALLOWED_TYPES.includes(file.type)) {
      setResponses((current) => ({ ...current, [questionId]: '' }));
      setMediaUploadStatus((current) => ({ ...current, [questionId]: 'error' }));
      setError('Invalid file type. Upload a JPG, PNG, WebP, or PDF file.');
      return;
    }

    if (file.size > SURVEY_MEDIA_MAX_SIZE) {
      setResponses((current) => ({ ...current, [questionId]: '' }));
      setMediaUploadStatus((current) => ({ ...current, [questionId]: 'error' }));
      setError('File is too large. Maximum size is 10MB.');
      return;
    }

    try {
      setMediaUploadStatus((current) => ({ ...current, [questionId]: 'uploading' }));
      const formData = new FormData();
      formData.append('media', file);
      const uploaded = await api.upload<SurveyMediaAnswer>('/survey-media', formData);
      setResponses((current) => ({ ...current, [questionId]: uploaded }));
      setMediaUploadStatus((current) => ({ ...current, [questionId]: 'uploaded' }));
    } catch (err: any) {
      setResponses((current) => ({ ...current, [questionId]: '' }));
      setMediaUploadStatus((current) => ({ ...current, [questionId]: 'error' }));
      setError(err?.message || 'Failed to upload media. Please try again.');
    }
  };

  const renderQuestionField = (question: any, index: number) => {
    const value = responses[question.id] ?? '';
    if(['single_choice','multiple_choice','dropdown'].includes(question.question_type)&&authoring.isFetching)return <p role="status" className="text-sm text-muted-foreground">Checking question format…</p>;
    if(question.question_type!=='media')return <SurveyQuestionField question={question} value={value} onChange={value=>setResponses({...responses,[question.id]:value})} disabled={isSubmitting||!!surveyOperation||options.isFetching||Boolean(options.error)||!options.data} name={`question-${question.id||index}`} legacyFallback legacyCustom={!authoring.data?.data?.library_backed}/>;

        return (
          <div className="space-y-3">
            <input
              type="file"
              accept={SURVEY_MEDIA_ACCEPT}
              onChange={(e) => handleMediaChange(question.id, e.target.files?.[0] || null)}
              className="block min-h-11 w-full rounded-md border border-input bg-background text-sm text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-sm file:font-medium file:text-secondary-foreground"
              disabled={isSubmitting||!!surveyOperation||options.isFetching||Boolean(options.error)||!options.data||mediaUploadStatus[question.id] === 'uploading'}
              required={question.is_required && !value}
            />
            <div className="text-xs text-gray-500">
              JPG, PNG, WebP, or PDF. Maximum size 10MB.
            </div>
            {mediaUploadStatus[question.id] === 'uploading' && (
              <p className="text-sm text-blue-700">Uploading media...</p>
            )}
            {mediaUploadStatus[question.id] === 'uploaded' && value?.file_name && (
              <p className="text-sm text-green-700">Uploaded: {value.file_name}</p>
            )}
            {mediaUploadStatus[question.id] === 'error' && (
              <p className="text-sm text-red-600">Upload failed. Choose another file.</p>
            )}
          </div>
        );


  };

  // Check if we have questions
  if (!questions || questions.length === 0) {
    return (
      <div className="text-center p-8">
        <Alert
          type="warning"
          title="No questions available"
        >
          <p>This survey doesn't have any questions configured.</p>
        </Alert>
        <Button
          onClick={() => router.push('/volunteer/surveys/volunteer')}
          variant="outline"
          className="mt-4"
        >
          Back to Surveys
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {options.data?.review_mode==='review'&&<Alert type="info" title="Original answer and English review"><p>Your original answers are saved first. Automatic English is a draft until another authorized coordinator/admin reviews it. Names and identifiers keep their original values.</p><label className="mt-3 block text-sm">Language used for narrative answers<select className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground" value={sourceLanguage} disabled={isSubmitting||!!surveyOperation} onChange={e=>setSourceLanguage(e.target.value)}><option value="auto">Detect automatically</option><option value="rw">Kinyarwanda</option><option value="en">English</option><option value="fr">French</option></select></label></Alert>}
      {surveyOperation&&<Alert type="warning" title="Keep this survey reference"><p className="break-all">{surveyOperation}</p><p>Check this operation before starting another submission. A missing result does not prove the save failed.</p><Button type="button" variant="outline" className="mt-2" disabled={isSubmitting} onClick={()=>{setIsSubmitting(true);void apiRequest(`/api/survey-review/operations/${surveyOperation}`).then(result=>{const receipt=checkReviewOperation(result,surveyOperation);if(mounted.current)showReviewedSubmission(receipt.submission_id);}).catch(e=>{if(mounted.current)setError(e.message||'The survey result is unconfirmed.');}).finally(()=>{if(mounted.current)setIsSubmitting(false);});}}>Check saved submission</Button>{retryBody.current&&<Button type="button" variant="outline" className="ml-2 mt-2" disabled={isSubmitting} onClick={()=>{if(busy.current)return;busy.current=true;setIsSubmitting(true);void api.post<any>('/survey-assignments/submit-response',retryBody.current).then(result=>{if(!reviewOperationId(result.collection_submission_id)||result.response_id!==surveyOperation)throw Error('Survey receipt does not match.');if(mounted.current)showReviewedSubmission(result.collection_submission_id);}).catch(e=>{if(mounted.current)setError(e.message||'Check the same survey reference.');}).finally(()=>{busy.current=false;if(mounted.current)setIsSubmitting(false);});}}>Retry the same saved request</Button>}</Alert>}
      {early.visible&&authoring.error&&<Alert type="warning" title="Illustrations unavailable"><p>Question images could not be loaded. Reload them before answering questions that depend on an image.</p><Button type="button" variant="outline" onClick={()=>void authoring.refetch()}>Reload illustrations</Button></Alert>}
      {early.visible&&authoring.data?.data?.header_image&&<AuthorImage image={authoring.data.data.header_image} assignmentId={assignmentId}/>}
      {options.isLoading||options.isFetching?<p role="status">Checking survey setup…</p>:options.error?<Alert type="error" title="Survey setup unavailable">{options.error.message}<Button type="button" variant="outline" onClick={()=>void options.refetch()}>Reload setup</Button></Alert>:null}
      {options.data?.school_required&&!options.data.schools.length&&<Alert type="warning" title="School assignment required">No eligible school is linked to your account in the active pilot. Ask a coordinator or administrator to review your assignment.</Alert>}
      {options.data&&options.data.schools.length>0&&<div><label htmlFor="response-school" className="block text-sm font-medium">School for this response</label><select id="response-school" className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base" value={schoolId} onChange={event=>setSchoolId(event.target.value)} disabled={isSubmitting||!!surveyOperation||options.isFetching||Boolean(options.error)||!options.data} required={options.data.school_required||options.data.schools.length>1}><option value="">Choose a school…</option>{options.data.schools.map(school=><option key={school.id} value={school.id}>{school.name}</option>)}</select></div>}
      {error && (
        <Alert
          type="error"
          title="Submission Error"
        >
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert
          type="success"
          title="Success!"
        >
          {successMessage}
        </Alert>
      )}

      {/* Student survey specific fields */}
      {surveyType === 'student' && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
          <h3 className="font-medium text-blue-900 mb-2">Student Survey Information</h3>
          <div className="text-sm text-blue-700 bg-blue-100 p-3 rounded">
            <p className="font-medium mb-1">Instructions:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Fill this out for one student's responses.</li>
              <li>When you're done, submit and fill it out again for the next student.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Survey questions */}
      {questions.map((question: any, index: number) => (
        <div key={question.id || index} className="min-w-0 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6">
          <div className="mb-4">
            <div className="flex items-start mb-2">
              <span className="mr-2 rounded bg-muted px-2.5 py-0.5 text-sm font-medium text-muted-foreground">
                {index + 1}
              </span>
              <label className="block break-words text-base font-medium text-card-foreground">
                {question.question_text}
                {question.is_required && <span className="text-red-500 ml-1">*</span>}
              </label>
            </div>
            {question.is_required && (
              <p className="text-sm text-gray-500 mb-3">This question is required</p>
            )}
            {early.visible&&authoring.data?.data?.images.find(item=>item.position===question.order_index)&&<div className="mt-4"><AuthorImage image={authoring.data.data.images.find(item=>item.position===question.order_index)!.image} assignmentId={assignmentId}/></div>}
            {renderQuestionField(question, index)}
          </div>
        </div>
      ))}

      <div className="flex flex-col sm:flex-row justify-between items-center pt-8 border-t">
        <div className="mb-4 sm:mb-0">
          <p className="text-sm text-gray-500">
            {questions.filter((q: any) => q.is_required).length} required questions
          </p>
        </div>
        <div className="flex space-x-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push('/volunteer/surveys/volunteer')}
            disabled={isSubmitting||!!surveyOperation||options.isFetching||Boolean(options.error)||!options.data}
            className="px-6"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="default"
            disabled={isSubmitting||!!surveyOperation||options.isFetching||Boolean(options.error)||!options.data||Boolean(options.data.school_required&&!options.data.schools.length)}
            className="px-8 min-w-32"
          >
            {isSubmitting ? (
              <>
                <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></span>
                Submitting...
              </>
            ) : surveyType === 'student' ? (
              'Submit Student Survey'
            ) : (
              'Submit Survey'
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function SurveyForm(props: SurveyFormProps) {
  const {user}=useAuth();
  return <SurveyFormContent key={`${user?.id||''}:${props.assignmentId}`} {...props}/>;
}
