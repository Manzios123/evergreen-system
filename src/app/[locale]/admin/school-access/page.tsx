'use client';

import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useApiQuery } from '@/lib/hooks/use-api';
import { schoolAccessApi, SchoolSetup, SchoolSetupPreview } from '@/lib/api/school-access';
import { Card } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import { createSchoolSetupSave, EMPTY_SCHOOL_SAVE } from '@/lib/schools/school-setup-save';
import { SchoolTeamSaveStatus } from '@/components/schools/school-team-save-status';
import { SchoolNoticeDeliveryPanel } from '@/components/schools/school-notice-delivery-panel';

const control = 'min-h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-base text-card-foreground';
export default function SchoolAccessPage() {
  const { user, isLoading } = useAuth();
  const admin = user?.role === 'admin';
  const setup = useApiQuery<SchoolSetup>(['school-access-setup', user?.id], schoolAccessApi.setup,
    { enabled: !!user && admin, retry: false, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true });
  if (isLoading || (admin && setup.isLoading)) return <p role="status">Loading school team setup…</p>;
  if (!user || !admin) return <Alert type="warning" title="Administrator access required">Only administrators can review school team setup.</Alert>;
  if (setup.error || !setup.data) return <Alert type="error" title="School setup unavailable"><p>{setup.error?.message || 'Unable to load school setup.'}</p><Button className="mt-3" variant="outline" onClick={() => void setup.refetch()}>Reload setup</Button></Alert>;
  return <SchoolWorkspace key={`${user.id}:${setup.data.pilot?.id || 'none'}`} actor={user.id} setup={setup.data} refreshing={setup.isFetching} reload={() => void setup.refetch()} />;
}

