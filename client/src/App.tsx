import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { Layout } from "@/components/Layout";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

// Pages
import Landing from "@/pages/Landing";
import Onboarding from "@/pages/Onboarding";
import Ladder from "@/pages/Ladder";
import Matches from "@/pages/Matches";
import Schedule from "@/pages/Schedule";
import Profile from "@/pages/Profile";
import Messages from "@/pages/Messages";
import AdminDashboard from "@/pages/AdminDashboard";
import AdminMatches from "@/pages/AdminMatches";
import AdminMessages from "@/pages/AdminMessages";
import NotFound from "@/pages/not-found";

type OnboardingStatus = { hasProfile: boolean; profile: any };

function useOnboardingStatus(enabled: boolean) {
  return useQuery<OnboardingStatus>({
    queryKey: ["/api/onboarding/status"],
    queryFn: async () => {
      const res = await fetch("/api/onboarding/status", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to check status");
      return res.json();
    },
    enabled,
    staleTime: 1000 * 30, // 30s
  });
}

function ProtectedRoute({ component: Component, skipOnboardingCheck }: { component: React.ComponentType; skipOnboardingCheck?: boolean }) {
  const { user, isLoading } = useAuth();
  const { data: onboarding, isLoading: isLoadingOnboarding } = useOnboardingStatus(!!user && !skipOnboardingCheck);

  if (isLoading || (!skipOnboardingCheck && user && isLoadingOnboarding)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Redirect to="/" />;
  }

  // If user is logged in but has no profile and isn't admin, send to onboarding
  if (!skipOnboardingCheck && !user.isAdmin && onboarding && !onboarding.hasProfile) {
    return <Redirect to="/onboarding" />;
  }

  return (
    <Layout>
      <Component />
    </Layout>
  );
}

function AdminRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading, isAdmin } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <Redirect to="/ladder" />;
  }

  return (
    <Layout>
      <Component />
    </Layout>
  );
}

function OnboardingRoute() {
  const { user, isLoading } = useAuth();
  const { data: onboarding, isLoading: isLoadingOnboarding } = useOnboardingStatus(!!user);

  if (isLoading || (user && isLoadingOnboarding)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Redirect to="/" />;
  if (onboarding?.hasProfile) return <Redirect to="/ladder" />;
  return <Onboarding />;
}

function AutoClaimCode() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    // Try to claim any pending access code in the session (legacy flow)
    fetch("/api/claim-code", {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }, [user?.id]);

  return null;
}

function Router() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <Switch>
      <Route path="/">
        {user ? <Redirect to="/ladder" /> : <Landing />}
      </Route>

      <Route path="/onboarding">
        <OnboardingRoute />
      </Route>

      <Route path="/ladder">
        <ProtectedRoute component={Ladder} />
      </Route>
      <Route path="/matches">
        <ProtectedRoute component={Matches} />
      </Route>
      <Route path="/schedule">
        <ProtectedRoute component={Schedule} />
      </Route>
      <Route path="/profile">
        <ProtectedRoute component={Profile} />
      </Route>
      <Route path="/messages">
        <ProtectedRoute component={Messages} />
      </Route>

      {/* Admin Routes */}
      <Route path="/admin">
        <AdminRoute component={AdminDashboard} />
      </Route>
      <Route path="/admin/matches">
        <AdminRoute component={AdminMatches} />
      </Route>
      <Route path="/admin/messages">
        <AdminRoute component={AdminMessages} />
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <AutoClaimCode />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
