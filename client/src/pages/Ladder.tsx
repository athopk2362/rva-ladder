import { useRef, useEffect, useCallback } from "react";
import { useLadder } from "@/hooks/use-ladder";
import { useAuth } from "@/hooks/use-auth";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ChallengeModal } from "@/components/ChallengeModal";
import { UserWithProfile } from "@shared/schema";
import { Trophy, Shield, HelpCircle } from "lucide-react";
import { motion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export default function Ladder() {
  const { data: ladder, isLoading } = useLadder();
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const myRowRef = useRef<HTMLTableRowElement>(null);
  const hasScrolled = useRef(false);

  const myEntry = ladder?.find((p: UserWithProfile) => p.id === user?.id);
  const userRank = myEntry?.profile?.rank ?? null;

  // Auto-scroll to center the logged-in player's row
  const scrollToMe = useCallback(() => {
    if (!myRowRef.current || !scrollRef.current || hasScrolled.current) return;
    hasScrolled.current = true;
    const container = scrollRef.current;
    const row = myRowRef.current;
    const rowTop = row.offsetTop;
    const rowHeight = row.offsetHeight;
    const containerHeight = container.clientHeight;
    container.scrollTop = rowTop - containerHeight / 2 + rowHeight / 2;
  }, []);

  useEffect(() => {
    if (ladder && ladder.length > 0) {
      // Small delay to let rows render
      requestAnimationFrame(scrollToMe);
    }
  }, [ladder, scrollToMe]);

  function canChallenge(targetRank: number): boolean {
    if (!userRank || !targetRank) return false;
    const diff = userRank - targetRank;
    return (diff >= 1 && diff <= 2) || diff === -1;
  }

  function challengeLabel(targetRank: number): string | null {
    if (!userRank) return null;
    const diff = userRank - targetRank;
    if (diff === 1) return "1 above";
    if (diff === 2) return "2 above";
    if (diff === -1) return "1 below";
    return null;
  }

  if (isLoading) return <LadderSkeleton />;

  return (
    <TooltipProvider>
      <div className="flex flex-col h-[calc(100vh-4rem)] lg:h-screen overflow-hidden">
        {/* ── Sticky header section ── */}
        <div className="flex-shrink-0 px-4 md:px-8 lg:px-12 pt-4 md:pt-8 lg:pt-12 pb-0 bg-secondary/30">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <div>
              <h1 className="text-4xl font-display font-bold text-primary">Spring 2026</h1>
              <p className="text-muted-foreground mt-1">Richmond, VA · {ladder?.length ?? 0} Players</p>
            </div>

            <div className="flex gap-3 flex-wrap">
              {userRank && (
                <Card className="bg-primary text-primary-foreground border-none shadow-xl">
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="bg-white/10 p-3 rounded-full">
                      <Trophy className="h-6 w-6 text-accent" />
                    </div>
                    <div>
                      <p className="text-xs font-medium opacity-80 uppercase tracking-wider">Your Rank</p>
                      <p className="text-3xl font-display font-bold">#{userRank}</p>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Card className="border-border bg-white/70 cursor-help">
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="bg-accent/10 p-2 rounded-full">
                        <HelpCircle className="h-5 w-5 text-primary" />
                      </div>
                      <div className="text-sm">
                        <p className="font-semibold text-foreground">Challenge Rules</p>
                        <p className="text-muted-foreground text-xs">±2 above · 1 below</p>
                      </div>
                    </CardContent>
                  </Card>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-sm" side="bottom">
                  <p className="font-semibold mb-1">Challenge Range</p>
                  <ul className="space-y-1 text-xs">
                    <li>• Challenge up to <strong>2 positions above</strong> you on the ladder</li>
                    <li>• Challenge up to <strong>1 position below</strong> you (free game if you win)</li>
                    <li>• Win above = take their spot, they drop one</li>
                    <li>• Win below = no change. Lose below = you swap</li>
                  </ul>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Table column header — pinned */}
          <Card className="border-none shadow-lg overflow-hidden bg-white/50 backdrop-blur-sm rounded-b-none">
            <Table>
              <TableHeader className="bg-secondary/60">
                <TableRow>
                  <TableHead className="w-16 text-center font-bold">#</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead className="hidden sm:table-cell text-center">Court</TableHead>
                  <TableHead className="hidden sm:table-cell text-center">Match</TableHead>
                  <TableHead className="text-right pr-4">Action</TableHead>
                </TableRow>
              </TableHeader>
            </Table>
          </Card>
        </div>

        {/* ── Scrollable player list ── */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 md:px-8 lg:px-12 pb-4">
          <Card className="border-none shadow-lg overflow-hidden bg-white/50 backdrop-blur-sm rounded-t-none -mt-px">
            <Table>
              <TableBody>
                {ladder?.map((player: UserWithProfile, index: number) => {
                  const rank = player.profile?.rank ?? index + 1;
                  const isMe = player.id === user?.id;
                  const isUnclaimed = !!player.isUnclaimed;
                  const challengeable = !isMe && !isUnclaimed && canChallenge(rank);
                  const challengePos = challengeLabel(rank);

                  return (
                    <motion.tr
                      key={player.id}
                      ref={isMe ? myRowRef : undefined}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.5) }}
                      className={`group transition-colors hover:bg-white/70 ${isMe ? "bg-accent/10 hover:bg-accent/20" : ""} ${isUnclaimed ? "opacity-60" : ""}`}
                    >
                      {/* Rank */}
                      <TableCell className="text-center font-display font-bold text-lg py-3 w-16">
                        {rank <= 3 && !isUnclaimed ? (
                          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold ${
                            rank === 1 ? "bg-yellow-400 text-yellow-900" :
                            rank === 2 ? "bg-slate-300 text-slate-700" :
                            "bg-amber-600 text-amber-100"
                          }`}>
                            {rank}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{rank}</span>
                        )}
                      </TableCell>

                      {/* Player */}
                      <TableCell className="py-3">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 border-2 border-white shadow-sm">
                            <AvatarImage src={player.profileImageUrl || undefined} />
                            <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">
                              {isUnclaimed ? "?" : `${player.firstName?.[0] ?? ""}${player.lastName?.[0] ?? ""}`}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className={`font-semibold text-sm ${isUnclaimed ? "text-muted-foreground italic" : "text-foreground"}`}>
                              {isUnclaimed ? (player.firstName || `Player ${rank}`) : `${player.firstName ?? ""} ${player.lastName ?? ""}`}
                              {isMe && (
                                <Badge variant="secondary" className="ml-2 text-xs py-0">You</Badge>
                              )}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      {/* Preferred Court */}
                      <TableCell className="hidden sm:table-cell text-center">
                        {player.profile?.preferredCourt && (
                          <Badge variant="outline" className="text-xs">
                            {player.profile.preferredCourt === "Other" && player.profile.preferredCourtOther
                              ? player.profile.preferredCourtOther
                              : player.profile.preferredCourt}
                          </Badge>
                        )}
                      </TableCell>

                      {/* Preferred Match */}
                      <TableCell className="hidden sm:table-cell text-center">
                        {player.profile?.matchPreference && (
                          <Badge variant="outline" className="text-xs">
                            {player.profile.matchPreference === "pro_set" ? "Pro Set" : "Two Sets"}
                          </Badge>
                        )}
                      </TableCell>

                      {/* Action */}
                      <TableCell className="text-right pr-4 py-3">
                        {isMe ? (
                          <div className="flex items-center justify-end gap-1">
                            <Shield className="h-4 w-4 text-primary/30" />
                            <span className="text-xs text-muted-foreground italic">Your rank</span>
                          </div>
                        ) : isUnclaimed ? (
                          <span className="text-xs text-muted-foreground/50 italic">Unclaimed</span>
                        ) : challengeable ? (
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-xs text-muted-foreground hidden md:block">{challengePos}</span>
                            <ChallengeModal opponent={player} />
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground/40">Out of range</span>
                        )}
                      </TableCell>
                    </motion.tr>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <div className="text-center text-xs text-muted-foreground py-4">
            Challenge anyone up to 2 positions above you or 1 below. Matches must be played within one week of a challenge.
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

function LadderSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-12 w-64 bg-muted rounded-xl animate-pulse" />
      <div className="space-y-1">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="h-14 w-full bg-muted/40 rounded-lg animate-pulse" style={{ opacity: 1 - i * 0.06 }} />
        ))}
      </div>
    </div>
  );
}
