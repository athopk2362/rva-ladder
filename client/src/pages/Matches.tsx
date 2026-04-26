import { useState, useEffect } from "react";
import { useMatches, useAcceptMatch, useRejectMatch, useRescheduleMatch } from "@/hooks/use-matches";
import { useAuth } from "@/hooks/use-auth";
import { useAvailability } from "@/hooks/use-availability";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ReportScoreModal } from "@/components/ReportScoreModal";
import { MatchWithPlayers } from "@shared/schema";
import { format, addDays, startOfDay, endOfDay } from "date-fns";
import { MapPin, CalendarClock, Trophy, Swords, Check, X, Clock, XCircle, Calendar, ChevronRight, CalendarX, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const LOCATIONS = [
  { value: "Byrd", label: "Byrd Park", description: "Byrd Park Tennis Courts" },
  { value: "Battery", label: "Battery Park", description: "Battery Park" },
  { value: "Other", label: "Other", description: "Player-arranged location" },
];

function getNextSevenDays(): Date[] {
  const days: Date[] = [];
  for (let i = 1; i <= 7; i++) {
    days.push(startOfDay(addDays(new Date(), i)));
  }
  return days;
}

// ─── Respond Modal (Accept / Reject / Propose New Date) ─────────────────────

function RespondModal({ match, onClose }: { match: MatchWithPlayers; onClose: () => void }) {
  const acceptMatch = useAcceptMatch();
  const rejectMatch = useRejectMatch();
  const rescheduleMatch = useRescheduleMatch();
  const isActionPending = acceptMatch.isPending || rejectMatch.isPending || rescheduleMatch.isPending;

  const [view, setView] = useState<"respond" | "propose">("respond");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");

  const nextWeekDays = getNextSevenDays();
  const nextWeekStart = addDays(startOfDay(new Date()), 1);
  const nextWeekEnd = addDays(startOfDay(new Date()), 7);

  const { data: opponentAvailability, isLoading: availLoading } = useAvailability({
    userId: match.player1Id,
    startDate: nextWeekStart.toISOString(),
    endDate: endOfDay(nextWeekEnd).toISOString(),
  });

  const opponentAvailableDates = new Set(
    (opponentAvailability || []).map((a: any) => a.date)
  );

  const availableDays = nextWeekDays.filter(day =>
    opponentAvailableDates.has(format(day, "yyyy-MM-dd"))
  );

  async function handleAccept() {
    await acceptMatch.mutateAsync(match.id);
    onClose();
  }

  async function handleReject() {
    await rejectMatch.mutateAsync(match.id);
    onClose();
  }

  async function handlePropose() {
    if (!selectedDate || !location) return;
    await rescheduleMatch.mutateAsync({
      id: match.id,
      date: selectedDate.toISOString(),
      location,
      notes: notes || undefined,
    });
    onClose();
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Swords className="h-5 w-5 text-accent" />
            {view === "respond"
              ? `Challenge from ${match.player1.firstName} ${match.player1.lastName}`
              : `Propose New Date to ${match.player1.firstName}`}
          </DialogTitle>
          <DialogDescription>
            {view === "respond"
              ? `${format(new Date(match.date), "EEEE, MMMM d, yyyy")} · ${match.location || "TBD"}`
              : "Pick a new date and location, then send it back."}
          </DialogDescription>
        </DialogHeader>

        {view === "respond" ? (
          <div className="space-y-3 pt-2">
            <Button
              className="w-full bg-green-500 hover:bg-green-600 text-white font-semibold h-12 rounded-xl text-base"
              onClick={handleAccept}
              disabled={isActionPending}
            >
              <Check className="h-5 w-5 mr-2" />
              Accept Challenge
            </Button>
            <Button
              variant="outline"
              className="w-full font-semibold h-12 rounded-xl border-primary/30 text-primary hover:bg-primary/5 text-base"
              onClick={() => setView("propose")}
              disabled={isActionPending}
            >
              <Calendar className="h-5 w-5 mr-2" />
              Propose New Date
            </Button>
            <Button
              variant="outline"
              className="w-full font-semibold h-12 rounded-xl border-red-200 text-red-600 hover:bg-red-50 text-base"
              onClick={handleReject}
              disabled={isActionPending}
            >
              <X className="h-5 w-5 mr-2" />
              Reject Challenge
            </Button>
          </div>
        ) : (
          <div className="space-y-5 pt-2">
            {/* Back button */}
            <Button variant="ghost" size="sm" className="text-muted-foreground -ml-2" onClick={() => setView("respond")}>
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Button>

            {/* Date Selection */}
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Calendar className="h-4 w-4" /> Proposed Date
              </label>
              {availLoading ? (
                <p className="text-sm text-muted-foreground py-2">Checking availability...</p>
              ) : availableDays.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                  <CalendarX className="h-4 w-4 shrink-0" />
                  <span>{match.player1.firstName} hasn't marked availability in the next 7 days. Choose any date below.</span>
                </div>
              ) : null}
              <div className="grid grid-cols-4 gap-2">
                {(availableDays.length > 0 ? availableDays : nextWeekDays).map((day) => {
                  const isSelected = selectedDate?.toDateString() === day.toDateString();
                  return (
                    <button
                      key={day.toISOString()}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={cn(
                        "flex flex-col items-center p-2 rounded-xl border-2 text-center transition-all cursor-pointer",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground shadow-md"
                          : "border-border bg-background hover:border-primary/40 hover:bg-primary/5"
                      )}
                    >
                      <span className={cn("text-xs font-medium", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                        {format(day, "EEE")}
                      </span>
                      <span className="text-lg font-bold leading-tight">{format(day, "d")}</span>
                      <span className={cn("text-xs", isSelected ? "text-primary-foreground/70" : "text-muted-foreground")}>
                        {format(day, "MMM")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location */}
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> Location
              </label>
              <Select onValueChange={setLocation} value={location}>
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Select a location..." />
                </SelectTrigger>
                <SelectContent>
                  {LOCATIONS.map((loc) => (
                    <SelectItem key={loc.value} value={loc.value}>
                      <div className="flex flex-col">
                        <span className="font-medium">{loc.label}</span>
                        <span className="text-xs text-muted-foreground">{loc.description}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Message (Optional)</label>
              <Textarea
                placeholder="e.g. 'Can we do 6pm instead?'"
                className="resize-none"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Summary */}
            {selectedDate && location && (
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 text-sm">
                <p className="font-medium text-primary">Counter-Proposal</p>
                <p className="text-muted-foreground mt-1">
                  {format(selectedDate, "EEEE, MMMM d")} · {location === "Other" ? "TBD Location" : location + " Park"}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-1">
              <Button variant="outline" onClick={() => setView("respond")}>Cancel</Button>
              <Button
                onClick={handlePropose}
                disabled={!selectedDate || !location || rescheduleMatch.isPending}
                className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1"
              >
                {rescheduleMatch.isPending ? "Sending..." : "Send Counter-Proposal"}
                {!rescheduleMatch.isPending && <ChevronRight className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Matches Page ────────────────────────────────────────────────────────

export default function Matches() {
  const { user } = useAuth();
  const { data: matches, isLoading } = useMatches({ userId: user?.id });
  const [respondingTo, setRespondingTo] = useState<MatchWithPlayers | null>(null);

  // Auto-open respond modal when navigated with ?respond=<matchId>
  useEffect(() => {
    function checkRespondParam() {
      if (!matches) return;
      const params = new URLSearchParams(window.location.search);
      const respondId = params.get("respond");
      if (!respondId) return;
      const match = (matches as MatchWithPlayers[]).find(m => m.id === parseInt(respondId));
      if (match && match.status === "pending" && match.player2Id === user?.id) {
        setRespondingTo(match);
      }
      // Clean up the URL param
      window.history.replaceState({}, "", window.location.pathname);
    }
    checkRespondParam();
    // Also listen for pushState/replaceState navigations (e.g. from notification bell)
    window.addEventListener("popstate", checkRespondParam);
    // Custom event for in-app navigation that doesn't trigger popstate
    window.addEventListener("respond-to-match", checkRespondParam);
    return () => {
      window.removeEventListener("popstate", checkRespondParam);
      window.removeEventListener("respond-to-match", checkRespondParam);
    };
  }, [matches, user?.id]);

  if (isLoading) return <div>Loading matches...</div>;

  const incoming  = (matches || []).filter((m: MatchWithPlayers) => m.status === "pending"   && m.player2Id === user?.id);
  const sent      = (matches || []).filter((m: MatchWithPlayers) => m.status === "pending"   && m.player1Id === user?.id);
  const rejected  = (matches || []).filter((m: MatchWithPlayers) => m.status === "cancelled" && m.player1Id === user?.id);
  const scheduled = (matches || []).filter((m: MatchWithPlayers) => m.status === "scheduled");
  const completed = (matches || []).filter((m: MatchWithPlayers) => m.status === "completed");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-display font-bold mb-2">My Matches</h1>
        <p className="text-muted-foreground">Track your challenges, scheduled games, and history.</p>
      </div>

      {/* Incoming Challenges */}
      {incoming.length > 0 && (
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Swords className="h-5 w-5 text-accent" />
            Incoming Challenges
            <span className="ml-1 inline-flex items-center justify-center bg-accent text-accent-foreground text-xs font-bold rounded-full w-5 h-5">
              {incoming.length}
            </span>
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {incoming.map((match: MatchWithPlayers) => (
              <Card key={match.id} className="border-accent/40 shadow-md">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">
                      <span className="text-accent">{match.player1.firstName} {match.player1.lastName}</span>
                      <span className="text-muted-foreground font-normal"> challenged you</span>
                    </p>
                    <Badge className="bg-amber-100 text-amber-700 border-amber-200">Pending</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span className="font-medium text-primary">{format(new Date(match.date), "MMM d, yyyy")}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{match.location || "TBD"}</span>
                  </div>
                  {match.notes && <p className="text-sm text-muted-foreground italic">"{match.notes}"</p>}
                  <Button
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 mt-1"
                    onClick={() => setRespondingTo(match)}
                  >
                    Respond to Challenge
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Sent / Awaiting Response */}
      {sent.length > 0 && (
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Clock className="h-5 w-5 text-orange-400" />
            Awaiting Response
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {sent.map((match: MatchWithPlayers) => (
              <Card key={match.id} className="border-orange-200">
                <CardContent className="p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">
                      vs <span className="text-primary">{(match.player1Id === user?.id ? match.player2 : match.player1).firstName} {(match.player1Id === user?.id ? match.player2 : match.player1).lastName}</span>
                    </p>
                    <Badge className="bg-orange-100 text-orange-700 border-orange-200">Challenge Sent</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span className="font-medium text-primary">{format(new Date(match.date), "MMM d, yyyy")}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{match.location || "TBD"}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Rejected Challenges (my sent challenges that were declined) */}
      {rejected.length > 0 && (
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <XCircle className="h-5 w-5 text-red-400" />
            Rejected Challenges
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {rejected.map((match: MatchWithPlayers) => (
              <Card key={match.id} className="border-red-100 opacity-75">
                <CardContent className="p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">
                      vs <span className="text-muted-foreground">{match.player2.firstName} {match.player2.lastName}</span>
                    </p>
                    <Badge className="bg-red-100 text-red-600 border-red-200">Rejected</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span>{format(new Date(match.date), "MMM d, yyyy")}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{match.location || "TBD"}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Scheduled Matches */}
      <section>
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-accent" />
          Scheduled Matches
        </h2>
        {scheduled.length === 0 ? (
          <EmptyState message="No upcoming matches scheduled." />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {scheduled.map((match: MatchWithPlayers) => (
              <MatchCard key={match.id} match={match} variant="scheduled" />
            ))}
          </div>
        )}
      </section>

      {/* Match History */}
      <section>
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Trophy className="h-5 w-5 text-primary" />
          Match History
        </h2>
        {completed.length === 0 ? (
          <EmptyState message="No completed matches yet." />
        ) : (
          <div className="grid gap-4">
            {completed.map((match: MatchWithPlayers) => (
              <MatchCard key={match.id} match={match} variant="completed" />
            ))}
          </div>
        )}
      </section>

      {respondingTo && (
        <RespondModal match={respondingTo} onClose={() => setRespondingTo(null)} />
      )}
    </div>
  );
}

// ─── Match Card ───────────────────────────────────────────────────────────────

/** Format a match score as a compact string like "6-0, 6-3" or "6-3, 4-6, [10-8]" */
function formatScore(score: any, viewAsPlayer1: boolean): string {
  if (!score?.sets?.length) return "";
  return score.sets.map((set: any, i: number) => {
    const a = viewAsPlayer1 ? set.p1 : set.p2;
    const b = viewAsPlayer1 ? set.p2 : set.p1;
    // Match tiebreaker (3rd set) — show the tiebreak points
    if (set.tiebreak && score.sets.length === 3 && i === 2) {
      const tbA = viewAsPlayer1 ? set.tiebreak.p1 : set.tiebreak.p2;
      const tbB = viewAsPlayer1 ? set.tiebreak.p2 : set.tiebreak.p1;
      return `[${tbA}-${tbB}]`;
    }
    return `${a}-${b}`;
  }).join(", ");
}


function MatchCard({ match, variant }: { match: MatchWithPlayers; variant: "scheduled" | "completed" }) {
  const { user } = useAuth();
  const isPlayer1 = match.player1Id === user?.id;
  const opponent = isPlayer1 ? match.player2 : match.player1;
  const didIWin = match.winnerId === user?.id;

  return (
    <Card className={cn(
      "hover:shadow-md transition-shadow duration-200",
      variant === "scheduled" && "border-red-200",
    )}>
      <CardContent className="p-6">
        <div className="flex justify-between items-start mb-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-semibold text-primary">{format(new Date(match.date), "MMM d, yyyy")}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" />{match.location || "TBD"}
            </span>
          </div>
          {variant === "scheduled" && (
            <Badge className="bg-red-100 text-red-700 border-red-200">Match Scheduled</Badge>
          )}
          {variant === "completed" && (
            <Badge variant={didIWin ? "default" : "secondary"} className={didIWin ? "bg-green-600 hover:bg-green-700" : ""}>
              {didIWin ? "Victory" : "Defeat"}
            </Badge>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <p className="font-display font-bold text-lg">
              {isPlayer1 ? "You" : opponent.firstName}
              <span className="text-muted-foreground font-light text-sm px-2">vs</span>
              {isPlayer1 ? opponent.firstName : "You"}
            </p>
            {variant === "completed" && match.score && (
              <p className="text-lg font-mono font-semibold tracking-wide">
                {formatScore(match.score, isPlayer1)}
              </p>
            )}
          </div>
          {variant === "scheduled" && <ReportScoreModal match={match} />}
        </div>

        {match.notes && (
          <div className="mt-4 pt-4 border-t text-sm text-muted-foreground italic">
            "{match.notes}"
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="p-8 border-2 border-dashed rounded-xl text-center text-muted-foreground bg-muted/30">
      {message}
    </div>
  );
}
