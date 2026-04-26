import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRight, Trophy, Lock, CheckCircle2, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

export default function Landing() {
  const [code, setCode] = useState("");
  // Access code gate disabled — skip straight to login
  const [codeVerified, setCodeVerified] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [playerCount, setPlayerCount] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/stats/public")
      .then((res) => (res.ok ? res.json() : { playerCount: 0 }))
      .then((data: { playerCount?: number }) =>
        setPlayerCount(typeof data.playerCount === "number" ? data.playerCount : 0)
      )
      .catch(() => setPlayerCount(0));
  }, []);
  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;

    setIsVerifying(true);
    try {
      const res = await fetch("/api/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
        credentials: "include",
      });

      const data = await res.json();
      if (res.ok) {
        setCodeVerified(true);
        toast({ title: "Access Granted!", description: "You can now sign in.", });
      } else {
        toast({ title: "Invalid Code", description: data.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Something went wrong. Please try again.", variant: "destructive" });
    } finally {
      setIsVerifying(false);
    }
  }
async function handleAuth(mode: "login" | "register") {
  if (!username.trim() || !password.trim()) return;
  setIsAuthLoading(true);
  try {
    const res = await fetch(`/api/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok) {
      window.location.href = "/ladder";
    } else {
      toast({ title: "Error", description: data.message, variant: "destructive" });
    }
  } catch {
    toast({ title: "Error", description: "Something went wrong.", variant: "destructive" });
  } finally {
    setIsAuthLoading(false);
  }
}
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Left Panel: Hero */}
      <div className="relative overflow-hidden bg-primary text-primary-foreground flex flex-col justify-center p-8 lg:p-16">
        <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
          <div className="absolute right-0 top-0 w-96 h-96 bg-accent rounded-full blur-[100px] transform translate-x-1/2 -translate-y-1/2"></div>
          <div className="absolute left-0 bottom-0 w-64 h-64 bg-white rounded-full blur-[80px] transform -translate-x-1/2 translate-y-1/2"></div>
        </div>

        <div className="relative z-10 max-w-xl mx-auto lg:mx-0">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex items-center gap-3 mb-8"
          >
            <Trophy className="h-10 w-10 text-accent" />
            <span className="font-display font-bold text-3xl tracking-tight">RVA Tennis</span>
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="font-display text-5xl lg:text-7xl font-bold leading-tight mb-6"
          >
            Climb the <br/>
            <span className="text-accent">Ladder.</span>
          </motion.h1>
          
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="text-lg text-primary-foreground/80 mb-8 max-w-md font-light"
          >
            The premier tennis challenge ladder for Richmond, VA. Schedule matches, report scores, and prove your ranking on the court.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="grid grid-cols-2 gap-4 text-center text-primary-foreground/70 text-sm"
          >
            <div>
              <div className="text-3xl font-display font-bold text-accent">
                {playerCount ?? "—"}
              </div>
              <div>Players</div>
            </div>
            <div>
              <div className="text-3xl font-display font-bold text-accent">RVA</div>
              <div>Richmond, VA</div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Right Panel: Access Code + Login */}
      <div className="flex flex-col items-center justify-center p-8 bg-background">
        <div className="w-full max-w-sm space-y-8">
          <div className="text-center space-y-2">
            <h2 className="font-display text-3xl font-bold text-foreground">Welcome Back</h2>
            <p className="text-muted-foreground">
              Sign in to continue.
            </p>
          </div>

          <AnimatePresence mode="wait">
            {!codeVerified ? (
              <motion.div
                key="code-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      data-testid="input-access-code"
                      type="text"
                      placeholder="Enter access code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="pl-10 h-12 text-center tracking-widest font-mono uppercase"
                      disabled={isVerifying}
                    />
                  </div>
                  <Button
                    data-testid="button-verify-code"
                    type="submit"
                    size="lg"
                    className="w-full h-12 text-lg font-semibold bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/20"
                    disabled={isVerifying || !code.trim()}
                  >
                    {isVerifying ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      <>
                        Verify Code
                        <ArrowRight className="ml-2 h-5 w-5" />
                      </>
                    )}
                  </Button>
                </form>

                <p className="text-center text-sm text-muted-foreground">
                  Don't have a code? Ask the league admin for one.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="login-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Input
                      type="text"
                      placeholder="Username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="h-12"
                    />
                    <Input
                      type="password"
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12"
                    />
                  </div>
                  <Button
                    size="lg"
                    className="w-full h-12 text-lg font-semibold bg-primary text-white hover:bg-primary/90"
                    onClick={() => handleAuth("login")}
                    disabled={isAuthLoading}
                  >
                    {isAuthLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Sign In"}
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full h-12 text-lg font-semibold"
                    onClick={() => handleAuth("register")}
                    disabled={isAuthLoading}
                  >
                    Create Account
                  </Button>
                </div>

                <div className="relative my-2">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-muted" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-background px-2 text-muted-foreground">or</span>
                  </div>
                </div>

                <Button
                  size="lg"
                  variant="outline"
                  className="w-full h-12 text-base font-semibold"
                  onClick={() => { window.location.href = "/api/auth/google"; }}
                >
                  <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  Sign in with Google
                </Button>

                {/* Access code gate disabled — re-enable by setting codeVerified default to false */}
              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </div>
    </div>
  );
}
