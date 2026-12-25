'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Copy, Eraser, Loader2, Sparkles } from 'lucide-react';

type Feature = 'bug' | 'review' | 'hints' | 'task';

const features: Array<{ id: Feature; label: string }> = [
  { id: 'bug', label: 'Bug Explainer' },
  { id: 'review', label: 'Code Reviewer' },
  { id: 'hints', label: 'Hint Generator' },
  { id: 'task', label: 'Task Explainer' },
];

export default function AiPage() {
  const [feature, setFeature] = useState<Feature>('bug');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [language, setLanguage] = useState('JavaScript');
  const [taskId, setTaskId] = useState('');
  const [hintLevel, setHintLevel] = useState(1);
  const [includeExample, setIncludeExample] = useState(false);
  const [tickets, setTickets] = useState<any[]>([]);
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    apiFetch<{ items: any[] }>('/tickets?page_size=100')
      .then((data) => setTickets(data.items || []))
      .catch(() => setTickets([]));
  }, []);

  async function submit() {
    setLoading(true);
    setNotice('');
    setResponse('');
    try {
      const data = await apiFetch<{ response: string }>('/ai', {
        method: 'POST',
        body: JSON.stringify({
          feature,
          code,
          error,
          language,
          task_id: taskId || undefined,
          hint_level: hintLevel,
          include_code_example: includeExample,
        }),
      });
      setResponse(data.response);
    } catch (e: any) {
      setNotice(e.message || 'Unable to use FIX IT AI');
    } finally {
      setLoading(false);
    }
  }

  function clear() {
    setCode('');
    setError('');
    setResponse('');
    setNotice('');
  }

  async function copyResponse() {
    await navigator.clipboard.writeText(response);
  }

  const needsTask = feature === 'hints' || feature === 'task';

  return (
    <AppShell allowedRoles={['DEVELOPER']}>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center"><Sparkles className="h-4 w-4" /></div>
          <div><h1 className="text-2xl font-bold">FIX IT AI</h1><p className="text-sm text-muted-foreground">Developer learning and code assistance</p></div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {features.map((item) => (
            <Button key={item.id} variant={feature === item.id ? 'default' : 'outline'} size="sm" onClick={() => setFeature(item.id)}>{item.label}</Button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-xl border border-border bg-card p-4 space-y-4">
            {needsTask && (
              <div>
                <label className="text-xs font-medium">Assigned task</label>
                <select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                  <option value="">Select a task</option>
                  {tickets.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.ticket_key} - {ticket.title}</option>)}
                </select>
              </div>
            )}
            {feature === 'hints' && (
              <div>
                <label className="text-xs font-medium">Hint level</label>
                <select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={hintLevel} onChange={(e) => setHintLevel(Number(e.target.value))}>
                  <option value={1}>1 - Conceptual direction</option>
                  <option value={2}>2 - Suggested approach</option>
                  <option value={3}>3 - Detailed guidance</option>
                </select>
              </div>
            )}
            {feature !== 'task' && feature !== 'hints' && (
              <>
                <div>
                  <label className="text-xs font-medium">Language</label>
                  <select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
                    {['JavaScript','TypeScript','Python','Java','C#','Go','C++','Other'].map((item) => <option key={item}>{item}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Code</label>
                  <Textarea className="mt-1 min-h-64 font-mono text-xs" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste code here..." />
                </div>
              </>
            )}
            {feature === 'bug' && (
              <>
                <div><label className="text-xs font-medium">Error message</label><Textarea className="mt-1 min-h-28 font-mono text-xs" value={error} onChange={(e) => setError(e.target.value)} /></div>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={includeExample} onChange={(e) => setIncludeExample(e.target.checked)} /> Include corrected code example</label>
              </>
            )}
            <div className="flex gap-2">
              <Button onClick={submit} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}{loading ? 'Analyzing...' : 'Submit & analyse'}</Button>
              <Button variant="outline" onClick={clear}><Eraser className="h-4 w-4 mr-2" />Clear</Button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-4 min-h-96">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold">AI response</h2>
              {response && <Button variant="outline" size="sm" onClick={copyResponse}><Copy className="h-3.5 w-3.5 mr-1.5" />Copy</Button>}
            </div>
            {notice && <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{notice}</div>}
            {loading && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Waiting for FIX IT AI...</div>}
            {!loading && response && <article className="whitespace-pre-wrap text-sm leading-7">{response}</article>}
            {!loading && !response && !notice && <p className="text-sm text-muted-foreground">Choose a feature and submit a request.</p>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
