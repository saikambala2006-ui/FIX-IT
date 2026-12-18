'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import {
  ArrowRight, Bug, Code2, GitBranch, BarChart3,
  Briefcase, Users, CheckCircle2, Shield, Layers
} from 'lucide-react';
import { useState } from 'react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <HeroSection />
      <WorkflowSection />
      <ExampleTicketSection />
      <FeaturesSection />
      <FinalCTASection />
      <Footer />
    </div>
  );
}

function LandingNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/a_minimalist_vector_style_logo_image_a_clean_cen.png" alt="" width={32} height={32} className="w-8 h-8 object-contain" />
            <span className="font-semibold text-lg tracking-tight">FIX IT</span>
          </Link>

          <nav className="hidden md:flex items-center gap-8">
            <a href="#workflow" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Workflow</a>
            <a href="#ticket-preview" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Ticket Workspace</a>
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Capabilities</a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <ThemeToggle />
            <Link href="/login">
              <Button variant="ghost" size="sm">Log in</Button>
            </Link>
            <Link href="/login">
              <Button size="sm">Open Workspace</Button>
            </Link>
          </div>

          <div className="md:hidden flex items-center gap-1">
          <ThemeToggle />
          <button
            className="p-2 hover:bg-accent rounded-md transition-colors"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            <div className="w-5 h-5 flex flex-col justify-center gap-1">
              <span className={`block h-0.5 w-5 bg-foreground transition-all ${mobileOpen ? 'rotate-45 translate-y-[3px]' : ''}`} />
              <span className={`block h-0.5 w-5 bg-foreground transition-all ${mobileOpen ? '-rotate-45 -translate-y-[3px]' : ''}`} />
            </div>
          </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-border py-4 animate-fade-in">
            <nav className="flex flex-col gap-3">
              <a href="#workflow" className="text-sm px-2 py-1.5 text-muted-foreground hover:text-foreground" onClick={() => setMobileOpen(false)}>Workflow</a>
              <a href="#ticket-preview" className="text-sm px-2 py-1.5 text-muted-foreground hover:text-foreground" onClick={() => setMobileOpen(false)}>Ticket Workspace</a>
              <a href="#features" className="text-sm px-2 py-1.5 text-muted-foreground hover:text-foreground" onClick={() => setMobileOpen(false)}>Capabilities</a>
              <div className="flex gap-2 pt-2">
                <Link href="/login" className="flex-1"><Button className="w-full" size="sm">Log in</Button></Link>
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}

