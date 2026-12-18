'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Terminal, ArrowLeft, CheckCircle2, Mail, Loader2 } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    await new Promise((r) => setTimeout(r, 800));
    setLoading(false);
    setSubmitted(true);
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <Link href="/login" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors mb-8">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </Link>

        <div className="w-10 h-10 rounded-lg bg-primary text-primary-foreground flex items-center justify-center mb-6">
          <Terminal className="w-5 h-5" />
        </div>

        {!submitted ? (
          <>
            <h1 className="text-2xl font-bold tracking-tight mb-1">Reset your FIX IT password</h1>
            <p className="text-sm text-muted-foreground mb-6">
              Enter your work email address or contact your company Administrator for a password reset.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              <Button type="submit" className="w-full h-10" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 w-4 h-4 animate-spin" />
                    Sending link...
                  </>
                ) : (
                  'Send reset link'
                )}
              </Button>
            </form>
          </>
        ) : (
          <div className="rounded-xl border border-border p-6 bg-card text-center space-y-4 animate-fade-in">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto text-foreground">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Check your inbox</h2>
              <p className="text-xs text-muted-foreground mt-1">
                We sent a password reset link to <span className="font-semibold text-foreground">{email}</span>.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/login"
                className="w-full h-9 rounded-lg border border-border bg-background hover:bg-muted hover:text-foreground inline-flex items-center justify-center text-xs font-semibold transition-colors"
              >
                Return to Sign In
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
