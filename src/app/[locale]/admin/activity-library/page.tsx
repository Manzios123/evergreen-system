'use client';
import {ActivityLearningImages} from '@/components/activities/activity-learning-images';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/providers/AuthProvider';
import { useApiQuery } from '@/lib/hooks/use-api';
import { api } from '@/lib/api/api';
import { ActivityTemplate, ActivityTemplateComponent } from '@/lib/api/activity-templates';
import { Card } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Alert from '@/components/ui/alert';
import Input from '@/components/ui/form/input';
import Textarea from '@/components/ui/form/textarea';

interface Setup { pilot: { id: string; name: string }; components: ActivityTemplateComponent[] }

export default function ActivityLibraryPage() {
  const { user, isLoading } = useAuth();
  const admin = user?.role === 'admin';
  const setup = useApiQuery<Setup>(['activity-library-setup', user?.id], () => api.get('/activity-templates/setup-options'), { enabled: !!user && !!admin, retry: false });
  if (isLoading || (admin && setup.isLoading)) return <p role="status">Loading activity library…</p>;
  if (!user || !admin) return <Alert type="warning" title="Administrator access required">Only administrators can add reusable activities.</Alert>;
  if (setup.error || !setup.data) return <Alert type="warning" title="Activity setup unavailable"><p>{setup.error?.message || 'No active pilot is available.'}</p><Button variant="outline" className="mt-3" onClick={() => void setup.refetch()}>Reload setup</Button></Alert>;
  return <ActivityLibrary key={`${user.id}:${setup.data.pilot.id}`} actor={user.id} setup={setup.data} reloadSetup={() => void setup.refetch()} />;
}

