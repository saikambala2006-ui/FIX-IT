'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { SUPPORTED_TECHNOLOGIES, User, UserRole } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Users, Plus, UserCheck, UserX } from 'lucide-react';

export default function TeamPage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';

  const [members, setMembers] = useState<User[]>([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create user modal (Admin only)
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('DEVELOPER');
  const [jobTitle, setJobTitle] = useState('');
  const [selectedTechs, setSelectedTechs] = useState<string[]>(['React', 'Python']);
  const [submitting, setSubmitting] = useState(false);

  const loadTeam = async () => {
    setLoading(true);
    setError(null);
    try {
      if (isAdmin) {
        const qs = roleFilter ? `?role=${roleFilter}` : '';
        const list = await apiFetch<User[]>(`/users${qs}`);
        setMembers(list);
      } else {
        const devs = await apiFetch<User[]>('/users/developers');
        setMembers(devs);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load team');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) loadTeam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role, roleFilter]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch<User>('/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          job_title: jobTitle || null,
          technologies: selectedTechs,
        }),
      });
      setShowCreate(false);
      setName('');
      setEmail('');
      setPassword('');
      setJobTitle('');
      await loadTeam();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create user');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (target: User) => {
    try {
      await apiFetch(`/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !target.is_active }),
      });
      await loadTeam();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update user status');
    }
  };

  const toggleTech = (tech: string) => {
    setSelectedTechs((prev) =>
      prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech]
    );
  };

  return (
    <AppShell allowedRoles={['ADMIN', 'MANAGER']}>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5" />
              {isAdmin ? 'Team & Account Management' : 'Engineering Developers'}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {isAdmin
                ? 'Create and manage company accounts for Administrators, Managers, and Developers.'
                : 'Active developers available for project and ticket assignments.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">All Roles</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="MANAGER">MANAGER</option>
                  <option value="DEVELOPER">DEVELOPER</option>
                </select>
                <Button size="sm" className="h-9 text-xs font-semibold" onClick={() => setShowCreate(true)}>
                  <Plus className="w-3.5 h-3.5 mr-1.5" /> Add User
                </Button>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-48 rounded-xl border border-border bg-muted/40 animate-pulse" />
        ) : (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/30 text-muted-foreground">
                  <tr>
                    <th className="p-3 font-medium">Name</th>
                    <th className="p-3 font-medium">Email</th>
                    <th className="p-3 font-medium">Role</th>
                    <th className="p-3 font-medium">Technologies</th>
                    <th className="p-3 font-medium">Status</th>
                    {isAdmin && <th className="p-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-muted/20">
                      <td className="p-3">
                        <div className="font-medium text-foreground">{m.name}</div>
                        {m.job_title && <div className="text-[11px] text-muted-foreground">{m.job_title}</div>}
                      </td>
                      <td className="p-3 font-mono text-[11px]">{m.email}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="font-mono text-[10px]">{m.role}</Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {(m.technologies || []).map((t) => (
                            <Badge key={t} variant="secondary" className="text-[10px]">{t}</Badge>
                          ))}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant={m.is_active ? 'default' : 'destructive'} className="text-[10px]">
                          {m.is_active ? 'Active' : 'Deactivated'}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="p-3 text-right">
                          {m.id !== user?.id && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-[11px]"
                              onClick={() => toggleActive(m)}
                            >
                              {m.is_active ? (
                                <>
                                  <UserX className="w-3 h-3 mr-1" /> Deactivate
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3 h-3 mr-1" /> Activate
                                </>
                              )}
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Create Company Account</DialogTitle>
              <DialogDescription>Provision a new Administrator, Manager, or Developer account.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateUser} className="space-y-3 mt-2">
              <div className="space-y-1">
                <Label htmlFor="u-name" className="text-xs">Full Name</Label>
                <Input id="u-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="u-email" className="text-xs">Work Email</Label>
                <Input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="u-pass" className="text-xs">Password</Label>
                  <Input id="u-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="u-role" className="text-xs">Role</Label>
                  <select
                    id="u-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="DEVELOPER">DEVELOPER</option>
                    <option value="MANAGER">MANAGER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="u-title" className="text-xs">Job Title</Label>
                <Input id="u-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Backend Engineer" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Technologies</Label>
                <div className="flex flex-wrap gap-1.5">
                  {SUPPORTED_TECHNOLOGIES.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => toggleTech(t)}
                      className={`px-2 py-1 rounded text-[11px] border ${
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
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={submitting}>{submitting ? 'Creating...' : 'Create Account'}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
