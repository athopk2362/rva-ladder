import { useState, useCallback, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLadder } from "@/hooks/use-ladder";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import type { UserWithProfile } from "@shared/schema";
import { Trophy, Info, AlertTriangle, Loader2 } from "lucide-react";

// ─── Scoring helpers (mirrored from ReportScoreModal) ───────────────────────

function isValidSet(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === 7) return lo === 5 || lo === 6;
  if (hi === 6) return lo <= 4;
  return false;
}
function hasSetWinner(a: number, b: number): "p1" | "p2" | null {
  if (!isValidSet(a, b)) return null;
  if (a > b) return "p1";
  if (b > a) return "p2";
  return null;
}
function isTiebreakSet(a: number, b: number): boolean {
  return (a === 7 && b === 6) || (a === 6 && b === 7);
}
function isValidMatchTiebreak(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi < 10) return false;
  if (hi === 10) return lo <= 8;
  return hi - lo === 2;
}
function isValidProSet(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === 8) return lo <= 6 || lo === 8;
  return false;
}
function isProSetTiebreak(a: number, b: number): boolean {
  return a === 8 && b === 8;
}
function isValidProSetTiebreak(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi < 7) return false;
  if (hi === 7) return lo <= 5;
  return hi - lo === 2;
}

function ScoreInput({
  value,
  onChange,
  max = 7,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  max?: number;
  className?: string;
}) {
  return (
    <Input
      type="number"
      min={0}
      max={max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`text-center text-lg font-bold h-11 w-16 ${className}`}
    />
  );
}

// ─── Mutation hook ──────────────────────────────────────────────────────────

interface RecordMatchPayload {
  player1Ref: string;
  player2Ref: string;
  date: string;
  location?: string | null;
  status: "completed" | "forfeit";
  winnerSide: "p1" | "p2";
  score: any;
  notes?: string | null;
}

function useAdminRecordMatch() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: RecordMatchPayload) => {
      const res = await fetch("/api/admin/matches/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to record match");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/matches"] });
      queryClient.invalidateQueries({ queryKey: [api.matches.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.ladder.list.path] });
      toast({ title: "Match Recorded", description: "Result saved and ladder updated." });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });
}

// ─── Component ──────────────────────────────────────────────────────────────

interface AdminRecordMatchModalProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

type MatchOutcome = "completed" | "retired" | "default";

function ladderRef(player: UserWithProfile): string {
  // `getLadder()` returns either a real user id or a synthetic
  // `unclaimed-<profileId>` id for fully-unclaimed slots. Either way, the
  // string stored on `id` is what the backend expects as a ref.
  return player.id;
}

function playerLabel(player: UserWithProfile): string {
  const rank = player.profile?.rank;
  const first = player.firstName ?? "";
  const last = player.lastName ?? "";
  const name = [first, last].filter(Boolean).join(" ").trim() || `Player ${rank ?? "?"}`;
  const suffix = (player as any).isUnclaimed ? " (unclaimed)" : "";
  return `#${rank ?? "?"} — ${name}${suffix}`;
}

