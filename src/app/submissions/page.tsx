'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { Submission } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { GitPullRequest, CheckCircle2, XCircle, Clock, ExternalLink, ArrowRight } from 'lucide-react';

export default function SubmissionsPage() {
  const { user } = useAuthStore();
  const canReview = user?.role === 'MANAGER' || user?.role === 'ADMIN';

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Review modal state
  const [reviewingSub, setReviewingSub] = useState<Submission | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadSubmissions = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const data = await apiFetch<Submission[]>(`/submissions${qs}`);
      setSubmissions(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load submissions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleReview = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!reviewingSub) return;
    setSubmittingReview(true);
    setError(null);
    try {
      await apiFetch(`/submissions/${reviewingSub.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, feedback: feedback.trim() || null }),
      });
      setReviewingSub(null);
      setFeedback('');
      await loadSubmissions();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review failed');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <GitPullRequest className="w-5 h-5" />
              {user?.role === 'DEVELOPER' ? 'My Submissions' : 'Submission Reviews'}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {canReview
                ? 'Review developer solutions, approve completed fixes, or request revisions with feedback.'
                : 'Track your submitted solutions and manager review decisions.'}
            </p>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs w-48"
          >
            <option value="">All Statuses</option>
            <option value="PENDING_REVIEW">PENDING_REVIEW</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-32 rounded-xl border border-border bg-muted/40 animate-pulse" />
            ))}
          </div>
        ) : submissions.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
            No submissions found.
          </div>
        ) : (
          <div className="space-y-4">
            {submissions.map((s) => (
              <div key={s.id} className="rounded-xl border border-border bg-card p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">{s.ticket_key}</Badge>
                    <Badge variant="outline" className="font-mono text-[10px]">v{s.version}</Badge>
                    <Badge
                      variant={s.status === 'APPROVED' ? 'default' : s.status === 'REJECTED' ? 'destructive' : 'secondary'}
                      className="text-[10px] inline-flex items-center gap-1"
                    >
                      {s.status === 'APPROVED' && <CheckCircle2 className="w-3 h-3" />}
                      {s.status === 'REJECTED' && <XCircle className="w-3 h-3" />}
                      {s.status === 'PENDING_REVIEW' && <Clock className="w-3 h-3" />}
                      {s.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{s.project_name}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    By <strong className="text-foreground">{s.developer?.name}</strong> • {new Date(s.submitted_at).toLocaleString()}
                  </span>
                </div>

                <div>
                  <h3 className="font-semibold text-sm">{s.ticket_title}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{s.explanation}</p>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  {s.github_repo_url && (
                    <a href={s.github_repo_url} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">
                      Repository <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {s.github_pr_url && (
                    <a href={s.github_pr_url} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">
                      Pull Request <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <Link href={`/workspace?ticketId=${s.ticket_id}`} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                    Open Ticket Workspace <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>

                {s.reviews.length > 0 && (
                  <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
                    {s.reviews.map((r) => (
                      <div key={r.id}>
                        <span className="font-semibold">{r.reviewer?.name || 'Manager'} ({r.decision}): </span>
                        <span className="text-muted-foreground">{r.feedback || 'No feedback provided.'}</span>
                      </div>
                    ))}
                  </div>
                )}

                {canReview && s.status === 'PENDING_REVIEW' && s.developer_id !== user?.id && (
                  <div className="pt-2 flex justify-end">
                    <Button size="sm" className="h-8 text-xs" onClick={() => { setReviewingSub(s); setFeedback(''); }}>
                      Review Submission
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <Dialog open={!!reviewingSub} onOpenChange={(open) => !open && setReviewingSub(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Review Submission {reviewingSub?.ticket_key} (v{reviewingSub?.version})</DialogTitle>
              <DialogDescription>
                Submitted by {reviewingSub?.developer?.name}. Approve to complete the ticket or reject with feedback for revision.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-2">
              <div className="rounded-lg border border-border p-3 bg-muted/20 text-xs space-y-1">
                <p className="font-semibold">{reviewingSub?.ticket_title}</p>
                <p className="text-muted-foreground">{reviewingSub?.explanation}</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rev-feedback" className="text-xs">
                  Review Feedback (optional for approval, required for rejection)
                </Label>
                <Textarea
                  id="rev-feedback"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  rows={3}
                  placeholder="Provide clear review feedback..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={submittingReview}
                  onClick={() => handleReview('REJECTED')}
                >
                  <XCircle className="w-3.5 h-3.5 mr-1.5" /> Reject
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={submittingReview}
                  onClick={() => handleReview('APPROVED')}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Approve
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
