// components/surveys/survey-form.tsx - UPDATED WITH MULTI-SUBMIT SUPPORT
'use client';

import { useState, useEffect, useRef } from 'react';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import { api } from '@/lib/api/api';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useApiQuery } from '@/lib/hooks/use-api';
import { useQueryClient } from '@tanstack/react-query';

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
  const queryClient=useQueryClient();
  const busy=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [schoolId,setSchoolId]=useState('');
  const options=useApiQuery<{pilot_id:string;school_required:boolean;schools:{id:string;name:string}[]}>(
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
    if(busy.current)return;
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
        ...(schoolId?{school_id:schoolId}:{})
      };



      await api.post('/survey-assignments/submit-response', payload);
      if(!mounted.current||localStorage.getItem('token')!==submittingToken)return;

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
    const value = responses[question.id] || '';

    switch (question.question_type) {
      case 'agree_disagree_unsure':
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center">
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value="agree"
                  checked={value === 'agree'}
                  onChange={(e) => setResponses({...responses, [question.id]: e.target.value})}
                  className="h-4 w-4 text-blue-600"
                  disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
                  required={question.is_required}
                />
                <span className="ml-2">Agree (Ndabyemera)</span>
              </label>
              <label className="inline-flex items-center">
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value="disagree"
                  checked={value === 'disagree'}
                  onChange={(e) => setResponses({...responses, [question.id]: e.target.value})}
                  className="h-4 w-4 text-blue-600"
                  disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
                  required={question.is_required}
                />
                <span className="ml-2">Disagree (Simbyemera)</span>
              </label>
              <label className="inline-flex items-center">
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value="unsure"
                  checked={value === 'unsure'}
                  onChange={(e) => setResponses({...responses, [question.id]: e.target.value})}
                  className="h-4 w-4 text-blue-600"
                  disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
                  required={question.is_required}
                />
                <span className="ml-2">Unsure (Simbizi neza)</span>
              </label>
            </div>
          </div>
        );

      case 'yes_no':
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-4">
              {['yes', 'no'].map((option) => (
                <label key={option} className="inline-flex items-center">
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    value={option}
                    checked={value === option}
                    onChange={(e) => setResponses({...responses, [question.id]: e.target.value})}
                    className="h-4 w-4 text-blue-600"
                    disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
                    required={question.is_required}
                  />
                  <span className="ml-2 capitalize">{option}</span>
                </label>
              ))}
            </div>
          </div>
        );

      case 'likert_agreement':
        return (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                'strongly_disagree',
                'disagree',
                'neutral',
                'agree',
                'strongly_agree',
              ].map((option) => (
                <label key={option} className="inline-flex items-center">
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    value={option}
                    checked={value === option}
                    onChange={(e) => setResponses({...responses, [question.id]: e.target.value})}
                    className="h-4 w-4 text-blue-600"
                    disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
                    required={question.is_required}
                  />
                  <span className="ml-2 capitalize">{option.replace(/_/g, ' ')}</span>
                </label>
              ))}
            </div>
          </div>
        );
      case 'scale_1_10':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm text-gray-500 mb-2">
              <span>1 (Extremely)</span>
              <span>10 (Not at all)</span>
            </div>
            <div className="flex justify-between px-4">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                <label key={num} className="inline-flex flex-col items-center">
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    value={num}
                    checked={value === num}
                    onChange={(e) => setResponses({...responses, [question.id]: parseInt(e.target.value)})}
                    className="h-4 w-4 text-blue-600"
                    disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
                    required={question.is_required}
                  />
                  <span className="text-xs mt-1">{num}</span>
                </label>
              ))}
            </div>
          </div>
        );

      case 'media':
        return (
          <div className="space-y-3">
            <input
              type="file"
              accept={SURVEY_MEDIA_ACCEPT}
              onChange={(e) => handleMediaChange(question.id, e.target.files?.[0] || null)}
              className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-md file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
              disabled={isSubmitting || mediaUploadStatus[question.id] === 'uploading'}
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

      case 'text':
      default:
        return (
          <div>
            <textarea
              value={value}
              onChange={(e) => setResponses({...responses, [question.id]: e.target.value})}
              className="w-full h-32 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter your response here..."
              disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
              required={question.is_required}
              rows={4}
            />
            <p className="text-xs text-gray-500 mt-1">
              Please provide a detailed response.
            </p>
          </div>
        );
    }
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
      {options.isLoading||options.isFetching?<p role="status">Checking survey setup…</p>:options.error?<Alert type="error" title="Survey setup unavailable">{options.error.message}<Button type="button" variant="outline" onClick={()=>void options.refetch()}>Reload setup</Button></Alert>:null}
      {options.data?.school_required&&!options.data.schools.length&&<Alert type="warning" title="School assignment required">No eligible school is linked to your account in the active pilot. Ask a coordinator or administrator to review your assignment.</Alert>}
      {options.data&&options.data.schools.length>0&&<div><label htmlFor="response-school" className="block text-sm font-medium">School for this response</label><select id="response-school" className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base" value={schoolId} onChange={event=>setSchoolId(event.target.value)} disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data} required={options.data.school_required||options.data.schools.length>1}><option value="">Choose a school…</option>{options.data.schools.map(school=><option key={school.id} value={school.id}>{school.name}</option>)}</select></div>}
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
        <div key={question.id || index} className="border border-gray-200 rounded-lg p-6">
          <div className="mb-4">
            <div className="flex items-start mb-2">
              <span className="bg-gray-100 text-gray-800 text-sm font-medium px-2.5 py-0.5 rounded mr-2">
                {index + 1}
              </span>
              <label className="block text-base font-medium text-gray-900">
                {question.question_text}
                {question.is_required && <span className="text-red-500 ml-1">*</span>}
              </label>
            </div>
            {question.is_required && (
              <p className="text-sm text-gray-500 mb-3">This question is required</p>
            )}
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
            disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data}
            className="px-6"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="default"
            disabled={isSubmitting||options.isFetching||Boolean(options.error)||!options.data||Boolean(options.data.school_required&&!options.data.schools.length)}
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
