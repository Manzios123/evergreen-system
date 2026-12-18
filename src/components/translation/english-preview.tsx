'use client';

import { useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/button';
import { api } from '@/lib/api/api';
import { useAuth } from '@/components/providers/AuthProvider';

export interface TranslationField { id: string; label: string; text: string }
interface PreviewResult { id: string; text: string; detected_language?: string }

export default function EnglishPreview({ fields }: { fields: TranslationField[] }) {
  const { user } = useAuth();
  const [available, setAvailable] = useState(false);
  const [source, setSource] = useState('rw');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ key: string; data: PreviewResult[]; token: string | null } | null>(null);
  const active = useRef(false);
  const mounted = useRef(true);
  const textFields = fields.filter(field => typeof field.text === 'string' && field.text.trim());
  const chosen = textFields.filter(field => selected.includes(field.id));
  const characters = chosen.reduce((total, field) => total + field.text.length, 0);
  const requestKey = JSON.stringify([user?.id, source, chosen.map(({ id, text }) => ({ id, text }))]);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    if (user?.role !== 'admin') return () => { mounted.current = false; };
    api.get<{ available: boolean }>('/admin/translations/status')
      .then(status => { if (!cancelled) setAvailable(status.available); })
      .catch(() => { if (!cancelled) setAvailable(false); });
    return () => { cancelled = true; mounted.current = false; };
  }, [user?.id, user?.role]);

  async function translate() {
    if (active.current || !chosen.length || chosen.length > 20 || characters > 5000) return;
    active.current = true; setBusy(true); setError(''); setResult(null);
    const token = window.localStorage.getItem('token');
    try {
      const response = await api.post<{ success: boolean; data: PreviewResult[] }>('/admin/translations/preview', {
        source_language: source, items: chosen.map(({ id, text }) => ({ id, text })),
      });
      if (mounted.current && token === window.localStorage.getItem('token')) {
        setResult({ key: requestKey, data: response.data, token });
      }
    } catch (cause: unknown) {
      if (mounted.current) setError((cause as { message?: string })?.message || 'Translation could not be completed.');
    } finally { active.current = false; if (mounted.current) setBusy(false); }
  }

  if (user?.role !== 'admin' || !available || !textFields.length) return null;
  const visible = result?.key === requestKey && result.token === window.localStorage.getItem('token') ? result.data : [];
  return (
    <section className="rounded-lg border border-border bg-card p-4 space-y-4" aria-label="English translation preview">
      <div>
        <h2 className="text-lg font-semibold text-foreground">English translation preview</h2>
        <p className="text-sm text-muted-foreground">Select text to send to Microsoft Translator. The original answers will stay unchanged.</p>
      </div>
      <label className="block text-sm text-foreground">
        Written language
        <select className="mt-1 block rounded-md border border-border bg-background p-2" value={source}
          disabled={busy} onChange={event => { setSource(event.target.value); setError(''); }}>
          <option value="rw">Kinyarwanda</option><option value="fr">French</option>
          <option value="en">English</option><option value="auto">Detect language</option>
        </select>
      </label>
      <fieldset disabled={busy} className="space-y-2">
        <legend className="text-sm font-medium mb-2">Answers to translate</legend>
        {textFields.map(field => (
          <label key={field.id} className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={selected.includes(field.id)} onChange={event => {
              setSelected(previous => event.target.checked ? [...previous, field.id] : previous.filter(id => id !== field.id)); setError('');
            }} />
            <span>{field.label} <span className="text-muted-foreground">({field.text.length.toLocaleString()} characters)</span></span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-muted-foreground">{characters.toLocaleString()} of 5,000 characters selected. Maximum 20 answers per request.</p>
      <Button loading={busy} disabled={!chosen.length || chosen.length > 20 || characters > 5000} onClick={translate}>Translate selected text</Button>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <div aria-live="polite" className="space-y-4">
        {visible.length > 0 && <p className="text-sm text-amber-800 dark:text-amber-200">Machine translation for review. It is not saved or approved for sponsors.</p>}
        {visible.map(item => {
          const original = chosen.find(field => field.id === item.id);
          return <div key={item.id} className="border-t border-border pt-3 space-y-2">
            <h3 className="font-medium">{original?.label}</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <div><p className="text-sm font-medium">Original</p><p className="whitespace-pre-wrap text-sm">{original?.text}</p></div>
              <div><p className="text-sm font-medium">English draft</p><p className="whitespace-pre-wrap text-sm" lang="en">{item.text}</p></div>
            </div>
            {item.detected_language && <p className="text-xs text-muted-foreground">Detected language: {item.detected_language}. Check the meaning before use.</p>}
          </div>;
        })}
      </div>
    </section>
  );
}
