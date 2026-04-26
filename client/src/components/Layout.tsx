import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useNotifications } from "@/hooks/use-notifications";
import {
  Trophy,
  CalendarDays,
  User,
  History,
  LogOut,
  Menu,
  Bell,
  Swords,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";

// ─── Notification Bell ────────────────────────────────────────────────────────
// Must be a top-level component — defining it inside Layout causes React to
// count its hooks as part of Layout's hook chain, breaking rules-of-hooks.

function NotificationBell() {
  const { pendingChallenges, newRejections, pendingCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const [, navigate] = useLocation();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          data-testid="button-notifications"
          variant="ghost"
          size="icon"
          className="relative h-9 w-9"
        >
          <Bell className="h-5 w-5" />
          {pendingCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 w-4 bg-accent text-accent-foreground rounded-full text-[10px] font-bold flex items-center justify-center">
              {pendingCount > 9 ? "9+" : pendingCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-3 border-b">
          <h3 className="font-semibold text-sm">Notifications</h3>
        </div>
        <div className="divide-y max-h-80 overflow-y-auto">
          {pendingChallenges.length === 0 && newRejections.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No new notifications
            </div>
          ) : (
            <>
              {pendingChallenges.map((match: any) => (
                <button
                  key={match.id}
                  className="w-full text-left p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => {
                    setOpen(false);
                    navigate(`/matches?respond=${match.id}`);
                    // Dispatch event so Matches page picks up the param even if already mounted
                    setTimeout(() => window.dispatchEvent(new Event("respond-to-match")), 50);
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className="bg-accent/10 p-1.5 rounded-lg mt-0.5">
                      <Swords className="h-4 w-4 text-accent" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {match.player1?.firstName} {match.player1?.lastName} challenged you
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {match.date ? format(new Date(match.date), "MMM d") : "TBD"} · {match.location || "TBD"}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-xs border-amber-300 text-amber-700 bg-amber-50 flex-shrink-0">
                      Respond
                    </Badge>
                  </div>
                </button>
              ))}
              {newRejections.map((match: any) => (
                <div key={match.id} className="p-3 hover:bg-muted/50 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="bg-red-100 p-1.5 rounded-lg mt-0.5">
                      <Swords className="h-4 w-4 text-red-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {match.player2?.firstName} {match.player2?.lastName} rejected your challenge
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {match.date ? format(new Date(match.date), "MMM d") : "TBD"} · {match.location || "TBD"}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-xs border-red-300 text-red-600 bg-red-50 flex-shrink-0">
                      Rejected
                    </Badge>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
        {(pendingChallenges.length > 0 || newRejections.length > 0) && (
          <div className="p-2 border-t">
            <Link href="/matches">
              <Button variant="ghost" size="sm" className="w-full text-xs text-primary">
                View all matches →
              </Button>
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location] = useLocation();

  const navItems = [
    { href: "/ladder", icon: Trophy, label: "Ladder" },
    { href: "/schedule", icon: CalendarDays, label: "Availability" },
    { href: "/matches", icon: History, label: "My Matches" },
    { href: "/messages", icon: Mail, label: "Messages" },
    { href: "/profile", icon: User, label: "Profile" },
    ...(user?.isAdmin ? [{ href: "/admin", icon: ShieldCheck, label: "Admin" }] : []),
  ];

  return (
    <div className="min-h-screen bg-secondary/30">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-16 items-center px-4 justify-between">
          <div className="flex items-center gap-2 font-bold text-lg text-primary">
            <Trophy className="h-6 w-6 text-accent" />
            <span>RVA Tennis</span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[240px] sm:w-[300px]">
                <div className="flex items-center gap-3 p-4 border-b mb-4">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={user?.profileImageUrl} />
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {user?.firstName?.[0]}{user?.lastName?.[0]}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold text-sm">{user?.firstName} {user?.lastName}</p>
                    <p className="text-xs text-muted-foreground">{user?.email}</p>
                  </div>
                </div>
                <nav className="flex flex-col gap-1 px-2">
                  {navItems.map((item) => (
                    <Link key={item.href} href={item.href} className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition-colors font-medium text-sm ${location === item.href ? "bg-primary text-primary-foreground" : "hover:bg-muted text-foreground"}`}>
                      <item.icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  ))}
                  <button
                    onClick={() => logout()}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-destructive hover:bg-destructive/10 transition-colors mt-4 text-sm font-medium"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <div className="flex h-screen overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-64 border-r bg-background h-full">
          <div className="p-6 border-b">
            <div className="flex items-center gap-2 font-display font-bold text-2xl text-primary">
              <Trophy className="h-8 w-8 text-accent fill-accent" />
              <span>RVA Tennis</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">Spring 2026 Ladder</p>
          </div>

          <nav className="flex-1 px-4 space-y-1 py-4">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 font-medium text-sm ${
                  location === item.href
                    ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                <item.icon className={`h-5 w-5 ${location === item.href ? "text-accent" : ""}`} />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="p-4 border-t bg-secondary/20">
            <div className="flex items-center gap-3 mb-4">
              <Avatar className="h-10 w-10 border-2 border-background shadow-sm">
                <AvatarImage src={user?.profileImageUrl} />
                <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{user?.firstName} {user?.lastName}</p>
                <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
              </div>
              <NotificationBell />
            </div>
            <Button
              variant="outline"
              className="w-full justify-start gap-2 hover:bg-destructive hover:text-destructive-foreground hover:border-destructive transition-colors text-sm"
              onClick={() => logout()}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-auto">
          <div className="container max-w-7xl mx-auto p-4 md:p-8 lg:p-12">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
