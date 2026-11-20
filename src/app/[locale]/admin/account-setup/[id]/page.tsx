'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { api } from '@/lib/api/api';

type State = { invitation: { user_id: string; status: string; generation: number; account_deleted: number; is_active: number }; latest_link: { expires_at: number; expired: boolean; consumed_at: number | null; revoked_at: number | null } | null };
type Issued = { setup_url: string; expires_at: number; email_sent: false };
const button = 'min-h-11 rounded-lg border border-border px-4 py-2 disabled:opacity-50';
export default function AccountSetupAdminPage() {
  const { user, isLoading } = useAuth();
  const { id, locale } = useParams<{ id: string; locale: string }>();
  if (isLoading) return <p role="status">Loading...</p>;
  if (user?.role !== 'admin') return <p role="alert">Administrator access required.</p>;
  return <Invitation key={`${user.id}:${id}`} id={id} locale={locale} />;
}
function Invitation({ id, locale }: { id: string; locale: string }) {
  const [state, setState] = useState<State | null>(null), [issued, setIssued] = useState<Issued | null>(null);
  const [reason, setReason] = useState(''), [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const alive = useRef(true), locked = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
  async function read() {
    if (locked.current || !validId) return;
    locked.current = true; setBusy(true); setIssued(null); setState(null); setMessage('');
    try { const result = await api.get<State>(`/account-setup/invitations/${id}`); if (alive.current) setState(result); }
    catch (error: any) { if (alive.current) setMessage(error?.message || 'Status is unavailable.'); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  // Status is fetched explicitly; loading this screen never issues a link.
  async function issue(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current || !confirmed || reason.trim().length < 10 || reason.includes('setup_v1_')) return;
    locked.current = true; setBusy(true); setIssued(null); setMessage('');
    try {
      const result = await api.post<Issued>(`/account-setup/invitations/${id}/issue`, { reason, locale, confirm_manual_handover: true });
      if (alive.current) { setIssued(result); setState(null); setReason(''); setConfirmed(false); }
    } catch (error: any) {
      if (alive.current) { setState(null); setMessage(`${error?.message || 'Issuance could not be confirmed.'} Check status before trying again. A replacement invalidates the earlier link.`); }
    } finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  const eligible = state?.invitation.status === 'pending' && !state.invitation.is_active && !state.invitation.account_deleted;
  return <section className="mx-auto w-full max-w-2xl space-y-5 text-foreground">
    <h1 className="text-2xl font-bold">Account setup handover</h1>
    <p className="text-sm text-muted-foreground">For pending imported accounts only. Email delivery is not configured. Share a link privately with the intended person after verifying their identity.</p>
    {!validId && <p role="alert">Invalid invitation reference.</p>}
    <button type="button" className={button} disabled={busy || !validId} onClick={read}>Check status</button>
    {message && <p role="alert" className="rounded-lg border border-border p-3">{message}</p>}
    {state && <div className="rounded-xl border border-border bg-card p-4 text-card-foreground">
      <p>Status: {state.invitation.status}</p><p>Generation: {state.invitation.generation}</p>
      <p className="break-all text-sm">Account reference: {state.invitation.user_id}</p>
      {state.latest_link && <p>Latest link: {state.latest_link.consumed_at ? 'used' : state.latest_link.revoked_at ? 'replaced' : state.latest_link.expired ? 'expired' : 'issued'} | expires {new Date(state.latest_link.expires_at).toLocaleString()}</p>}
      <p className="mt-2 text-sm">Usable links cannot be recovered from status.</p>
    </div>}
    {eligible && <form onSubmit={issue} className="space-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <label className="block space-y-2"><span>Reason for issuing or replacing the link</span><textarea className="min-h-24 w-full rounded-lg border border-input bg-background p-3 text-base" required minLength={10} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} disabled={busy} /></label>
      <label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy} /><span>I will share this privately. Issuing replaces any earlier link; no email will be sent.</span></label>
      <button className={`${button} bg-green-700 hover:bg-green-800 text-white`} disabled={busy || !confirmed || reason.trim().length < 10 || reason.includes('setup_v1_')}>{busy ? 'Issuing...' : 'Issue private setup link'}</button>
    </form>}
    {issued && <div className="space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <h2 className="text-lg font-semibold">Private link - shown once</h2>
      <p>No email was sent. Expires {new Date(issued.expires_at).toLocaleString()}. Leaving or checking status clears this copy.</p>
      <div className="space-y-2"><label htmlFor="private-setup-link" className="block">Private setup link</label><textarea id="private-setup-link" readOnly className="min-h-32 w-full break-all rounded-lg border border-input bg-background p-3 text-base" value={issued.setup_url} onFocus={e => e.target.select()} /></div>
      <button className={button} onClick={() => setIssued(null)}>Hide private link</button>
    </div>}
  </section>;
}
