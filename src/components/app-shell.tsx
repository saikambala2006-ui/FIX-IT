'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, useNotificationStore } from '@/lib/store';
import { AppHeader } from './app-header';

export function AppShell({
  children,
  requireAuth = true,
  allowedRoles,
}: {
  children: React.ReactNode;
  requireAuth?: boolean;
  allowedRoles?: Array<'ADMIN' | 'MANAGER' | 'DEVELOPER'>;
}) {
  const router = useRouter();
  const { isAuthenticated, user, token, refreshMe } = useAuthStore();
  const { fetchNotifications } = useNotificationStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (requireAuth && (!isAuthenticated || !token)) {
      router.replace('/login');
      return;
    }
    if (isAuthenticated && token) {
      refreshMe();
      fetchNotifications();
    }
  }, [mounted, requireAuth, isAuthenticated, token, router, refreshMe, fetchNotifications]);

  useEffect(() => {
    if (!mounted || !user || !allowedRoles) return;
    if (!allowedRoles.includes(user.role)) {
      router.replace('/dashboard');
    }
  }, [mounted, user, allowedRoles, router]);

  if (!mounted || (requireAuth && (!isAuthenticated || !user))) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <div className="h-14 border-b border-border bg-background" />
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 animate-pulse">
          <div className="h-8 w-48 bg-muted rounded-md mb-6" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="h-40 bg-muted rounded-xl" />
            <div className="h-40 bg-muted rounded-xl" />
            <div className="h-40 bg-muted rounded-xl" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col selection:bg-primary selection:text-primary-foreground">
      <AppHeader />
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
