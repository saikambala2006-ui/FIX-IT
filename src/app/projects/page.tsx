'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { Project, ProjectStatus, SUPPORTED_TECHNOLOGIES, User } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { FolderKanban, Plus, Users, Bug, ExternalLink, ArrowRight } from 'lucide-react';

export default function ProjectsPage() {
  const { user } = useAuthStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [developers, setDevelopers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [projectType, setProjectType] = useState('Web Application');
  const [githubUrl, setGithubUrl] = useState('');
  const [docsUrl, setDocsUrl] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [selectedTechs, setSelectedTechs] = useState<string[]>(['React', 'Python']);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const canManage = user?.role === 'MANAGER' || user?.role === 'ADMIN';

  const loadData = async () => {
    setLoading(true);
    try {
      const projs = await apiFetch<Project[]>('/projects');
      setProjects(projs);
      if (canManage) {
        const devs = await apiFetch<User[]>('/users/developers');
        setDevelopers(devs);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const refreshOnFocus = () => loadData();
    const interval = window.setInterval(loadData, 15000);
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  const toggleTech = (tech: string) => {
    setSelectedTechs((prev) =>
      prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech]
    );
  };

  const toggleMember = (devId: string) => {
    setSelectedMembers((prev) =>
      prev.includes(devId) ? prev.filter((id) => id !== devId) : [...prev, devId]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch<Project>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          code: code || undefined,
          description,
          requirements,
          project_type: projectType,
          technologies: selectedTechs,
          github_url: githubUrl || null,
          docs_url: docsUrl || null,
          target_date: targetDate ? new Date(targetDate).toISOString() : null,
          status,
          member_ids: selectedMembers,
        }),
      });
      setShowCreate(false);
      setName('');
      setCode('');
      setDescription('');
      setRequirements('');
      setGithubUrl('');
      setDocsUrl('');
      setTargetDate('');
      setSelectedMembers([]);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <FolderKanban className="w-5 h-5" />
              {user?.role === 'DEVELOPER' ? 'My Projects' : 'Software Projects'}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {user?.role === 'DEVELOPER'
                ? 'Projects you are currently assigned to.'
                : 'Create and manage software projects, tech stacks, and assigned engineering teams.'}
            </p>
          </div>
          {canManage && (
            <Button size="sm" className="h-9 text-xs font-semibold" onClick={() => setShowCreate(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              New Project
            </Button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-48 rounded-xl border border-border bg-muted/40 animate-pulse" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center space-y-2">
            <p className="text-sm font-medium">No projects found</p>
            <p className="text-xs text-muted-foreground">
              {canManage ? 'Create your first software project to get started.' : 'You have not been added to any projects yet.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((p) => (
              <div key={p.id} className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4 hover:border-foreground/40 transition-colors">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-mono text-xs">{p.code}</Badge>
                    <Badge variant="secondary" className="text-[10px] font-mono">{p.status}</Badge>
                  </div>
                  <div>
                    <h3 className="font-semibold text-base">{p.name}</h3>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {p.technologies.map((tech) => (
                      <Badge key={tech} variant="outline" className="text-[10px] font-mono">{tech}</Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-border">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {p.members_count} members
                    </span>
                    <span className="flex items-center gap-1">
                      <Bug className="w-3.5 h-3.5" /> {p.approved_tickets_count}/{p.tickets_count} tickets done
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {p.github_url ? (
                      <a
                        href={p.github_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Repo
                      </a>
                    ) : (
                      <span />
                    )}
                    <Link href={`/projects/${p.id}`}>
                      <Button variant="outline" size="sm" className="h-8 text-xs">
                        Details <ArrowRight className="w-3 h-3 ml-1" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Software Project</DialogTitle>
              <DialogDescription>Set up a new project, select technologies, and assign developers.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-2">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1.5">
                  <Label htmlFor="proj-name">Project Name</Label>
                  <Input id="proj-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Payment Gateway v2" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="proj-code">Code</Label>
                  <Input id="proj-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="PAY" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proj-desc">Description</Label>
                <Textarea id="proj-desc" value={description} onChange={(e) => setDescription(e.target.value)} required rows={3} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proj-requirements">Project Requirements</Label>
                <Textarea id="proj-requirements" value={requirements} onChange={(e) => setRequirements(e.target.value)} rows={4} placeholder="List functional and technical requirements..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="proj-type">Project Type</Label>
                  <Input id="proj-type" value={projectType} onChange={(e) => setProjectType(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="proj-status">Status</Label>
                  <select
                    id="proj-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="proj-gh">GitHub URL</Label>
                  <Input id="proj-gh" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/..." />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="proj-target">Target Date</Label>
                  <Input id="proj-target" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Technologies</Label>
                <div className="flex flex-wrap gap-1.5">
                  {SUPPORTED_TECHNOLOGIES.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => toggleTech(t)}
                      className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                        selectedTechs.includes(t)
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background text-muted-foreground border-border hover:text-foreground'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              {developers.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Assign Developers</Label>
                  <div className="max-h-32 overflow-y-auto border border-border rounded-md p-2 space-y-1">
                    {developers.map((d) => (
                      <label key={d.id} className="flex items-center gap-2 text-xs cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={selectedMembers.includes(d.id)}
                          onChange={() => toggleMember(d.id)}
                        />
                        <span>{d.name}</span>
                        <span className="text-muted-foreground">({d.email})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={submitting}>{submitting ? 'Creating...' : 'Create Project'}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