export function AdminRecordMatchModal({ open, onOpenChange }: AdminRecordMatchModalProps) {
  const { data: ladder, isLoading: ladderLoading } = useLadder();
  const recordMatch = useAdminRecordMatch();

  // Player selection
  const [p1Ref, setP1Ref] = useState<string>("");
  const [p2Ref, setP2Ref] = useState<string>("");

  // Match metadata
  const [date, setDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [location, setLocation] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // Score form state (mirrors ReportScoreModal)
  const [format, setFormat] = useState<"pro_set" | "two_set">("two_set");
  const [outcome, setOutcome] = useState<MatchOutcome>("completed");
  const [incompletePlayer, setIncompletePlayer] = useState<"p1" | "p2" | null>(null);

  // Pro set
  const [proP1, setProP1] = useState("");
  const [proP2, setProP2] = useState("");
  const [proTbP1, setProTbP1] = useState("");
  const [proTbP2, setProTbP2] = useState("");

  // Two-set
  const [s1p1, setS1p1] = useState("");
  const [s1p2, setS1p2] = useState("");
  const [s2p1, setS2p1] = useState("");
  const [s2p2, setS2p2] = useState("");
  const [tb1p1, setTb1p1] = useState("");
  const [tb1p2, setTb1p2] = useState("");
  const [tb2p1, setTb2p1] = useState("");
  const [tb2p2, setTb2p2] = useState("");
  const [mtbP1, setMtbP1] = useState("");
  const [mtbP2, setMtbP2] = useState("");

  const resetForm = useCallback(() => {
    setP1Ref("");
    setP2Ref("");
    setDate(new Date().toISOString().split("T")[0]);
    setLocation("");
    setNotes("");
    setFormat("two_set");
    setOutcome("completed");
    setIncompletePlayer(null);
    setProP1(""); setProP2("");
    setProTbP1(""); setProTbP2("");
    setS1p1(""); setS1p2(""); setS2p1(""); setS2p2("");
    setTb1p1(""); setTb1p2(""); setTb2p1(""); setTb2p2("");
    setMtbP1(""); setMtbP2("");
  }, []);

  // Resolved player objects
  const p1 = useMemo(() => ladder?.find((p: UserWithProfile) => ladderRef(p) === p1Ref), [ladder, p1Ref]);
  const p2 = useMemo(() => ladder?.find((p: UserWithProfile) => ladderRef(p) === p2Ref), [ladder, p2Ref]);

  const p1Name = p1?.firstName ?? "Player 1";
  const p2Name = p2?.firstName ?? "Player 2";

  // Rank-range validation
  const rankDiff = useMemo(() => {
    if (!p1?.profile?.rank || !p2?.profile?.rank) return null;
    return Math.abs(p1.profile.rank - p2.profile.rank);
  }, [p1, p2]);
  const rankRangeOk = rankDiff !== null && rankDiff >= 1 && rankDiff <= 2;

  // Score validation
  const n = (v: string) => v === "" ? NaN : Number(v);
  const proIsTiebreak = isProSetTiebreak(n(proP1), n(proP2));
  const proTbValid = isValidProSetTiebreak(n(proTbP1), n(proTbP2));
  const proCleanWin = isValidProSet(n(proP1), n(proP2)) && !proIsTiebreak;
  const proValid = proCleanWin || (proIsTiebreak && proTbValid);

  const set1Winner = hasSetWinner(n(s1p1), n(s1p2));
  const set2Winner = hasSetWinner(n(s2p1), n(s2p2));
  const set1IsTB = isTiebreakSet(n(s1p1), n(s1p2));
  const set2IsTB = isTiebreakSet(n(s2p1), n(s2p2));
  const setsSplit = set1Winner && set2Winner && set1Winner !== set2Winner;
  const straightSets = set1Winner && set2Winner && set1Winner === set2Winner;
  const mtbValid = isValidMatchTiebreak(n(mtbP1), n(mtbP2));

  function derivedWinnerSide(): "p1" | "p2" | null {
    if (outcome === "retired" || outcome === "default") {
      if (incompletePlayer === "p1") return "p2";
      if (incompletePlayer === "p2") return "p1";
      return null;
    }
    if (format === "pro_set") {
      if (!proValid) return null;
      if (proIsTiebreak) return n(proTbP1) > n(proTbP2) ? "p1" : "p2";
      return n(proP1) > n(proP2) ? "p1" : "p2";
    }
    if (straightSets) return set1Winner as "p1" | "p2";
    if (setsSplit && mtbValid) return n(mtbP1) > n(mtbP2) ? "p1" : "p2";
    return null;
  }
  const winnerSide = derivedWinnerSide();
  const winnerName = winnerSide === "p1" ? p1Name : winnerSide === "p2" ? p2Name : null;

  const canSubmit = (() => {
    if (recordMatch.isPending) return false;
    if (!p1Ref || !p2Ref || p1Ref === p2Ref) return false;
    if (!rankRangeOk) return false;
    if (!date) return false;
    if (!winnerSide) return false;
    if (outcome === "retired" || outcome === "default") return !!incompletePlayer;
    if (format === "pro_set") return proValid;
    if (straightSets) return true;
    if (setsSplit && mtbValid) return true;
    return false;
  })();

  async function handleSubmit() {
    if (!winnerSide) return;

    let score: any;
    if (format === "pro_set") {
      const proSet: any = { p1: n(proP1), p2: n(proP2) };
      if (proIsTiebreak && proTbValid) {
        proSet.tiebreak = { p1: n(proTbP1), p2: n(proTbP2) };
      }
      score = { format: "pro_set", outcome, sets: [proSet] };
    } else {
      const sets: any[] = [
        { p1: n(s1p1), p2: n(s1p2) },
        { p1: n(s2p1), p2: n(s2p2) },
      ];
      if (set1IsTB && tb1p1 !== "" && tb1p2 !== "") {
        sets[0].tiebreak = { p1: n(tb1p1), p2: n(tb1p2) };
      }
      if (set2IsTB && tb2p1 !== "" && tb2p2 !== "") {
        sets[1].tiebreak = { p1: n(tb2p1), p2: n(tb2p2) };
      }
      score = { format: "two_set", outcome, sets };
      if (setsSplit && mtbValid) {
        sets.push({
          p1: n(mtbP1) > n(mtbP2) ? 1 : 0,
          p2: n(mtbP2) > n(mtbP1) ? 1 : 0,
          tiebreak: { p1: n(mtbP1), p2: n(mtbP2) },
        });
      }
    }
    if (outcome !== "completed" && incompletePlayer) {
      score.incompletePlayer = incompletePlayer;
    }

    await recordMatch.mutateAsync({
      player1Ref: p1Ref,
      player2Ref: p2Ref,
      date,
      location: location || null,
      status: outcome === "default" ? "forfeit" : "completed",
      winnerSide,
      score,
      notes: notes || null,
    });

    onOpenChange(false);
    resetForm();
  }

  const sortedLadder = useMemo(() => {
    if (!ladder) return [];
    return [...ladder].sort((a: UserWithProfile, b: UserWithProfile) => {
      const ra = a.profile?.rank ?? 9999;
      const rb = b.profile?.rank ?? 9999;
      return ra - rb;
    });
  }, [ladder]);

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) resetForm(); }}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Trophy className="h-5 w-5 text-accent" />
            Record Match Result
          </DialogTitle>
          <DialogDescription>
            Admin-only: record a completed match for any two players within challenge range
            (1–2 rank spots apart). Works for claimed and unclaimed positions.
          </DialogDescription>
        </DialogHeader>

        {/* Player selection */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Player 1 (Challenger)</label>
            <Select value={p1Ref} onValueChange={setP1Ref} disabled={ladderLoading}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder={ladderLoading ? "Loading…" : "Select player"} />
              </SelectTrigger>
              <SelectContent>
                {sortedLadder.map((player: UserWithProfile) => (
                  <SelectItem
                    key={ladderRef(player)}
                    value={ladderRef(player)}
                    disabled={ladderRef(player) === p2Ref}
                  >
                    {playerLabel(player)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Player 2 (Opponent)</label>
            <Select value={p2Ref} onValueChange={setP2Ref} disabled={ladderLoading}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder={ladderLoading ? "Loading…" : "Select player"} />
              </SelectTrigger>
              <SelectContent>
                {sortedLadder.map((player: UserWithProfile) => (
                  <SelectItem
                    key={ladderRef(player)}
                    value={ladderRef(player)}
                    disabled={ladderRef(player) === p1Ref}
                  >
                    {playerLabel(player)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Challenge range warning */}
        {p1 && p2 && !rankRangeOk && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2 text-xs text-red-700">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            Out of challenge range. Selected players are {rankDiff} ranks apart — a valid
            challenge is 1–2 ranks apart.
          </div>
        )}

        {/* Date / location */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Match Date</label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Location (optional)</label>
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Byrd Park"
              className="mt-1"
            />
          </div>
        </div>

        {/* Format */}
        <div className="flex gap-2 p-1 bg-muted rounded-xl">
          <button
            type="button"
            onClick={() => setFormat("pro_set")}
            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${format === "pro_set" ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Pro Set (8 games)
          </button>
          <button
            type="button"
            onClick={() => setFormat("two_set")}
            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${format === "two_set" ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Two Sets (Best of 3)
          </button>
        </div>

        {/* Outcome */}
        <div>
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Match Outcome</label>
          <div className="flex gap-2 mt-1">
            {(["completed", "retired", "default"] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => { setOutcome(o); if (o === "completed") setIncompletePlayer(null); }}
                className={`flex-1 py-2 px-2 rounded-lg text-xs font-medium border transition-all ${
                  outcome === o
                    ? o === "completed"
                      ? "bg-green-50 border-green-300 text-green-700"
                      : "bg-amber-50 border-amber-300 text-amber-700"
                    : "border-muted text-muted-foreground hover:border-foreground/20"
                }`}
              >
                {o === "completed" ? "Completed" : o === "retired" ? "Retired" : "Default"}
              </button>
            ))}
          </div>
        </div>

        {/* Retired / Default — who? */}
        {(outcome === "retired" || outcome === "default") && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-xs text-amber-700">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              {outcome === "retired"
                ? "Select the player who retired from the match."
                : "Select the player who defaulted (no-show / disqualified)."}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIncompletePlayer("p1")}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-all ${
                  incompletePlayer === "p1" ? "bg-red-50 border-red-300 text-red-700" : "border-muted text-muted-foreground"
                }`}
              >
                {p1Name}
              </button>
              <button
                type="button"
                onClick={() => setIncompletePlayer("p2")}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-all ${
                  incompletePlayer === "p2" ? "bg-red-50 border-red-300 text-red-700" : "border-muted text-muted-foreground"
                }`}
              >
                {p2Name}
              </button>
            </div>
          </div>
        )}

        {/* Score grid */}
        {format === "pro_set" ? (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex gap-2 text-xs text-blue-700">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
              First to 8 games wins. At 8-8, play a tiebreak.
            </div>

            {(() => {
              const showTB = proIsTiebreak && outcome !== "default";
              const cols = showTB ? "grid-cols-[1fr_80px_80px]" : "grid-cols-[1fr_80px]";
              return (
                <>
                  <div className={`grid gap-2 items-center ${cols}`}>
                    <div />
                    <div className="text-center text-xs font-semibold text-muted-foreground uppercase">Games</div>
                    {showTB && <div className="text-center text-xs font-semibold text-amber-600 uppercase">TB</div>}
                  </div>
                  <div className={`grid gap-2 items-center ${cols}`}>
                    <div className="font-semibold text-sm truncate">{p1Name}</div>
                    {outcome === "default" ? (
                      <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                    ) : (
                      <ScoreInput value={proP1} onChange={setProP1} max={8} />
                    )}
                    {showTB && <ScoreInput value={proTbP1} onChange={setProTbP1} max={99} className="border-amber-300" />}
                  </div>
                  <div className={`grid gap-2 items-center ${cols}`}>
                    <div className="font-semibold text-sm truncate">{p2Name}</div>
                    {outcome === "default" ? (
                      <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                    ) : (
                      <ScoreInput value={proP2} onChange={setProP2} max={8} />
                    )}
                    {showTB && <ScoreInput value={proTbP2} onChange={setProTbP2} max={99} className="border-amber-300" />}
                  </div>
                </>
              );
            })()}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex gap-2 text-xs text-blue-700">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
              Sets: 6 games to win (7 only at 7-6 tiebreak). At 1-1 sets, play a Match Tiebreaker to 10 (win by 2).
            </div>

            <div className={`grid gap-2 items-center ${setsSplit ? "grid-cols-[1fr_70px_70px_80px]" : "grid-cols-[1fr_70px_70px]"}`}>
              <div />
              <div className="text-center text-xs font-semibold text-muted-foreground uppercase">Set 1</div>
              <div className="text-center text-xs font-semibold text-muted-foreground uppercase">Set 2</div>
              {setsSplit && <div className="text-center text-xs font-semibold text-amber-600 uppercase">TB</div>}
            </div>

            <div className={`grid gap-2 items-center ${setsSplit ? "grid-cols-[1fr_70px_70px_80px]" : "grid-cols-[1fr_70px_70px]"}`}>
              <div className="font-semibold text-sm truncate">{p1Name}</div>
              {outcome === "default" ? (
                <>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                </>
              ) : (
                <>
                  <ScoreInput value={s1p1} onChange={setS1p1} max={7} />
                  <ScoreInput value={s2p1} onChange={setS2p1} max={7} />
                  {setsSplit && <ScoreInput value={mtbP1} onChange={setMtbP1} max={99} className="border-amber-300" />}
                </>
              )}
            </div>

            <div className={`grid gap-2 items-center ${setsSplit ? "grid-cols-[1fr_70px_70px_80px]" : "grid-cols-[1fr_70px_70px]"}`}>
              <div className="font-semibold text-sm truncate">{p2Name}</div>
              {outcome === "default" ? (
                <>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                </>
              ) : (
                <>
                  <ScoreInput value={s1p2} onChange={setS1p2} max={7} />
                  <ScoreInput value={s2p2} onChange={setS2p2} max={7} />
                  {setsSplit && <ScoreInput value={mtbP2} onChange={setMtbP2} max={99} className="border-amber-300" />}
                </>
              )}
            </div>

            {set1IsTB && outcome !== "default" && (
              <div className="pl-0 pt-1">
                <div className="text-xs text-muted-foreground mb-1">Set 1 tiebreak score <span className="text-muted-foreground/60">(optional)</span></div>
                <div className="flex items-center gap-2">
                  <span className="text-xs w-20 truncate">{p1Name}</span>
                  <ScoreInput value={tb1p1} onChange={setTb1p1} max={99} className="h-9 w-14 text-sm" />
                  <span className="text-xs text-muted-foreground">–</span>
                  <ScoreInput value={tb1p2} onChange={setTb1p2} max={99} className="h-9 w-14 text-sm" />
                  <span className="text-xs w-20 truncate">{p2Name}</span>
                </div>
              </div>
            )}
            {set2IsTB && outcome !== "default" && (
              <div className="pl-0 pt-1">
                <div className="text-xs text-muted-foreground mb-1">Set 2 tiebreak score <span className="text-muted-foreground/60">(optional)</span></div>
                <div className="flex items-center gap-2">
                  <span className="text-xs w-20 truncate">{p1Name}</span>
                  <ScoreInput value={tb2p1} onChange={setTb2p1} max={99} className="h-9 w-14 text-sm" />
                  <span className="text-xs text-muted-foreground">–</span>
                  <ScoreInput value={tb2p2} onChange={setTb2p2} max={99} className="h-9 w-14 text-sm" />
                  <span className="text-xs w-20 truncate">{p2Name}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Admin Notes (optional)</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Who reported this, any context, etc."
            rows={2}
            className="mt-1"
          />
        </div>

        {/* Winner preview */}
        {winnerName && (
          <div className="text-center text-sm font-semibold text-green-600 py-1">
            {winnerName} wins
            {outcome === "retired" && " (opponent retired)"}
            {outcome === "default" && " (opponent defaulted)"}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-1">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            {recordMatch.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Record Match"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
