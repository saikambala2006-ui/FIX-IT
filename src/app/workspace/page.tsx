'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { AttachmentMeta, PaginatedTickets, Submission, Ticket } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Play, Send, Upload, CheckCircle2, XCircle, Clock, FileCode } from 'lucide-react';

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const ticketIdParam = searchParams.get('ticketId');
  const { user } = useAuthStore();

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Submission form
  const [explanation, setExplanation] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [githubPrUrl, setGithubPrUrl] = useState('');
  const [snippetFilename, setSnippetFilename] = useState('solution.ts');
  const [snippetCode, setSnippetCode] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadWorkspace = async () => {
    setLoading(true);
    setError(null);
    try {
      let targetId = ticketIdParam;
      if (!targetId) {
        const list = await apiFetch<PaginatedTickets>('/tickets?page_size=1');
        if (list.items.length > 0) targetId = list.items[0].id;
      }
      if (!targetId) {
        setTicket(null);
        setLoading(false);
        return;
      }
      const [t, subs] = await Promise.all([
        apiFetch<Ticket>(`/tickets/${targetId}`),
        apiFetch<Submission[]>(`/submissions?ticket_id=${targetId}`),
      ]);
      setTicket(t);
      setSubmissions(subs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketIdParam]);

  const handleStartWorking = async () => {
    if (!ticket) return;
    setError(null);
    try {
      const updated = await apiFetch<Ticket>(`/tickets/${ticket.id}/start`, { method: 'POST' });
      setTicket(updated);
      setSuccessMsg('Ticket status updated to IN_PROGRESS.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start ticket');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await apiFetch<AttachmentMeta>('/uploads', {
        method: 'POST',
        body: formData,
      });
      setAttachments((prev) => [...prev, uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitSolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const codeSnippets: Record<string, string> = {};
      if (snippetCode.trim()) {
        codeSnippets[snippetFilename.trim() || 'solution.txt'] = snippetCode;
      }
      await apiFetch<Submission>(`/tickets/${ticket.id}/submissions`, {
        method: 'POST',
        body: JSON.stringify({
          explanation,
          github_repo_url: githubRepoUrl || null,
          github_pr_url: githubPrUrl || null,
          code_snippets: codeSnippets,
          attachments,
          completion_notes: completionNotes || null,
        }),
      });
      setExplanation('');
      setGithubRepoUrl('');
      setGithubPrUrl('');
      setSnippetCode('');
      setCompletionNotes('');
      setAttachments([]);
      setSuccessMsg('Solution submitted for manager review.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const isAssignedDeveloper = user?.role === 'DEVELOPER' && ticket?.assigned_developer_id === user?.id;

  return (
    <AppShell>
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <Link href="/tasks" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Tickets
          </Link>
          {ticket && isAssignedDeveloper && ticket.status !== 'IN_PROGRESS' && ticket.status !== 'APPROVED' && (
            <Button size="sm" className="h-8 text-xs" onClick={handleStartWorking}>
              <Play className="w-3.5 h-3.5 mr-1.5" /> Start Working
            </Button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs font-medium">
            {successMsg}
          </div>
        )}

        {loading ? (
          <div className="h-64 rounded-xl border border-border bg-muted/40 animate-pulse" />
        ) : !ticket ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
            No ticket selected. Choose a ticket from the Tickets page.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Ticket Details */}
            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-xl border border-border bg-card p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">{ticket.ticket_key}</Badge>
                  <Badge variant="secondary" className="text-[10px] font-mono">{ticket.status}</Badge>
                  <Badge variant="outline" className="text-[10px]">{ticket.category}</Badge>
                  <Badge variant={ticket.priority === 'CRITICAL' ? 'destructive' : 'outline'} className="text-[10px]">
                    {ticket.priority}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">{ticket.difficulty}</Badge>
                </div>

                <div>
                  <h1 className="text-xl font-bold tracking-tight">{ticket.title}</h1>
                  <p className="text-xs text-muted-foreground mt-1">
                    Project: <strong className="text-foreground">{ticket.project_name}</strong> • Created by {ticket.created_by?.name || 'Manager'}
                    {ticket.deadline ? ` • Deadline: ${new Date(ticket.deadline).toLocaleDateString()}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ticket.technologies.map((tech) => (
                    <Badge key={tech} variant="outline" className="text-[10px] font-mono">{tech}</Badge>
                  ))}
                </div>

                <div className="space-y-3 pt-2 border-t border-border text-xs leading-relaxed">
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Description</h3>
                    <p className="text-muted-foreground">{ticket.description}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Problem Statement</h3>
                    <p className="text-muted-foreground">{ticket.problem_statement}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-border p-3 bg-muted/20">
                      <h4 className="font-semibold mb-1">Expected Behaviour</h4>
                      <p className="text-muted-foreground">{ticket.expected_behaviour}</p>
                    </div>
                    <div className="rounded-lg border border-border p-3 bg-muted/20">
                      <h4 className="font-semibold mb-1">Actual Behaviour</h4>
                      <p className="text-muted-foreground">{ticket.actual_behaviour}</p>
                    </div>
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Reproduction Steps</h3>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] bg-muted/40 p-3 rounded-lg border border-border text-muted-foreground">
                      {ticket.reproduction_steps}
                    </pre>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Solution Submission & History */}
            <div className="lg:col-span-6 space-y-6">
              {isAssignedDeveloper && ticket.status !== 'APPROVED' && (
                <div className="rounded-xl border border-border bg-card p-6 space-y-4">
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <FileCode className="w-4 h-4" /> Submit Solution
                  </h2>
                  <form onSubmit={handleSubmitSolution} className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="sub-exp" className="text-xs">Solution Explanation *</Label>
                      <Textarea
                        id="sub-exp"
                        value={explanation}
                        onChange={(e) => setExplanation(e.target.value)}
                        required
                        minLength={10}
                        rows={3}
                        placeholder="Explain root cause, changes implemented, and how you verified the fix..."
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="sub-repo" className="text-xs">GitHub Repository URL</Label>
                        <Input
                          id="sub-repo"
                          value={githubRepoUrl}
                          onChange={(e) => setGithubRepoUrl(e.target.value)}
                          placeholder="https://github.com/..."
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="sub-pr" className="text-xs">Pull Request URL (optional)</Label>
                        <Input
                          id="sub-pr"
                          value={githubPrUrl}
                          onChange={(e) => setGithubPrUrl(e.target.value)}
                          placeholder="https://github.com/.../pull/12"
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="sub-code" className="text-xs">Code Snippet (optional)</Label>
                        <Input
                          value={snippetFilename}
                          onChange={(e) => setSnippetFilename(e.target.value)}
                          className="w-40 h-7 text-[11px] font-mono"
                          placeholder="filename.ts"
                        />
                      </div>
                      <Textarea
                        id="sub-code"
                        value={snippetCode}
                        onChange={(e) => setSnippetCode(e.target.value)}
                        rows={4}
                        className="font-mono text-xs"
                        placeholder="// Paste relevant code changes here..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Attachments (screenshots, logs, code files up to 5MB)</Label>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-xs cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
                          <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
                        </label>
                        {attachments.length > 0 && (
                          <span className="text-xs text-muted-foreground">{attachments.length} file(s) attached</span>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sub-notes" className="text-xs">Completion Notes</Label>
                      <Input
                        id="sub-notes"
                        value={completionNotes}
                        onChange={(e) => setCompletionNotes(e.target.value)}
                        placeholder="Tests run, edge cases checked..."
                        className="h-8 text-xs"
                      />
                    </div>
                    <Button type="submit" size="sm" className="w-full h-9 text-xs font-semibold" disabled={submitting}>
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      {submitting ? 'Submitting...' : 'Submit for Manager Review'}
                    </Button>
                  </form>
                </div>
              )}

              {/* Submission History */}
              <div className="rounded-xl border border-border bg-card p-6 space-y-4">
                <h2 className="text-base font-semibold">Submission &amp; Review History ({submissions.length})</h2>
                {submissions.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">No solutions submitted yet.</p>
                ) : (
                  <div className="space-y-4">
                    {submissions.map((s) => (
                      <div key={s.id} className="rounded-lg border border-border p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="font-mono text-[10px]">v{s.version}</Badge>
                            <span className="font-medium">{s.developer?.name}</span>
                          </div>
                          <Badge
                            variant={s.status === 'APPROVED' ? 'default' : s.status === 'REJECTED' ? 'destructive' : 'secondary'}
                            className="text-[10px] inline-flex items-center gap-1"
                          >
                            {s.status === 'APPROVED' && <CheckCircle2 className="w-3 h-3" />}
                            {s.status === 'REJECTED' && <XCircle className="w-3 h-3" />}
                            {s.status === 'PENDING_REVIEW' && <Clock className="w-3 h-3" />}
                            {s.status}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground">{s.explanation}</p>
                        {s.github_pr_url && (
                          <a href={s.github_pr_url} target="_blank" rel="noreferrer" className="underline block">
                            PR: {s.github_pr_url}
                          </a>
                        )}
                        {Object.entries(s.code_snippets || {}).map(([fname, code]) => (
                          <div key={fname} className="rounded bg-muted/50 p-2.5 font-mono text-[11px] overflow-x-auto">
                            <div className="text-muted-foreground mb-1">{fname}</div>
                            <pre>{code}</pre>
                          </div>
                        ))}
                        {s.reviews.map((r) => (
                          <div key={r.id} className="mt-2 pt-2 border-t border-border bg-muted/20 p-2.5 rounded">
                            <div className="flex items-center justify-between font-medium">
                              <span>Review by {r.reviewer?.name || 'Manager'}</span>
                              <span>{r.decision}</span>
                            </div>
                            {r.feedback && <p className="text-muted-foreground mt-1">{r.feedback}</p>}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <WorkspaceContent />
    </Suspense>
  );
}
