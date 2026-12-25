'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import {
  PaginatedTickets,
  Project,
  SUPPORTED_TECHNOLOGIES,
  Ticket,
  TicketCategory,
  TicketDifficulty,
  TicketPriority,
  TicketStatus,
  User,
} from '@/lib/types';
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
import { Search, Plus, ArrowRight, ChevronLeft, ChevronRight, Bug, Mic } from 'lucide-react';
import { VoiceToTicketDialog } from '@/components/voice-to-ticket-dialog';

const CATEGORIES: TicketCategory[] = ['BUG', 'FEATURE', 'IMPROVEMENT', 'TASK', 'API', 'DATABASE', 'UI/UX'];
const PRIORITIES: TicketPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const DIFFICULTIES: TicketDifficulty[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
const STATUSES: TicketStatus[] = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'IN_REVIEW', 'APPROVED', 'REJECTED'];

export default function TicketsPage() {
  const { user } = useAuthStore();
  const canManage = user?.role === 'MANAGER' || user?.role === 'ADMIN';

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState<Project[]>([]);
  const [developers, setDevelopers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [developerFilter, setDeveloperFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Create Ticket modal
  const [showCreate, setShowCreate] = useState(false);
  const [showVoiceCreate, setShowVoiceCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState<TicketCategory>('BUG');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
  const [difficulty, setDifficulty] = useState<TicketDifficulty>('INTERMEDIATE');
  const [assignedDevId, setAssignedDevId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [expectedBehaviour, setExpectedBehaviour] = useState('');
  const [actualBehaviour, setActualBehaviour] = useState('');
  const [reproductionSteps, setReproductionSteps] = useState('');
  const [selectedTechs, setSelectedTechs] = useState<string[]>(['React']);
  const [submitting, setSubmitting] = useState(false);

  const loadReferenceData = async () => {
    try {
      const projs = await apiFetch<Project[]>('/projects');
      setProjects(projs);
      if (projs.length > 0 && !projectId) setProjectId(projs[0].id);
      if (canManage) {
        const devs = await apiFetch<User[]>('/users/developers');
        setDevelopers(devs);
      }
    } catch {
      // Handled by main load
    }
  };

  const loadTickets = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('page_size', '8');
      if (search.trim()) params.set('search', search.trim());
      if (projectFilter) params.set('project_id', projectFilter);
      if (developerFilter) params.set('developer_id', developerFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (techFilter) params.set('technology', techFilter);
      if (overdueOnly) params.set('overdue_only', 'true');

      const res = await apiFetch<PaginatedTickets>(`/tickets?${params.toString()}`);
      setTickets(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReferenceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, projectFilter, developerFilter, statusFilter, priorityFilter, categoryFilter, techFilter, overdueOnly]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadTickets();
  };

  const resetFilters = () => {
    setSearch('');
    setProjectFilter('');
    setDeveloperFilter('');
    setStatusFilter('');
    setPriorityFilter('');
    setCategoryFilter('');
    setTechFilter('');
    setOverdueOnly(false);
    setPage(1);
  };

  const toggleTech = (tech: string) => {
    setSelectedTechs((prev) =>
      prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech]
    );
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch<Ticket>('/tickets', {
        method: 'POST',
        body: JSON.stringify({
          title,
          project_id: projectId,
          category,
          priority,
          difficulty,
          assigned_developer_id: assignedDevId || null,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          description,
          problem_statement: problemStatement,
          expected_behaviour: expectedBehaviour,
          actual_behaviour: actualBehaviour,
          reproduction_steps: reproductionSteps,
          technologies: selectedTechs,
        }),
      });
      setShowCreate(false);
      setTitle('');
      setDescription('');
      setProblemStatement('');
      setExpectedBehaviour('');
      setActualBehaviour('');
      setReproductionSteps('');
      setAssignedDevId('');
      setDeadline('');
      await loadTickets();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create ticket');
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
              <Bug className="w-5 h-5" />
              {user?.role === 'DEVELOPER' ? 'My Tickets' : 'Ticket Management'}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {total} ticket{total === 1 ? '' : 's'} matching current filters.
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="h-9 text-xs font-semibold" onClick={() => setShowCreate(true)}>
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Create Ticket
              </Button>
              <Button size="sm" variant="outline" className="h-9 text-xs font-semibold" onClick={() => setShowVoiceCreate(true)}>
                <Mic className="w-3.5 h-3.5 mr-1.5" />
                Create Ticket Using Voice
              </Button>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by ticket key (e.g. FIN-101), title, or description..."
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Button type="submit" size="sm" className="h-9 text-xs">Search</Button>
            <Button type="button" variant="outline" size="sm" className="h-9 text-xs" onClick={resetFilters}>
              Reset
            </Button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <select
              value={projectFilter}
              onChange={(e) => { setProjectFilter(e.target.value); setPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">All Projects</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">All Statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">All Priorities</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            <select
              value={techFilter}
              onChange={(e) => { setTechFilter(e.target.value); setPage(1); }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">All Technologies</option>
              {SUPPORTED_TECHNOLOGIES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>

            {canManage ? (
              <select
                value={developerFilter}
                onChange={(e) => { setDeveloperFilter(e.target.value); setPage(1); }}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="">All Developers</option>
                {developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            ) : (
              <label className="flex items-center gap-2 text-xs px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => { setOverdueOnly(e.target.checked); setPage(1); }}
                />
                <span>Overdue only</span>
              </label>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {/* Tickets List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 rounded-xl border border-border bg-muted/40 animate-pulse" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center">
            <p className="text-sm font-medium">No tickets match your filters</p>
            <p className="text-xs text-muted-foreground mt-1">Try adjusting your search or filter criteria.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-foreground/40 transition-colors"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">{t.ticket_key}</Badge>
                    <Badge variant="secondary" className="text-[10px] font-mono">{t.status}</Badge>
                    <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                    <Badge variant={t.priority === 'CRITICAL' ? 'destructive' : 'outline'} className="text-[10px]">
                      {t.priority}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">{t.project_name}</span>
                  </div>
                  <h3 className="font-semibold text-sm sm:text-base truncate">{t.title}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>Assignee: <strong className="text-foreground font-medium">{t.assigned_developer?.name || 'Unassigned'}</strong></span>
                    {t.deadline && <span>• Due {new Date(t.deadline).toLocaleDateString()}</span>}
                    <span>• {t.technologies.join(', ')}</span>
                  </div>
                </div>

                <Link href={`/workspace?ticketId=${t.id}`} className="shrink-0">
                  <Button size="sm" variant="outline" className="h-9 text-xs w-full sm:w-auto">
                    Open Workspace <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* Create Ticket Dialog */}
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Development Ticket</DialogTitle>
              <DialogDescription>Log a bug, feature, API, database, or UI/UX ticket for a project.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateTicket} className="space-y-4 mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="t-proj">Project</Label>
                  <select
                    id="t-proj"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    required
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="t-dev">Assign Developer</Label>
                  <select
                    id="t-dev"
                    value={assignedDevId}
                    onChange={(e) => setAssignedDevId(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="">Unassigned (OPEN)</option>
                    {developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-title">Ticket Title</Label>
                <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Fix race condition in checkout webhook" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs">
                    {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Difficulty</Label>
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as TicketDifficulty)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs">
                    {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Deadline</Label>
                  <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-9 text-xs" />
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
                          : 'bg-background text-muted-foreground border-border'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-desc">Detailed Description</Label>
                <Textarea id="t-desc" value={description} onChange={(e) => setDescription(e.target.value)} required rows={2} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-prob">Problem Statement</Label>
                <Textarea id="t-prob" value={problemStatement} onChange={(e) => setProblemStatement(e.target.value)} required rows={2} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="t-exp">Expected Behaviour</Label>
                  <Textarea id="t-exp" value={expectedBehaviour} onChange={(e) => setExpectedBehaviour(e.target.value)} required rows={2} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="t-act">Actual Behaviour</Label>
                  <Textarea id="t-act" value={actualBehaviour} onChange={(e) => setActualBehaviour(e.target.value)} required rows={2} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-repro">Reproduction Steps</Label>
                <Textarea id="t-repro" value={reproductionSteps} onChange={(e) => setReproductionSteps(e.target.value)} required rows={2} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={submitting}>{submitting ? 'Creating...' : 'Create Ticket'}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        {canManage && (
          <VoiceToTicketDialog
            open={showVoiceCreate}
            onOpenChange={setShowVoiceCreate}
            projects={projects}
            developers={developers}
            onCreated={loadTickets}
          />
        )}
      </div>
    </AppShell>
  );
}
