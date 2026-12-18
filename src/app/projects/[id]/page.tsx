'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { PaginatedTickets, Project, ProjectMember, ProjectStatus, Ticket, User } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, ExternalLink, Plus, Trash2, Users, Bug, CheckCircle2, Download, Upload } from 'lucide-react';

function ProjectDetailContent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuthStore();
  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [allDevs, setAllDevs] = useState<User[]>([]);
  const [selectedDevId, setSelectedDevId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadingSource, setUploadingSource] = useState(false);

  const canManage = user?.role === 'MANAGER' || user?.role === 'ADMIN';

  const loadAll = async () => {
    setLoading(true);
    try {
      const [p, m, t] = await Promise.all([
        apiFetch<Project>(`/projects/${id}`),
        apiFetch<ProjectMember[]>(`/projects/${id}/members`),
        apiFetch<PaginatedTickets>(`/tickets?project_id=${id}&page_size=50`),
      ]);
      setProject(p);
      setMembers(m);
      setTickets(t.items);
      if (canManage) {
        const devs = await apiFetch<User[]>('/users/developers');
        setAllDevs(devs);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load project');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.role]);

  const handleAddMember = async () => {
    if (!selectedDevId) return;
    try {
      await apiFetch(`/projects/${id}/members`, {
        method: 'POST',
        body: JSON.stringify({ user_id: selectedDevId, role_in_project: 'Developer' }),
      });
      setSelectedDevId('');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add member');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    try {
      await apiFetch(`/projects/${id}/members?user_id=${userId}`, { method: 'DELETE' });
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove member');
    }
  };

  const handleStatusChange = async (newStatus: ProjectStatus) => {
    try {
      await apiFetch(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update status');
    }
  };

  const handleSourceUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingSource(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      await apiFetch(`/projects/${id}/source`, { method: 'POST', body: form });
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to upload source archive');
    } finally {
      setUploadingSource(false);
    }
  };

  const handleSourceDownload = async (fileId: string, filename: string) => {
    const token = localStorage.getItem('fixit-auth');
    let bearer = '';
    try {
      bearer = JSON.parse(token || '{}')?.state?.token || '';
    } catch {}
    const res = await fetch(`/api/v1/projects/${id}/source?file_id=${encodeURIComponent(fileId)}`, {
      headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
    });
    if (!res.ok) {
      setError('Failed to download source archive');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const availableDevs = allDevs.filter((d) => !members.some((m) => m.user_id === d.id));

  return (
    <AppShell>
      <div className="space-y-6 animate-fade-in">
        <Link href="/projects" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Projects
        </Link>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading || !project ? (
          <div className="h-48 rounded-xl border border-border bg-muted/40 animate-pulse" />
        ) : (
          <>
            {/* Overview Header */}
            <div className="rounded-xl border border-border bg-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="outline" className="font-mono text-xs">{project.code}</Badge>
                    <Badge variant="secondary" className="text-xs font-mono">{project.status}</Badge>
                    <span className="text-xs text-muted-foreground">{project.project_type}</span>
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
                </div>
                {canManage && (
                  <select
                    value={project.status}
                    onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                )}
              </div>

              <p className="text-sm text-muted-foreground">{project.description}</p>

              {project.requirements && (
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-xs font-semibold mb-1">Project Requirements</p>
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap">{project.requirements}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {project.technologies.map((t) => (
                  <Badge key={t} variant="outline" className="text-xs font-mono">{t}</Badge>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-border text-xs">
                <div>
                  <span className="text-muted-foreground block">Manager</span>
                  <span className="font-medium">{project.manager?.name || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Members</span>
                  <span className="font-medium">{members.length} engineers</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Tickets Completed</span>
                  <span className="font-medium">{project.approved_tickets_count} / {project.tickets_count}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Links</span>
                  <div className="flex gap-3">
                    {project.github_url && (
                      <a href={project.github_url} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">
                        GitHub <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {project.docs_url && (
                      <a href={project.docs_url} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">
                        Docs <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {!project.github_url && !project.docs_url && <span>—</span>}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold">Project Source Files</h2>
                {canManage && (
                  <label className="inline-flex items-center gap-1.5 h-8 rounded-md border border-input px-3 text-xs cursor-pointer hover:bg-muted">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingSource ? 'Uploading...' : 'Upload ZIP'}
                    <input
                      className="hidden"
                      type="file"
                      accept=".zip,application/zip"
                      disabled={uploadingSource}
                      onChange={(e) => handleSourceUpload(e.target.files?.[0] || null)}
                    />
                  </label>
                )}
              </div>
              {project.source_files?.length ? (
                <div className="divide-y divide-border">
                  {project.source_files.map((file) => (
                    <div key={file.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{file.filename}</p>
                        <p className="text-[10px] text-muted-foreground">{Math.ceil(file.size / 1024)} KB</p>
                      </div>
                      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => handleSourceDownload(file.id, file.filename)}>
                        <Download className="w-3 h-3 mr-1" /> Download
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No source archives uploaded.</p>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Project Members */}
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Users className="w-4 h-4" /> Project Members
                </h2>

                {canManage && availableDevs.length > 0 && (
                  <div className="flex gap-2">
                    <select
                      value={selectedDevId}
                      onChange={(e) => setSelectedDevId(e.target.value)}
                      className="flex-1 h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">Select developer...</option>
                      {availableDevs.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                    <Button size="sm" className="h-8 text-xs" onClick={handleAddMember} disabled={!selectedDevId}>
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}

                <div className="divide-y divide-border">
                  {members.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">No members assigned yet.</p>
                  ) : (
                    members.map((m) => (
                      <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium">{m.user.name}</p>
                          <p className="text-[11px] text-muted-foreground">{m.user.email}</p>
                        </div>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleRemoveMember(m.user_id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Assigned Tickets */}
              <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <Bug className="w-4 h-4" /> Project Tickets ({tickets.length})
                  </h2>
                  <Link href="/tasks" className="text-xs text-muted-foreground hover:text-foreground">
                    Filter in Tickets →
                  </Link>
                </div>

                {tickets.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-8 text-center">No tickets logged for this project yet.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {tickets.map((t) => (
                      <Link
                        key={t.id}
                        href={`/workspace?ticketId=${t.id}`}
                        className="py-3 flex items-center justify-between gap-3 hover:bg-muted/30 px-2 rounded-md transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold">{t.ticket_key}</span>
                            <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                            <Badge variant="secondary" className="text-[10px]">{t.status}</Badge>
                          </div>
                          <p className="text-xs font-medium truncate mt-0.5">{t.title}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] font-medium">{t.assigned_developer?.name || 'Unassigned'}</p>
                          <p className="text-[10px] text-muted-foreground flex items-center justify-end gap-1">
                            {t.status === 'APPROVED' && <CheckCircle2 className="w-3 h-3" />}
                            {t.priority}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function ProjectDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ProjectDetailContent />
    </Suspense>
  );
}