function HeroSection() {
  return (
    <section className="relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-24 md:pt-28 md:pb-32">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div className="animate-slide-up">
            <Badge variant="outline" className="mb-6 font-mono text-xs uppercase tracking-wider">
              Software Development &amp; Project Management
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] mb-6">
              Track every bug.<br />
              Ship every fix.
            </h1>
            <p className="text-lg text-muted-foreground leading-relaxed mb-8 max-w-xl">
              FIX IT is an internal engineering workflow platform where managers create projects and tickets, developers submit real code solutions, and teams review and approve work with full accountability.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/login">
                <Button size="lg" className="h-11 px-6">
                  Sign in to FIX IT
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
              <a href="#workflow">
                <Button variant="outline" size="lg" className="h-11 px-6">
                  Explore Workflow
                </Button>
              </a>
            </div>
          </div>

          {/* Right Preview Card */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs">FIN-101</Badge>
                <span className="text-xs text-muted-foreground">FinFlow Checkout Engine</span>
              </div>
              <Badge className="text-xs">IN_PROGRESS</Badge>
            </div>
            <h3 className="font-semibold text-base">
              Prevent duplicate checkout submission on double click
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Customers clicking Pay Now twice rapidly trigger two payment intent requests. Add an in-flight submission lock and propagate an idempotency key.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['React', 'JavaScript', 'HTML', 'CSS'].map((tech) => (
                <Badge key={tech} variant="secondary" className="text-xs font-mono">{tech}</Badge>
              ))}
            </div>
            <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>Assigned: Rathan</span>
              <span>Priority: CRITICAL</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function WorkflowSection() {
  const steps = [
    {
      step: '01',
      title: 'Projects & Tickets',
      description: 'Managers create software projects, onboard developers, and log structured bug, feature, API, database, or UI/UX tickets.',
      icon: Briefcase,
    },
    {
      step: '02',
      title: 'Developer Workspace',
      description: 'Developers inspect reproduction steps, expected vs. actual behaviour, and submit versioned solutions with PR links and code.',
      icon: Code2,
    },
    {
      step: '03',
      title: 'Manager Review',
      description: 'Managers review submissions, approve completed fixes, or reject with actionable feedback for developer resubmission.',
      icon: CheckCircle2,
    },
    {
      step: '04',
      title: 'Company Oversight',
      description: 'Administrators manage accounts, monitor project progress, inspect audit logs, and track real-time company metrics.',
      icon: Shield,
    },
  ];

  return (
    <section id="workflow" className="border-t border-border bg-muted/20 py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold tracking-tight mb-3">Built around real engineering workflows</h2>
          <p className="text-muted-foreground">
            From ticket creation to final approval, every action is persisted, role-protected, and auditable.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((s) => (
            <div key={s.step} className="rounded-xl border border-border bg-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground">{s.step}</span>
                <s.icon className="w-4 h-4 text-foreground" />
              </div>
              <h3 className="font-semibold text-base">{s.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{s.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ExampleTicketSection() {
  return (
    <section id="ticket-preview" className="border-t border-border py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <Badge variant="outline" className="font-mono text-xs">Ticket Lifecycle</Badge>
            <h2 className="text-3xl font-bold tracking-tight">
              OPEN → ASSIGNED → IN_PROGRESS → IN_REVIEW → APPROVED
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Developers never approve their own work. Every submission creates an immutable versioned record, and rejected submissions return to IN_PROGRESS with mandatory manager feedback.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-mono">LED-202 • API</span>
              <span>Status: APPROVED</span>
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-semibold">Add idempotency-key header validation to settlement endpoint</p>
              <p className="text-muted-foreground text-xs">
                Submission v1 by Rathan • Reviewed &amp; Approved by Sirisha
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 font-mono text-xs text-muted-foreground">
              &quot;Clean validation and clear HTTP 400 error payload. Approved for merge.&quot;
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  const features = [
    { icon: Layers, title: 'Multi-Project Management', desc: 'Track status, target dates, repositories, docs, and assigned engineers per project.' },
    { icon: Bug, title: 'Structured Ticket System', desc: 'Filter by project, developer, status, priority, category, technology, and deadline.' },
    { icon: GitBranch, title: 'Versioned Submissions', desc: 'Attach GitHub repo/PR URLs, code snippets, and supporting files across revisions.' },
    { icon: Users, title: 'Strict Role-Based Access', desc: 'Dedicated permissions for Admin, Manager, and Developer roles enforced on the backend.' },
    { icon: BarChart3, title: 'Real-Time Analytics', desc: 'Database-backed metrics for project completion, overdue tickets, and developer workload.' },
    { icon: Shield, title: 'Audit & Activity Logs', desc: 'Every login, ticket update, submission, and review is recorded for company oversight.' },
  ];

  return (
    <section id="features" className="border-t border-border bg-muted/20 py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold tracking-tight mb-3">Platform capabilities</h2>
          <p className="text-muted-foreground">
            Designed for clarity, security, and practical software delivery.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => (
            <div key={f.title} className="rounded-xl border border-border bg-card p-6 space-y-2.5">
              <f.icon className="w-5 h-5 text-foreground" />
              <h3 className="font-semibold text-base">{f.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCTASection() {
  return (
    <section className="border-t border-border py-20">
      <div className="max-w-3xl mx-auto px-4 text-center space-y-6">
        <h2 className="text-3xl font-bold tracking-tight">Ready to manage your engineering workflow?</h2>
        <p className="text-muted-foreground">
          Sign in with your FIX IT company account to view your assigned projects, tickets, and reviews.
        </p>
        <Link href="/login">
          <Button size="lg" className="h-11 px-8">
            Go to Sign In
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </Link>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Image src="/a_minimalist_vector_style_logo_image_a_clean_cen.png" alt="" width={16} height={16} className="w-4 h-4 object-contain" />
          <span>FIX IT</span>
        </div>
        <p>FIX IT — Software Development &amp; Project Management Platform</p>
      </div>
    </footer>
  );
}
