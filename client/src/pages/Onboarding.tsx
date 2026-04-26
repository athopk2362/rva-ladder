import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRight, Lock, Loader2, Trophy, LogOut } from "lucide-react";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useQueryClient } from "@tanstack/react-query";

export default function Onboarding() {
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();

  async function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/claim-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
        credentials: "include",
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast({
          title: "Welcome to the ladder!",
          description: "Your account is now linked to a ladder position.",
        });
        // Invalidate onboarding status and ladder so UI updates
        await queryClient.invalidateQueries({ queryKey: ["/api/onboarding/status"] });
        await queryClient.invalidateQueries({ queryKey: ["/api/profiles"] });
        // Redirect to ladder
        window.location.href = "/ladder";
      } else {
        toast({
          title: "Invalid Code",
          description: data.message || "That code doesn't work. Double-check with your league administrator.",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary/30 p-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <div className="bg-white rounded-2xl shadow-xl p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="bg-accent/10 p-4 rounded-full">
              <Trophy className="h-10 w-10 text-primary" />
            </div>
            <h1 className="font-display text-3xl font-bold text-primary">
              Claim Your Spot
            </h1>
            <p className="text-muted-foreground text-sm">
              Welcome{user?.firstName ? `, ${user.firstName}` : ""}! Enter your personal access code to link your account to a ladder position.
            </p>
          </div>

          <form onSubmit={handleClaim} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                data-testid="input-claim-code"
                type="text"
                placeholder="Enter your access code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="pl-10 h-12 text-center tracking-widest font-mono uppercase"
                disabled={isSubmitting}
                autoFocus
              />
            </div>

            <Button
              data-testid="button-claim-code"
              type="submit"
              size="lg"
              className="w-full h-12 text-lg font-semibold bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/20"
              disabled={isSubmitting || !code.trim()}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Claiming...
                </>
              ) : (
                <>
                  Claim My Spot
                  <ArrowRight className="ml-2 h-5 w-5" />
                </>
              )}
            </Button>
          </form>

          <div className="text-center text-xs text-muted-foreground space-y-2">
            <p>Don't have a code? Ask the league admin for one.</p>
          </div>

          <div className="pt-2 border-t border-muted">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-muted-foreground"
              onClick={() => logout()}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
