'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore, useNotificationStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme-toggle';
import {
  Terminal, Bell, User as UserIcon,
  LogOut, ChevronDown, Menu, Laptop, Settings
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

function getNavItems(role?: string) {
  if (role === 'ADMIN') {
    return [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/projects', label: 'Projects' },
      { href: '/tasks', label: 'Tickets' },
      { href: '/team', label: 'Team' },
      { href: '/reports', label: 'Reports' },
      { href: '/activity-logs', label: 'Activity Logs' },
      { href: '/settings', label: 'Settings' },
    ];
  }
  if (role === 'MANAGER') {
    return [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/projects', label: 'Projects' },
      { href: '/tasks', label: 'Tickets' },
      { href: '/submissions', label: 'Submissions' },
      { href: '/team', label: 'Developers' },
      { href: '/reports', label: 'Reports' },
      { href: '/notifications', label: 'Notifications' },
    ];
  }
  return [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/projects', label: 'My Projects' },
    { href: '/tasks', label: 'My Tickets' },
    { href: '/submissions', label: 'My Submissions' },
    { href: '/notifications', label: 'Notifications' },
    { href: '/profile', label: 'Profile' },
  ];
}

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotificationStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Left: Brand & Nav Links */}
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow-xs">
              <Terminal className="w-4 h-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">FIX IT</span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    isActive
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Role Badge, Notifications & Profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Badge variant="outline" className="hidden sm:inline-flex text-[10px] font-mono uppercase">
            {user?.role || 'DEVELOPER'}
          </Badge>

          {/* Theme toggle */}
          <ThemeToggle />

          {/* Notifications Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="relative h-8 w-8 rounded-md hover:bg-muted inline-flex items-center justify-center text-foreground transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-0 border border-border shadow-lg">
              <div className="p-3 border-b border-border flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">Notifications</p>
                  <p className="text-xs text-muted-foreground">{unreadCount} unread updates</p>
                </div>
                {unreadCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => markAllAsRead()}
                  >
                    Mark all read
                  </Button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-border">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    No new notifications
                  </div>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => markAsRead(n.id)}
                      className={`p-3 text-xs cursor-pointer transition-colors hover:bg-muted/50 ${
                        !n.is_read ? 'bg-muted/30 font-medium' : 'text-muted-foreground'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <span className="font-semibold text-foreground text-xs">{n.title}</span>
                        {!n.is_read && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0 mt-1" />}
                      </div>
                      <p className="line-clamp-2 text-[11px] leading-relaxed">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="p-2 border-t border-border text-center">
                <Link href="/notifications" className="text-xs font-medium hover:underline">
                  View all notifications →
                </Link>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="h-8 gap-2 px-2.5 rounded-lg border border-border bg-background hover:bg-muted hover:text-foreground inline-flex items-center text-xs font-medium cursor-pointer"
            >
              <div className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-bold">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </div>
              <span className="hidden sm:inline text-xs font-medium max-w-[110px] truncate">
                {user?.name || 'User'}
              </span>
              <ChevronDown className="w-3 h-3 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1 border border-border shadow-md">
              <DropdownMenuGroup>
              <DropdownMenuLabel className="p-2">
                <p className="text-xs font-semibold leading-none">{user?.name}</p>
                <p className="text-[11px] text-muted-foreground leading-none mt-1">{user?.email}</p>
                <div className="flex items-center gap-1.5 mt-2">
                  <Badge variant="outline" className="text-[10px] py-0 uppercase font-mono">
                    {user?.role}
                  </Badge>
                  {user?.job_title && (
                    <span className="text-[10px] text-muted-foreground truncate">{user.job_title}</span>
                  )}
                </div>
              </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push('/dashboard')} className="cursor-pointer text-xs">
                <Laptop className="w-3.5 h-3.5 mr-2" />
                Dashboard
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push('/profile')} className="cursor-pointer text-xs">
                <UserIcon className="w-3.5 h-3.5 mr-2" />
                Profile & Security
              </DropdownMenuItem>
              {user?.role === 'ADMIN' && (
                <DropdownMenuItem onClick={() => router.push('/settings')} className="cursor-pointer text-xs">
                  <Settings className="w-3.5 h-3.5 mr-2" />
                  Company Settings
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-xs text-destructive focus:text-destructive">
                <LogOut className="w-3.5 h-3.5 mr-2" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Mobile Menu Trigger */}
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger
              className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-muted text-foreground cursor-pointer"
              aria-label="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </SheetTrigger>
            <SheetContent side="right" className="w-72 p-6 border-l border-border bg-background">
              <SheetHeader className="mb-6 text-left">
                <SheetTitle className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
                    <Terminal className="w-3.5 h-3.5" />
                  </div>
                  <span>FIX IT Menu</span>
                </SheetTitle>
              </SheetHeader>

              <div className="flex flex-col gap-1">
                {navItems.map((item) => {
                  const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-primary text-primary-foreground font-semibold'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>

              <div className="mt-8 pt-6 border-t border-border flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Signed in as</span>
                  <Badge variant="outline" className="text-[10px] font-mono">{user?.role}</Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="w-full mt-2 text-xs"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" /> Sign Out
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
