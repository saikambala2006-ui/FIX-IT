'use client';

import { useEffect } from 'react';
import { AppShell } from '@/components/app-shell';
import { useNotificationStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bell, Check } from 'lucide-react';

export default function NotificationsPage() {
  const { notifications, unreadCount, fetchNotifications, markAsRead, markAllAsRead } = useNotificationStore();

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  return (
    <AppShell>
      <div className="space-y-6 animate-fade-in max-w-3xl">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Bell className="w-5 h-5" />
              Notifications
            </h1>
            <p className="text-xs text-muted-foreground mt-1">{unreadCount} unread notifications</p>
          </div>
          {unreadCount > 0 && (
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => markAllAsRead()}>
              <Check className="w-3.5 h-3.5 mr-1.5" /> Mark all as read
            </Button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
            You have no notifications.
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.is_read && markAsRead(n.id)}
                className={`p-4 flex items-start justify-between gap-4 cursor-pointer transition-colors hover:bg-muted/30 ${
                  !n.is_read ? 'bg-muted/20' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{n.title}</span>
                    <Badge variant="outline" className="text-[10px] font-mono">{n.type}</Badge>
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-foreground" />}
                  </div>
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {new Date(n.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