function SchoolWorkspace({ actor, setup, refreshing, reload }: { actor: string; setup: SchoolSetup; refreshing: boolean; reload: () => void }) {
  const { locale } = useParams<{ locale: string }>();
  const [schoolId, setSchoolId] = useState('');
  const [reviewVersion, setReviewVersion] = useState(0);
  const save = useMemo(() => createSchoolSetupSave(actor, { apply: schoolAccessApi.apply, operation: schoolAccessApi.operation,
    storage: () => window.sessionStorage, uuid: () => crypto.randomUUID() }), [actor]);
  const saveState = useSyncExternalStore(save.subscribe, save.getSnapshot, () => EMPTY_SCHOOL_SAVE);
  useEffect(() => { save.restore(); }, [save]);
  useEffect(() => {
    if (!saveState.reference || saveState.phase === 'saved') return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState.phase, saveState.reference]);
  const savingLocked = !!saveState.reference || saveState.phase === 'saving' || saveState.phase === 'checking';
  const samePilot = saveState.reference?.pilot_id === setup.pilot?.id;
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div><Link className="text-sm text-muted-foreground underline" href={`/${locale}/admin/schools`}>Back to schools</Link><h1 className="mt-2 text-2xl font-semibold">School team setup</h1><p className="mt-1 text-sm text-muted-foreground">Review school coordinators and staff for {setup.pilot?.name || 'the active pilot'}.</p></div>
      <div className="flex flex-wrap items-center gap-3"><Link className="inline-flex min-h-11 items-center text-sm underline" href={`/${locale}/admin/school-help`}>Temporary school help</Link><Button variant="outline" onClick={reload} disabled={refreshing || savingLocked}>Reload setup</Button></div>
    </div>
    <Alert type="info" title={setup.can_save ? 'Review before saving' : 'Review only'}>{setup.can_save ? 'Select the school team, review the changes and confirm before saving.' : 'You can prepare and check selections here. Saving is currently unavailable.'} School duties do not change global account roles. Temporary help is handled separately.</Alert>
    {setup.integration&&<Card className="min-w-0 space-y-3 p-4 sm:p-5"><h2 className="font-semibold">Integration readiness</h2><p className="text-sm text-muted-foreground">{setup.integration.policyConfigurationReady?'School-scoped assignment and report rules are configured.':'Restricted school rules are not fully configured.'} Saving a team does not activate those rules or approve deployment.</p><ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">{setup.integration.blockers.map(item=><li key={item}>{item}</li>)}</ul></Card>}
    <SchoolTeamSaveStatus state={saveState} retryAllowed={!!setup.can_save && samePilot && !refreshing}
      check={() => { void save.check(); }} retry={() => { if (setup.can_save && samePilot && !refreshing) void save.retry(); }}
      acknowledge={() => { if (samePilot && saveState.reference) setSchoolId(saveState.reference.school_id); setReviewVersion(old => old + 1); save.acknowledge(); reload(); }} />
    {savingLocked && saveState.reference && !samePilot && <Alert type="warning" title="The active pilot changed">This save belongs to a different pilot. Ask an administrator to resolve that pilot's operation; this page will not start a replacement save.</Alert>}
    {setup.schema_ready && setup.pilot && <SchoolNoticeDeliveryPanel key={`${actor}:${setup.pilot.id}:${saveState.phase==='saved'?'saved':'working'}`} actor={actor} pilotId={setup.pilot.id} />}
    {!setup.schema_known ? <Alert type="warning" title="Technical setup review required">The current setup needs technical review before selections can be checked.</Alert> : !setup.schema_ready && <Alert type="warning" title="School responsibility setup pending">The school responsibility upgrade has not been enabled. Existing links are suggestions for review, not new access permissions.</Alert>}
    {!setup.pilot ? <Card className="p-5"><h2 className="font-semibold">No active pilot</h2><p className="mt-2 text-sm text-muted-foreground">Activate the intended pilot through pilot management before reviewing its school teams.</p></Card>
      : setup.schools.length === 0 ? <Card className="p-5"><h2 className="font-semibold">No schools in {setup.pilot.name}</h2><p className="mt-2 text-sm text-muted-foreground">This pilot has no available school memberships. Other pilots' schools and staff stay in their original pilot. Pilot setup must explicitly select what to reuse.</p></Card>
      : <><Card className="p-4 sm:p-5"><label htmlFor="setup-school" className="mb-2 block font-medium">School</label><select id="setup-school" className={control} value={schoolId} onChange={e => setSchoolId(e.target.value)} disabled={refreshing || savingLocked}><option value="">Choose a school…</option>{setup.schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}</select></Card>
        {schoolId && <SchoolTeamReview key={`${actor}:${setup.pilot.id}:${schoolId}:${reviewVersion}`} actor={actor} pilotId={setup.pilot.id} schoolId={schoolId} refreshing={refreshing} savingLocked={savingLocked} canSave={setup.can_save && saveState.phase === 'idle'} saveMessage={saveState.message} savePreview={preview => { void save.start(preview); }} />}</>}
  </div>;
}

function SchoolTeamReview({ actor, pilotId, schoolId, refreshing, savingLocked, canSave, saveMessage, savePreview }: { actor: string; pilotId: string; schoolId: string; refreshing: boolean; savingLocked: boolean; canSave: boolean; saveMessage: string; savePreview: (preview: SchoolSetupPreview) => void }) {
  const detail = useApiQuery(['school-access-school', actor, pilotId, schoolId], () => schoolAccessApi.school(pilotId, schoolId),
    { enabled: !refreshing && !savingLocked, retry: false, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true });
  const [coordinatorId, setCoordinatorId] = useState(''), [selected, setSelected] = useState<Record<string,string>>({});
  const [reason, setReason] = useState(''), [search, setSearch] = useState(''), [showOtherStaff, setShowOtherStaff] = useState(false);
  const [preview, setPreview] = useState<SchoolSetupPreview | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const generation = useRef(0), mounted = useRef(true), locked = useRef(false);
  const invalidate = () => { generation.current++; setPreview(null); setError(''); setConfirmed(false); };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; }; }, []);
  useEffect(() => { if (detail.isFetching || refreshing || savingLocked || saveMessage) { generation.current++; setPreview(null); setConfirmed(false); } }, [detail.isFetching, refreshing, savingLocked, saveMessage]);
  async function review(event: FormEvent) {
    event.preventDefault(); if (locked.current || refreshing || savingLocked || detail.isFetching || detail.error || !detail.data) return;
    locked.current = true; setBusy(true); setError(''); setPreview(null); setConfirmed(false); const version = ++generation.current;
    try {
      const result = await schoolAccessApi.preview({ pilot_id: pilotId, school_id: schoolId, coordinator_id: coordinatorId,
        staff: Object.entries(selected).map(([user_id,duty_role]) => ({ user_id,duty_role })), reason: reason.trim() });
      if (mounted.current && generation.current === version) setPreview(result);
    } catch (error) { if (mounted.current && generation.current === version) setError((error as { message?: string }).message || 'Unable to review this selection.'); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  }
  if (detail.isLoading) return <p role="status">Loading eligible staff…</p>;
  if (detail.error || !detail.data) return <Alert type="error" title="School team unavailable"><p>{detail.error?.message || 'Unable to load this school.'}</p><Button className="mt-3" variant="outline" onClick={() => void detail.refetch()}>Reload school</Button></Alert>;
  const data = detail.data, blocked = busy || refreshing || detail.isFetching || savingLocked;
  const visible = data.staff.filter(person => (showOtherStaff || person.previously_linked || selected[person.id]) && person.full_name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return <form onSubmit={review} className="min-w-0 space-y-5">
    {detail.isFetching && <p role="status">Checking current eligibility…</p>}
    <Card className="space-y-4 p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{data.school.name}</h2>
      <p className="text-sm text-muted-foreground">Current primary coordinator: {data.existing_coordinator?.full_name || (data.schema_ready ? 'Not assigned' : 'Not configured yet')}.</p>
      <div><label htmlFor="setup-coordinator" className="mb-2 block font-medium">Proposed primary coordinator</label><select id="setup-coordinator" className={control} required value={coordinatorId} disabled={blocked} onChange={e => { invalidate(); setCoordinatorId(e.target.value); }}><option value="">Choose an eligible coordinator…</option>{data.coordinators.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}</select>{data.coordinators.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No active coordinator belongs to this pilot.</p>}</div>
      {data.existing_staff.length > 0 && <details><summary className="cursor-pointer py-2 font-medium">Saved school duties ({data.existing_staff.length})</summary><ul className="space-y-2 text-sm">{data.existing_staff.map(person => <li key={person.user_id} className="break-words">{person.full_name} — {person.duty_role}</li>)}</ul></details>}
    </Card>
    <Card className="space-y-4 p-4 sm:p-5">
      <div><h2 className="text-lg font-semibold">Staff to add or keep</h2><p className="mt-1 text-sm text-muted-foreground">Existing school links are shown first. Selecting another eligible pilot member proposes an additional school duty; it does not move their reports or remove another school's duties.</p></div>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={showOtherStaff} onChange={e => setShowOtherStaff(e.target.checked)} className="h-5 w-5" /><span>Show other eligible staff in this pilot</span></label>
      <div><label htmlFor="staff-search" className="mb-2 block text-sm font-medium">Find staff by name</label><input id="staff-search" className={control} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Type a full or partial name" /></div>
      <p className="text-sm text-muted-foreground">{Object.keys(selected).length} selected · up to 50 per review</p>
      {visible.length === 0 ? <p className="text-sm text-muted-foreground">No matching staff shown. Try another name or include other eligible pilot staff.</p> : <ul className="divide-y divide-border">{visible.map(person => <li key={person.id} className="flex min-w-0 flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
        <label htmlFor={`staff-${person.id}`} className="flex min-h-11 min-w-0 items-center gap-3"><input id={`staff-${person.id}`} type="checkbox" className="h-5 w-5 shrink-0" checked={!!selected[person.id]} disabled={blocked || (!selected[person.id] && Object.keys(selected).length >= 50)} onChange={e => { invalidate(); const checked = e.target.checked; setSelected(old => { const next = { ...old }; if (checked) next[person.id] = person.roles.includes('facilitator') ? 'facilitator' : 'volunteer'; else delete next[person.id]; return next; }); }} /><span className="min-w-0 break-words">{person.full_name}<span className="block text-xs text-muted-foreground">{person.previously_linked ? 'Existing school link' : 'Additional school duty proposed'}</span></span></label>
        {selected[person.id] && <div className="sm:w-44"><label className="sr-only" htmlFor={`duty-${person.id}`}>School duty for {person.full_name}</label><select id={`duty-${person.id}`} className={control} value={selected[person.id]} disabled={blocked} onChange={e => { invalidate(); const role = e.target.value; setSelected(old => ({ ...old, [person.id]: role })); }}>{person.roles.map(role => <option key={role} value={role}>{role === 'facilitator' ? 'Facilitator' : 'Volunteer'}</option>)}</select></div>}
      </li>)}</ul>}
    </Card>
    <Card className="space-y-3 p-4 sm:p-5"><label htmlFor="setup-reason" className="block font-medium">Reason for this setup</label><textarea id="setup-reason" className={`${control} min-h-28`} required minLength={10} maxLength={1000} disabled={blocked} value={reason} onChange={e => { invalidate(); setReason(e.target.value); }} /><p className="text-sm text-muted-foreground">Describe why this coordinator and these school duties are appropriate. Existing duties not selected here are retained.</p>{error && <Alert type="error" title="Review unavailable">{error}</Alert>}<Button type="submit" disabled={blocked || !coordinatorId || reason.trim().length < 10}>Review selection</Button></Card>
    {preview && !blocked && <Card className="space-y-3 p-4 sm:p-5">
      <p role="status" className="sr-only">Selection reviewed. No changes saved.</p><h2 className="text-lg font-semibold">Proposed changes for {preview.school.name}</h2>
      <p>{preview.coordinator.action === 'replace' ? 'Replace primary coordinator with' : preview.coordinator.action === 'keep' ? 'Keep primary coordinator' : 'Add primary coordinator'}: <strong>{preview.coordinator.full_name}</strong></p>
      <ul className="space-y-2 text-sm">{preview.staff.map(person => <li key={person.user_id} className="break-words">{person.action === 'already_present' ? 'Already configured' : 'Add school duty'}: {person.full_name} ({person.duty_role})</li>)}</ul>
      <p className="whitespace-pre-wrap break-words text-sm">Reason: {preview.reason}</p>
      <p className="text-sm text-muted-foreground">Review complete. Nothing has been saved and no notifications were sent.</p>
      {preview.can_save && canSave && data.can_save ? <>
        {preview.coordinator.action === 'replace' && <Alert type="warning" title="Primary coordinator change">Saving ends the current primary responsibility. Pending or accepted help must be resolved before this replacement can be saved.</Alert>}
        <label className="flex min-h-11 items-start gap-3 py-2"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /><span>I have reviewed the school, coordinator, staff duties and reason, and confirm these changes.</span></label>
        <Button type="button" className="w-full sm:w-auto" disabled={!confirmed || blocked} onClick={() => { if (confirmed && !blocked && preview.pilot.id === pilotId && preview.school.id === schoolId) savePreview(preview); }}>Save school team</Button>
      </> : <p className="text-sm text-muted-foreground">Saving is currently unavailable. You can continue reviewing selections.</p>}
    </Card>}
  </form>;
}
