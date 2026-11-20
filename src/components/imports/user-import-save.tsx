'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/providers/AuthProvider';
import { api } from '@/lib/api/api';
import Button from '@/components/ui/button';
import type { Cell } from '@/lib/imports/workbook';

type Row = { row_number: number; status: string; values: Record<string, Cell> };
type Receipt = { operation_id: string; pilot_id: string; status: 'completed'; created: number; message: string; rows: { row_number: number; user_id: string; invitation_id: string | null; invitation_status: string | null }[] };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const storageKey = (actorId: string) => `evergreen-import-operation:${actorId}`;
function remember(actorId: string, id: string) {
  try { sessionStorage.setItem(storageKey(actorId), id); } catch { /* The visible reference still permits manual recovery. */ }
  window.dispatchEvent(new CustomEvent('evergreen-import-operation', { detail: { actorId, id } }));
}
function checked(result: Receipt, id: string): Receipt {
  if (result.operation_id !== id || result.status !== 'completed' || !Array.isArray(result.rows) || result.created !== result.rows.length) throw new Error('The import receipt could not be confirmed. Check the operation reference before retrying.');
  return result;
}
function ReceiptView({ receipt }: { receipt: Receipt }) {
  const params = useParams<{ locale: string }>();
  const locale = ['en','fr','rw'].includes(params?.locale) ? params.locale : 'en';
  return <section className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground" aria-label="Saved import receipt">
    <h3 className="text-lg font-semibold">Import saved: {receipt.created} accounts</h3>
    <p className="text-sm">{receipt.message}</p>
    <p className="text-sm">This records the original import outcome. Check each invitation for its current account setup status.</p>
    <p className="break-all text-sm">Pilot reference: {receipt.pilot_id}</p>
    <ul className="space-y-3">{receipt.rows.map(row => <li key={row.row_number} className="min-w-0 rounded-lg border border-border p-3">
      <p className="font-medium">Spreadsheet row {row.row_number}</p>
      <p className="break-all text-sm text-muted-foreground">Account reference: {row.user_id}</p>
      {row.invitation_id && uuid.test(row.invitation_id) ? <Link className="inline-flex min-h-11 items-center underline" href={`/${locale}/admin/account-setup/${row.invitation_id}`}>Manage account setup for row {row.row_number}</Link> : <p className="text-sm">Setup reference unavailable. Ask the technical administrator to review this receipt.</p>}
    </li>)}</ul>
  </section>;
}
export function ImportReceiptRecovery({ actorId }: { actorId: string }) {
  const [id, setId] = useState(''), [receipt, setReceipt] = useState<Receipt | null>(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const alive = useRef(true), locked = useRef(false);
  useEffect(() => {
    alive.current = true;
    try { setId(sessionStorage.getItem(storageKey(actorId)) || ''); } catch { /* Manual entry remains available. */ }
    const update = (event: Event) => { const value = (event as CustomEvent).detail; if (value.actorId === actorId && !locked.current) { setId(value.id); setReceipt(null); setMessage(''); } };
    window.addEventListener('evergreen-import-operation', update);
    return () => { alive.current = false; window.removeEventListener('evergreen-import-operation', update); };
  }, [actorId]);
  async function read(event: React.FormEvent) {
    event.preventDefault(); if (locked.current || !uuid.test(id.trim())) return;
    const reference = id.trim(); locked.current = true; setBusy(true); setReceipt(null); setMessage('');
    try { const result = checked(await api.get<Receipt>(`/imports/operations/${reference}`), reference); if (alive.current) { setReceipt(result); remember(actorId, reference); } }
    catch (error: any) { if (alive.current) setMessage(error.status === 404 ? 'No receipt was found for this administrator and reference. Do not assume an unconfirmed import succeeded.' : error.message || 'Receipt unavailable. Check again before starting another import.'); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  return <section className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground" aria-labelledby="recover-import-title">
    <h2 id="recover-import-title" className="text-lg font-semibold">Recover an import receipt</h2>
    <p className="text-sm text-muted-foreground">Use the operation reference if a save response was lost or to continue account setup. Only the administrator who saved the import can read its receipt. This check never saves or issues links.</p>
    <form onSubmit={read} className="space-y-3">
      <label className="block space-y-1"><span>Operation reference</span><input className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base" value={id} disabled={busy} onChange={e => { setId(e.target.value); setReceipt(null); setMessage(''); }} autoComplete="off" spellCheck={false} /></label>
      <Button type="submit" variant="outline" disabled={busy || !uuid.test(id.trim())} loading={busy}>Check import receipt</Button>
    </form>
    {message && <p role="alert" className="text-sm">{message}</p>}
    {receipt && <ReceiptView receipt={receipt} />}
  </section>;
}
export function UserImportSave({ pilotId, pilotName, fingerprint, rows }: { pilotId: string; pilotName: string; fingerprint: string; rows: Row[] }) {
  const { user } = useAuth();
  const [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [operationId, setOperationId] = useState(''), [receipt, setReceipt] = useState<Receipt | null>(null), [retryAllowed, setRetryAllowed] = useState(false);
  const alive = useRef(true), locked = useRef(false), operation = useRef('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const eligible = rows.length > 0 && rows.length <= 10 && rows.every(row => row.status === 'create') && /^[a-f0-9]{64}$/.test(fingerprint);
  async function save() {
    if (locked.current || !confirmed || !eligible || !user || user.role !== 'admin' || receipt || (operation.current && !retryAllowed)) return;
    locked.current = true; setBusy(true); setMessage(''); setRetryAllowed(false);
    try {
      if (!operation.current) operation.current = crypto.randomUUID();
      const id = operation.current; setOperationId(id); remember(user.id, id);
      const result = checked(await api.post<Receipt>('/imports/users/apply', { operation_id: id, pilot_id: pilotId, preview_fingerprint: fingerprint, rows: rows.map(row => ({ row_number: row.row_number, values: row.values })), confirm_pending_setup: true }), id);
      if (alive.current) setReceipt(result);
    } catch (error: any) { if (alive.current) setMessage(`${error.message || 'Save could not be confirmed.'} Check this operation receipt before retrying. Do not start a second import to resolve an uncertain response.`); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  async function check() {
    if (locked.current || !operation.current || receipt) return;
    locked.current = true; setBusy(true); setMessage(''); setRetryAllowed(false);
    try { const result = checked(await api.get<Receipt>(`/imports/operations/${operation.current}`), operation.current); if (alive.current) setReceipt(result); }
    catch (error: any) { if (alive.current) { setRetryAllowed(error.status === 404); setMessage(error.status === 404 ? 'No receipt was found. You may explicitly retry this exact batch with the same operation reference. The server checks for duplicates before saving.' : error.message || 'Receipt unavailable. Keep the operation reference and check again.'); } }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  if (!eligible) return <p className="text-sm text-muted-foreground">Saving requires a preview of 1-10 rows, all marked Would create. Correct the file or prepare a smaller batch and preview again. Existing users are never updated by this import.</p>;
  return <section className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground" aria-label="Save reviewed users">
    <h3 className="text-lg font-semibold">Save {rows.length} new users to {pilotName}</h3>
    <p className="text-sm">All rows in this preview will be saved, regardless of the display filter. Accounts stay inactive until password setup. This action sends no emails or setup links.</p>
    {!operationId && <label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy} /><span>I reviewed every row and the destination pilot. Create these accounts inactive, pending setup.</span></label>}
    {!receipt && (!operationId || retryAllowed) && <Button disabled={busy || !confirmed} loading={busy} onClick={()=>void save()}>{operationId ? 'Retry exact batch' : 'Save reviewed users'}</Button>}
    {operationId && <p className="break-all text-sm">Keep this operation reference: <code className="select-all">{operationId}</code>. It is also remembered in this browser tab when storage is available.</p>}
    {message && <p role="alert" className="text-sm">{message}</p>}
    {operationId && !receipt && <Button variant="outline" disabled={busy} onClick={()=>void check()}>Check this save result</Button>}
    {receipt && <ReceiptView receipt={receipt} />}
  </section>;
}
