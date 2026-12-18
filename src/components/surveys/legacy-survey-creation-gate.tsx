'use client';
import {type ReactNode} from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import Alert from '@/components/ui/alert';
import Button from '@/components/ui/button';
export function LegacySurveyCreationGate({children}:{children:ReactNode}){const {user}=useAuth();if(process.env.NEXT_PUBLIC_SURVEY_OFFERS_UI_ENABLED!=='true')return <>{children}</>;if(!user)return <Alert type="warning">Sign in to inspect survey setup.</Alert>;return <Gate key={user.id} actor={user.id}>{children}</Gate>;}
function Gate({actor,children}:{actor:string;children:ReactNode}){const {locale}=useParams<{locale:string}>(),backend=process.env.NEXT_PUBLIC_API_BASE_URL||'',query=useApiQuery<{data:{legacy_mode:string}}>(['school-survey-readiness',backend,actor,'admin'],()=>apiRequest('/api/survey-offers/readiness'),{retry:false,placeholderData:undefined,refetchOnMount:'always'});if(query.isFetching)return <p role="status">Checking assignment policy…</p>;if(query.error)return <div className="space-y-3"><Alert type="warning">Assignment policy could not be checked. {query.error.message}</Alert><Button variant="outline" onClick={()=>void query.refetch()}>Check setup again</Button></div>;if(query.data?.data.legacy_mode==='legacy')return <>{children}</>;return <div className="space-y-4 rounded-xl border border-border bg-card p-5"><h1 className="text-2xl font-semibold">Create a school survey</h1><Alert type="info">New school-scoped collection replaces pilot-wide legacy creation under the current policy. Choose a published questionnaire, school, recorder roles or a named recorder, respondent category and dates. Existing legacy history is retained.</Alert><Link className="inline-flex min-h-11 items-center underline" href={`/${locale}/admin/survey-offers`}>Open school surveys and setup status</Link><p className="text-sm text-muted-foreground">A technical pause may still prevent new collection. This link does not enable a release or move historical assignments.</p></div>;}
