'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/lib/store';
import { Terminal, Eye, EyeOff, Loader2 } from 'lucide-react';

const IS_DEV = process.env.NODE_ENV !== 'production';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState(IS_DEV ? 'sai@fixit.dev' : '');
  const [password, setPassword] = useState(IS_DEV ? 'Dev@123' : '');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (!email.trim() || !password.trim()) return;
    const success = await login(email, password);
    if (success) {
      router.push('/dashboard');
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#0a241b] text-[#f2f5f3] items-center justify-center p-12">
        <div className="max-w-md">
          <div className="w-12 h-12 bg-[#0fbf3e] text-[#101411] rounded-xl flex items-center justify-center mb-8">
            <Terminal className="w-6 h-6" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight mb-4">
            Ship reliable software.<br />Manage every fix.
          </h2>
          <p className="text-[#f2f5f3]/70 leading-relaxed">
            FIX IT unifies project planning, bug &amp; feature ticketing, developer solution submissions, and manager code reviews in one internal platform.
          </p>
          <div className="mt-12 space-y-3 text-sm text-[#f2f5f3]/60">
            <p>→ Multi-project tracking &amp; member assignments</p>
            <p>→ Structured bug &amp; feature ticket workflows</p>
            <p>→ Versioned developer solution submissions</p>
            <p>→ Manager review approvals &amp; audit trails</p>
          </div>
        </div>
      </div>

      {/* Right Panel — Form */}
      <div className="relative flex-1 flex items-center justify-center p-6 sm:p-8">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-sm">
          <Link href="/" className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <Terminal className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-semibold text-lg">FIX IT</span>
          </Link>

          <h1 className="text-2xl font-bold tracking-tight mb-1">Sign in to FIX IT</h1>
          <p className="text-sm text-muted-foreground mb-8">
            Enter your company credentials to access your workspace.
          </p>

          {error && (
            <div className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 mb-6 text-sm text-destructive animate-fade-in">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Work Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@fixit.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full h-10" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 w-4 h-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign in'
              )}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground mt-6">
            Accounts are provisioned internally by your company Administrator.
          </p>

          {IS_DEV && (
            <div className="mt-8 rounded-lg border border-border bg-muted/30 p-3.5 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Development Demo Accounts
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setEmail('admin@fixit.dev');
                    setPassword('Admin@123');
                  }}
                >
                  Admin
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setEmail('marcus@fixit.dev');
                    setPassword('Manager@123');
                  }}
                >
                  Manager
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setEmail('sai@fixit.dev');
                    setPassword('Dev@123');
                  }}
                >
                  Developer
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground font-mono">
                {email || 'sai@fixit.dev'} / {password || 'Dev@123'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
