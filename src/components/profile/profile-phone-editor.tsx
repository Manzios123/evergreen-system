'use client';

import {useEffect,useRef,useState} from 'react';
import {useEarlyAccess} from '@/components/features/early-access';
import {useAuth} from '@/components/providers/AuthProvider';
import {useApiQuery} from '@/lib/hooks/use-api';
import {apiRequest} from '@/lib/api/api';
import {Card} from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';

type PhoneData={phone:string|null;revision:number;login_enabled:boolean;can_edit:boolean;approval_status?:'pending'|'approved'|'revoked'|'not_added'};
export function ProfilePhoneEditor(){
  const early=useEarlyAccess(),{user}=useAuth();
  if(!early.visible||process.env.NEXT_PUBLIC_PHONE_NUMBERS_UI_ENABLED!=='true'||!user)return null;
  return <PhoneEditor key={user.id} actor={user.id}/>;
}
function PhoneEditor({actor}:{actor:string}){
  const query=useApiQuery<{data:PhoneData}>(['account-phone',actor],()=>apiRequest('/api/account-phone'),{retry:false,gcTime:0,placeholderData:undefined});
  const [phone,setPhone]=useState(''),[password,setPassword]=useState(''),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const live=useRef(true),lock=useRef(false);
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  useEffect(()=>{if(query.data&&!dirty)setPhone(query.data.data.phone??'');},[query.data,dirty]);
  async function reload(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{const result=await query.refetch();if(result.error)throw result.error;if(live.current&&result.data){setPhone(result.data.data.phone??'');setDirty(false);setUncertain(false);setPassword('');}}
    catch(e){if(live.current)setError(e instanceof Error?e.message:'Phone details could not be loaded.');}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  async function save(event:React.FormEvent){
    event.preventDefault();if(lock.current||!query.data||uncertain||!query.data.data.can_edit)return;
    lock.current=true;setBusy(true);setError('');setMessage('');
    try{
      const expected=query.data.data.revision;
      const result=await apiRequest<{data:PhoneData}>('/api/account-phone',{method:'PUT',body:JSON.stringify({phone,current_password:password,expected_revision:expected})});
      if(!result.data||result.data.revision!==expected+1||result.data.login_enabled!==false)throw Error('The phone change could not be confirmed. Reload details before retrying.');
      if(!live.current)return;
      setPhone(result.data.phone??'');setDirty(false);setMessage(result.data.phone?'Phone number saved. It needs confirmation before phone sign-in.':'Phone number removed. Phone sign-in is disabled.');
      const refreshed=await query.refetch();if(refreshed.error)throw refreshed.error;
    }catch(e){if(live.current){setError((e as {message?:string})?.message||'The phone change could not be confirmed.');setUncertain(true);}}
    finally{lock.current=false;if(live.current){setPassword('');setBusy(false);}}
  }
  const disabled=busy||query.isLoading||!!query.error||!query.data?.data.can_edit;
  return <Card className="space-y-4 p-4 sm:p-6">
    <div><h2 className="text-lg font-semibold">Phone number</h2><p className="mt-1 text-sm text-muted-foreground">An administrator or your assigned coordinator must confirm your number before you can use it to sign in. Email sign-in stays available.</p></div>
    {query.data?.data.phone&&<p role="status" className="text-sm text-muted-foreground">{query.data.data.login_enabled?'Phone sign-in is available with your existing password.':query.data.data.approval_status==='approved'?'Number confirmed. Phone sign-in is not currently enabled for this account.':query.data.data.approval_status==='revoked'?'Phone confirmation was revoked. Use your email to sign in.':'Waiting for phone confirmation.'}</p>}
    {query.isLoading&&<p role="status" className="text-sm text-muted-foreground">Loading phone details…</p>}
    {query.error&&<Alert type="warning">Phone details are unavailable. Your existing account is unchanged.</Alert>}
    {error&&<Alert type="error">{error}</Alert>}
    {message&&<Alert type="success">{message}</Alert>}
    {query.data&&!query.data.data.can_edit&&<p className="text-sm text-muted-foreground">Phone changes are currently paused.</p>}
    <form onSubmit={save} className="space-y-4">
      <label className="block text-sm font-medium">Contact phone number
        <input type="tel" autoComplete="tel" inputMode="tel" maxLength={64} value={phone} onChange={event=>{setPhone(event.target.value);setDirty(true);setMessage('');}} disabled={disabled||uncertain} placeholder="0788 123 456 or +250788123456" aria-describedby="profile-phone-help" className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground disabled:opacity-60"/>
      </label>
      <p id="profile-phone-help" className="text-sm text-muted-foreground">Use a Rwanda number or include the country code for other countries. Leave blank to remove it.</p>
      <label className="block text-sm font-medium">Current password
        <input type="password" autoComplete="current-password" required value={password} onChange={event=>setPassword(event.target.value)} disabled={disabled||uncertain} className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground disabled:opacity-60"/>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} disabled={disabled||uncertain||!dirty||!password}>Save phone number</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>void reload()}>Reload details</Button>
      </div>
    </form>
  </Card>;
}