function ActivityLibrary({ actor, setup, reloadSetup }: { actor: string; setup: Setup; reloadSetup: () => void }) {
  const {locale} = useParams<{locale:string}>();
  const client = useQueryClient();
  const library = useApiQuery<ActivityTemplate[]>(['activity-library', actor, setup.pilot.id], () => api.get('/activity-templates'));
  const [adding, setAdding] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [name, setName] = useState(''), [purpose, setPurpose] = useState(''), [duration, setDuration] = useState('');
  const [materials, setMaterials] = useState(''), [instructions, setInstructions] = useState('');
  const [components, setComponents] = useState<string[]>([]);
  const busyRef = useRef(false), mounted = useRef(true);
  const request = useRef<{ payload: string; id: string } | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
    const payload = { pilot_id: setup.pilot.id, name: name.trim(), purpose: purpose.trim(), duration_minutes: duration === '' ? null : Number(duration), materials_needed: materials.trim(), facilitator_notes: instructions.trim(), component_ids: [...components].sort() };
    const fingerprint = JSON.stringify(payload);
    if (request.current?.payload !== fingerprint) request.current = { payload: fingerprint, id: crypto.randomUUID() };
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.post<{ id: string; message: string }>('/activity-templates', { ...payload, request_id: request.current.id });
      if (!mounted.current) return;
      setNotice(result.message); setAdding(false); setName(''); setPurpose(''); setDuration(''); setMaterials(''); setInstructions(''); setComponents([]); request.current = null;
      await Promise.all([client.invalidateQueries({ queryKey: ['activity-library', actor] }), client.invalidateQueries({ queryKey: ['assignment-options'] }), client.invalidateQueries({ queryKey: ['activity-templates'] })]);
    } catch (failure) {
      if (mounted.current) setError((failure as { message?: string }).message || 'Save could not be confirmed. Check the library before retrying.');
    } finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }
  const templates = (library.data || []).filter(item => item.pilot_id === setup.pilot.id || item.pilot_id === null);
  return <div className="space-y-5 min-w-0">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div><h1 className="text-2xl font-semibold">Activity library</h1><p className="mt-1 text-sm text-muted-foreground break-words">Reusable activities for {setup.pilot.name}. Creating an activity makes it available for assignment.</p></div>
      {!adding && <Button onClick={() => { setAdding(true); setError(''); setNotice(''); }}>Add activity</Button>}
    </div>
    <div className="flex flex-wrap gap-4"><Link href={`/${locale}/admin/imports`} className="inline-block rounded-md py-2 text-sm font-medium text-green-800 underline dark:text-green-300">Preview a spreadsheet import</Link><Link href={`/${locale}/admin/template-library`} className="inline-block rounded-md py-2 text-sm font-medium text-green-800 underline dark:text-green-300">Independent templates and published versions</Link></div>
    {notice && <Alert type="success" title="Activity saved">{notice}</Alert>}
    {adding && <Card className="p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Add activity</h2>
      <p className="mt-1 text-sm text-muted-foreground">For changed instructions, use a distinct name for a revised copy. Existing activities and reports stay as they are.</p>
      <form onSubmit={save} className="mt-5 space-y-4">
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          <div><label htmlFor="activity-name" className="block mb-1 text-sm font-medium">Activity name *</label><Input id="activity-name" required maxLength={160} value={name} onChange={e => setName(e.target.value)} /></div>
          <div><label htmlFor="activity-purpose" className="block mb-1 text-sm font-medium">Purpose / objective *</label><Textarea id="activity-purpose" required maxLength={8000} value={purpose} onChange={e => setPurpose(e.target.value)} /></div>
          <div><label htmlFor="activity-duration" className="block mb-1 text-sm font-medium">Duration in minutes</label><Input id="activity-duration" type="number" min={1} max={1440} step={1} value={duration} onChange={e => setDuration(e.target.value)} /></div>
          <div><label htmlFor="activity-materials" className="block mb-1 text-sm font-medium">Materials needed</label><Textarea id="activity-materials" maxLength={4000} value={materials} onChange={e => setMaterials(e.target.value)} /></div>
          <div><label htmlFor="activity-instructions" className="block mb-1 text-sm font-medium">Facilitator instructions</label><Textarea id="activity-instructions" maxLength={12000} value={instructions} onChange={e => setInstructions(e.target.value)} helpText="Use separate lines for step-by-step instructions." /></div>
          {!!setup.components.length && <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Evergreen components (up to 10)</legend>{setup.components.map(component => <label key={component.id} className="flex min-h-11 items-start gap-3 rounded-md border border-border p-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={components.includes(component.id)} disabled={!components.includes(component.id) && components.length >= 10} onChange={e => setComponents(ids => e.target.checked ? [...ids, component.id] : ids.filter(id => id !== component.id))} /><span className="min-w-0 break-words">{component.name}{component.description && <span className="block text-muted-foreground">{component.description}</span>}</span></label>)}</fieldset>}
        </fieldset>
        {error && <Alert type="error" title="Activity not confirmed">{error}</Alert>}
        <div className="flex flex-col gap-2 sm:flex-row"><Button type="submit" loading={busy} disabled={busy || !name.trim() || !purpose.trim()}>Save activity</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { setAdding(false); setError(''); }}>Cancel</Button></div>
      </form>
    </Card>}
    <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Available activities</h2><Button variant="outline" disabled={busy || library.isFetching} onClick={() => { reloadSetup(); void library.refetch(); }}>Refresh</Button></div>
    {library.isLoading ? <p role="status">Loading activities…</p> : library.error ? <Alert type="error" title="Library unavailable">{library.error.message}</Alert> : !templates.length ? <Card className="p-5"><p>No reusable activities are available for this pilot yet. Add the first activity above.</p></Card> : <div className="grid min-w-0 gap-4 md:grid-cols-2">{templates.map(item => <Card key={item.id} className="min-w-0 p-4 sm:p-5 break-words [overflow-wrap:anywhere]">
      <h3 className="font-semibold">{item.name}</h3><p className="mt-1 text-xs text-muted-foreground">{item.pilot_id ? setup.pilot.name : 'Shared activity'}</p><p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{item.purpose}</p>
      {item.duration_minutes != null && <p className="mt-3 text-sm">{item.duration_minutes} minutes</p>}
      {process.env.NEXT_PUBLIC_ACTIVITY_IMAGES_UI_ENABLED==='true'&&<Link href={`/${locale}/admin/template-library?source=${encodeURIComponent(item.id)}`} className="inline-flex min-h-11 items-center text-sm underline">Publish an illustrated version</Link>}<details className="mt-3 text-sm"><summary className="cursor-pointer py-2 font-medium">View activity guidance</summary><ActivityLearningImages templateId={item.id}/><dl className="mt-2 space-y-3">{item.materials_needed && <div><dt className="font-medium">Materials</dt><dd className="whitespace-pre-wrap text-muted-foreground">{item.materials_needed}</dd></div>}{item.facilitator_notes && <div><dt className="font-medium">Instructions</dt><dd className="whitespace-pre-wrap text-muted-foreground">{item.facilitator_notes}</dd></div>}{!!item.components?.length && <div><dt className="font-medium">Components</dt><dd className="text-muted-foreground">{item.components.map(c => c.name).join(', ')}</dd></div>}{!item.materials_needed && !item.facilitator_notes && !item.components?.length && <div className="text-muted-foreground">No additional guidance provided.</div>}</dl></details>
    </Card>)}</div>}
  </div>;
}
