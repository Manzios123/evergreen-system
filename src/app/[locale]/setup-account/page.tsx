'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

const input = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base';
const button = 'min-h-11 rounded-lg bg-green-700 hover:bg-green-800 px-4 py-2 font-medium text-white disabled:opacity-50';

export default function SetupAccountPage() {
  const { locale } = useParams<{ locale: string }>();
  const credential = useRef<{ token_id: string; secret: string } | null>(null);
  const initialized = useRef(false), submitting = useRef(false);
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false);
  const [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState(''), [complete, setComplete] = useState(false);
  useEffect(() => {
    const readLink = () => {
    if (submitting.current) { window.history.replaceState(window.history.state, '', window.location.pathname); return; }
    credential.current = null; setReady(false); setComplete(false); setMessage(''); setPassword(''); setConfirmation('');
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const token_id = fragment.get('token_id') || '', secret = fragment.get('secret') || '';
    const valid = !window.location.search && fragment.size === 2 && fragment.getAll('token_id').length === 1 && fragment.getAll('secret').length === 1 && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token_id) && /^setup_v1_[A-Za-z0-9_-]{43}$/.test(secret);
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (valid) { credential.current = { token_id, secret }; setReady(true); }
    else setMessage('Open the complete private setup link supplied by your administrator. Refreshing this page removes the link; open the original link again.');
    };
    if (!initialized.current) { initialized.current = true; readLink(); }
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current || !credential.current || complete) return;
    if (password.length < 12 || new TextEncoder().encode(password).length > 1024) { setMessage('Use at least 12 characters and at most 1024 bytes.'); return; }
    if (password !== confirmation) { setMessage('The passwords do not match.'); return; }
    submitting.current = true; setBusy(true); setMessage('');
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL || ''}/account-setup/redeem`, {
        method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...credential.current, password }),
      });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || 'Setup could not be confirmed. If you already set a password, try signing in.'); return; }
      if (result.setup_completed !== true) throw new Error('Unconfirmed setup');
      credential.current = null; setReady(false); setComplete(true);
      setMessage('Your password is set. You can now sign in.');
    } catch { setMessage('Setup could not be confirmed. If you already set a password, try signing in before submitting again.'); }
    finally { setPassword(''); setConfirmation(''); submitting.current = false; setBusy(false); }
  }
  return <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground">
    <section className="w-full max-w-md rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-8" aria-labelledby="setup-title">
      <h1 id="setup-title" className="text-2xl font-bold">Set up your account</h1>
      <p className="mt-3 text-sm text-muted-foreground">Choose a password for your Evergreen account. Your private link lasts 24 hours and can be used once. Opening it does not activate your account.</p>
      {message && <p role={complete ? 'status' : 'alert'} className="mt-4 rounded-lg border border-border p-3 text-sm">{message}</p>}
      {ready && !complete && <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block space-y-2"><span>New password</span><input className={input} type="password" autoComplete="new-password" required minLength={12} value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></label>
        <p className="text-sm text-muted-foreground">Use at least 12 characters. A long, unique passphrase is a good choice.</p>
        <label className="block space-y-2"><span>Confirm password</span><input className={input} type="password" autoComplete="new-password" required minLength={12} value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} /></label>
        <button className={`${button} w-full`} disabled={busy} type="submit">{busy ? 'Setting password...' : 'Set password'}</button>
      </form>}
      <Link className="mt-5 inline-flex min-h-11 items-center underline" href={`/${['en','fr','rw'].includes(locale) ? locale : 'en'}/login`}>Go to sign in</Link>
    </section>
  </main>;
}
