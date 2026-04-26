import { useState, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateMatchScore } from "@/hooks/use-matches";
import { MatchWithPlayers } from "@shared/schema";
import { Trophy, Info, AlertTriangle } from "lucide-react";

// ─── Scoring helpers (UTR rules) ─────────────────────────────────────────────

/** Valid completed set: winner has 6 (loser 0-4) or 7 (loser 5 or 6) */
function isValidSet(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === 7) return lo === 5 || lo === 6;
  if (hi === 6) return lo <= 4;
  return false;
}

/** True when set has a clear winner */
function hasSetWinner(a: number, b: number): "p1" | "p2" | null {
  if (!isValidSet(a, b)) return null;
  if (a > b) return "p1";
  if (b > a) return "p2";
  return null;
}

/** True when a set went to a tiebreak (7-6) */
function isTiebreakSet(a: number, b: number): boolean {
  return (a === 7 && b === 6) || (a === 6 && b === 7);
}

/** Valid match tiebreaker: first to 10, win by 2 */
function isValidMatchTiebreak(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi < 10) return false;
  if (hi === 10) return lo <= 8;
  return hi - lo === 2; // e.g. 11-9, 12-10, etc.
}

/** Valid pro set: first to 8 games, win by 2; at 8-8 a tiebreak is played */
function isValidProSet(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === 8) return lo <= 6 || lo === 8; // 8-0 through 8-6 are clean wins, 8-8 needs tiebreak
  return false;
}

/** True when pro set is tied 8-8 (needs tiebreak) */
function isProSetTiebreak(a: number, b: number): boolean {
  return a === 8 && b === 8;
}

/** Valid pro set tiebreak: first to 7, win by 2 */
function isValidProSetTiebreak(a: number, b: number): boolean {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi < 7) return false;
  if (hi === 7) return lo <= 5;
  return hi - lo === 2; // e.g. 8-6, 9-7, etc.
}

// ─── Number input helper ─────────────────────────────────────────────────────

function ScoreInput({
  value,
  onChange,
  max = 7,
  testId,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  max?: number;
  testId?: string;
  className?: string;
}) {
  return (
    <Input
      data-testid={testId}
      type="number"
      min={0}
      max={max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`text-center text-lg font-bold h-11 w-16 ${className}`}
    />
  );
}

// ─── Component ───────────────────────────────────────────────────────────────

// ─── Component ────────────────────────────────────────────────────────────────

interface ReportScoreModalProps {
  match: MatchWithPlayers;
}

type MatchOutcome = "completed" | "retired" | "default";

export function ReportScoreModal({ match }: ReportScoreModalProps) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<"pro_set" | "two_set">("two_set");
  const [outcome, setOutcome] = useState<MatchOutcome>("completed");
  const [incompletePlayer, setIncompletePlayer] = useState<"p1" | "p2" | null>(null);
  const updateMatch = useUpdateMatchScore();

  // Pro set scores
  const [proP1, setProP1] = useState("");
  const [proP2, setProP2] = useState("");

  // Two-set scores
  const [s1p1, setS1p1] = useState("");
  const [s1p2, setS1p2] = useState("");
  const [s2p1, setS2p1] = useState("");
  const [s2p2, setS2p2] = useState("");

  // Set tiebreak scores (when 7-6)
  const [tb1p1, setTb1p1] = useState("");
  const [tb1p2, setTb1p2] = useState("");
  const [tb2p1, setTb2p1] = useState("");
  const [tb2p2, setTb2p2] = useState("");

  // Match tiebreaker (3rd set at 1-1)
  const [mtbP1, setMtbP1] = useState("");
  const [mtbP2, setMtbP2] = useState("");

  // Pro set tiebreak (at 8-8)
  const [proTbP1, setProTbP1] = useState("");
  const [proTbP2, setProTbP2] = useState("");

  const p1Name = match.player1.firstName;
  const p2Name = match.player2.firstName;

  const resetForm = useCallback(() => {
    setFormat("two_set");
    setOutcome("completed");
    setIncompletePlayer(null);
    setProP1(""); setProP2("");
    setProTbP1(""); setProTbP2("");
    setS1p1(""); setS1p2(""); setS2p1(""); setS2p2("");
    setTb1p1(""); setTb1p2(""); setTb2p1(""); setTb2p2("");
    setMtbP1(""); setMtbP2("");
  }, []);

  // ─── Derived state ──────────────────────────────────────────────────────────

  const n = (v: string) => v === "" ? NaN : Number(v);

  // Pro set validation
  const proIsTiebreak = isProSetTiebreak(n(proP1), n(proP2));
  const proTbValid = isValidProSetTiebreak(n(proTbP1), n(proTbP2));
  // 8-8 requires a valid tiebreak; otherwise 8-0 through 8-7 are clean wins
  const proCleanWin = isValidProSet(n(proP1), n(proP2)) && !proIsTiebreak;
  const proValid = proCleanWin || (proIsTiebreak && proTbValid);

  // Two-set validation
  const set1Winner = hasSetWinner(n(s1p1), n(s1p2));
  const set2Winner = hasSetWinner(n(s2p1), n(s2p2));
  const set1IsTB = isTiebreakSet(n(s1p1), n(s1p2));
  const set2IsTB = isTiebreakSet(n(s2p1), n(s2p2));
  const setsSplit = set1Winner && set2Winner && set1Winner !== set2Winner;
  const straightSets = set1Winner && set2Winner && set1Winner === set2Winner;

  // Match tiebreaker validation (win by 2, first to 10)
  const mtbValid = isValidMatchTiebreak(n(mtbP1), n(mtbP2));

  // ─── Winner derivation ──────────────────────────────────────────────────────

  function derivedWinnerId(): string | null {
    // Retired / Default — opponent of the incomplete player wins
    if (outcome === "retired" || outcome === "default") {
      if (incompletePlayer === "p1") return match.player2Id;
      if (incompletePlayer === "p2") return match.player1Id;
      return null;
    }

    if (format === "pro_set") {
      if (!proValid) return null;
      if (proIsTiebreak) {
        return n(proTbP1) > n(proTbP2) ? match.player1Id : match.player2Id;
      }
      return n(proP1) > n(proP2) ? match.player1Id : match.player2Id;
    }

    // Two sets — straight sets
    if (straightSets) {
      return set1Winner === "p1" ? match.player1Id : match.player2Id;
    }

    // Two sets — split, need match tiebreaker
    if (setsSplit && mtbValid) {
      return n(mtbP1) > n(mtbP2) ? match.player1Id : match.player2Id;
    }

    return null;
  }

  const winnerId = derivedWinnerId();
  const winnerName = winnerId === match.player1Id ? p1Name : winnerId === match.player2Id ? p2Name : null;

  // ─── Can submit? ────────────────────────────────────────────────────────────

  const canSubmit = (() => {
    if (updateMatch.isPending) return false;
    if (!winnerId) return false;

    if (outcome === "retired" || outcome === "default") return true;

    if (format === "pro_set") return proValid;

    if (straightSets) return true;
    if (setsSplit && mtbValid) return true;
    return false;
  })();

  // ─── Submit ─────────────────────────────────────────────────────────────────

  async function handleSubmit() {
    if (!winnerId) return;

    let score: any;

    if (format === "pro_set") {
      const proSet: any = { p1: n(proP1), p2: n(proP2) };
      if (proIsTiebreak && proTbValid) {
        proSet.tiebreak = { p1: n(proTbP1), p2: n(proTbP2) };
      }
      score = {
        format: "pro_set",
        outcome,
        sets: [proSet],
      };
    } else {
      const sets: any[] = [
        { p1: n(s1p1), p2: n(s1p2) },
        { p1: n(s2p1), p2: n(s2p2) },
      ];

      // Add set tiebreak scores if applicable
      if (set1IsTB && tb1p1 !== "" && tb1p2 !== "") {
        sets[0].tiebreak = { p1: n(tb1p1), p2: n(tb1p2) };
      }
      if (set2IsTB && tb2p1 !== "" && tb2p2 !== "") {
        sets[1].tiebreak = { p1: n(tb2p1), p2: n(tb2p2) };
      }

      score = { format: "two_set", outcome, sets };

      if (setsSplit && mtbValid) {
        // Match tiebreaker stored as 3rd set (1-0) with tiebreak points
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

    await updateMatch.mutateAsync({
      id: match.id,
      status: outcome === "default" ? "forfeit" : "completed",
      winnerId,
      score,
    });
    setOpen(false);
    resetForm();
  }

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
      <DialogTrigger asChild>
        <Button
          data-testid={`button-report-score-${match.id}`}
          size="sm"
          variant="outline"
          className="border-primary text-primary hover:bg-primary hover:text-white"
        >
          <Trophy className="mr-2 h-4 w-4" />
          Report Score
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Trophy className="h-5 w-5 text-accent" />
            Report Match Result
          </DialogTitle>
          <DialogDescription>
            {match.player1.firstName} {match.player1.lastName} vs {match.player2.firstName} {match.player2.lastName}
          </DialogDescription>
        </DialogHeader>

        {/* Format Toggle */}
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

        {/* Match Outcome */}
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

        {/* ─── Score Grid (players = rows, sets = columns) ─────────────── */}

        {format === "pro_set" ? (
          <div className="space-y-3">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex gap-2 text-xs text-blue-700">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
              First to 8 games wins. At 8-8, play a tiebreak.
            </div>

            {/* Header row */}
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

                  {/* Player 1 row */}
                  <div className={`grid gap-2 items-center ${cols}`}>
                    <div className="font-semibold text-sm truncate">{match.player1.firstName} {match.player1.lastName}</div>
                    {outcome === "default" ? (
                      <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                    ) : (
                      <ScoreInput value={proP1} onChange={setProP1} max={8} testId="input-p1-pro" />
                    )}
                    {showTB && <ScoreInput value={proTbP1} onChange={setProTbP1} max={99} testId="input-p1-pro-tb" className="border-amber-300" />}
                  </div>

                  {/* Player 2 row */}
                  <div className={`grid gap-2 items-center ${cols}`}>
                    <div className="font-semibold text-sm truncate">{match.player2.firstName} {match.player2.lastName}</div>
                    {outcome === "default" ? (
                      <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                    ) : (
                      <ScoreInput value={proP2} onChange={setProP2} max={8} testId="input-p2-pro" />
                    )}
                    {showTB && <ScoreInput value={proTbP2} onChange={setProTbP2} max={99} testId="input-p2-pro-tb" className="border-amber-300" />}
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

            {/* Header row */}
            <div className={`grid gap-2 items-center ${setsSplit ? "grid-cols-[1fr_70px_70px_80px]" : "grid-cols-[1fr_70px_70px]"}`}>
              <div />
              <div className="text-center text-xs font-semibold text-muted-foreground uppercase">Set 1</div>
              <div className="text-center text-xs font-semibold text-muted-foreground uppercase">Set 2</div>
              {setsSplit && (
                <div className="text-center text-xs font-semibold text-amber-600 uppercase">TB</div>
              )}
            </div>

            {/* Player 1 row */}
            <div className={`grid gap-2 items-center ${setsSplit ? "grid-cols-[1fr_70px_70px_80px]" : "grid-cols-[1fr_70px_70px]"}`}>
              <div className="font-semibold text-sm truncate">{match.player1.firstName} {match.player1.lastName}</div>
              {outcome === "default" ? (
                <>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                </>
              ) : (
                <>
                  <ScoreInput value={s1p1} onChange={setS1p1} max={7} testId="input-p1-set1" />
                  <ScoreInput value={s2p1} onChange={setS2p1} max={7} testId="input-p1-set2" />
                  {setsSplit && (
                    <ScoreInput value={mtbP1} onChange={setMtbP1} max={99} testId="input-p1-mtb" className="border-amber-300" />
                  )}
                </>
              )}
            </div>

            {/* Player 2 row */}
            <div className={`grid gap-2 items-center ${setsSplit ? "grid-cols-[1fr_70px_70px_80px]" : "grid-cols-[1fr_70px_70px]"}`}>
              <div className="font-semibold text-sm truncate">{match.player2.firstName} {match.player2.lastName}</div>
              {outcome === "default" ? (
                <>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                  <div className="text-center text-lg font-bold text-muted-foreground">—</div>
                </>
              ) : (
                <>
                  <ScoreInput value={s1p2} onChange={setS1p2} max={7} testId="input-p2-set1" />
                  <ScoreInput value={s2p2} onChange={setS2p2} max={7} testId="input-p2-set2" />
                  {setsSplit && (
                    <ScoreInput value={mtbP2} onChange={setMtbP2} max={99} testId="input-p2-mtb" className="border-amber-300" />
                  )}
                </>
              )}
            </div>

            {/* Set tiebreak detail rows (when 7-6) */}
            {set1IsTB && outcome !== "default" && (
              <div className="pl-0 pt-1">
                <div className="text-xs text-muted-foreground mb-1">Set 1 tiebreak score <span className="text-muted-foreground/60">(optional)</span></div>
                <div className="flex items-center gap-2">
                  <span className="text-xs w-20 truncate">{p1Name}</span>
                  <ScoreInput value={tb1p1} onChange={setTb1p1} max={99} testId="input-p1-tb1" className="h-9 w-14 text-sm" />
                  <span className="text-xs text-muted-foreground">–</span>
                  <ScoreInput value={tb1p2} onChange={setTb1p2} max={99} testId="input-p2-tb1" className="h-9 w-14 text-sm" />
                  <span className="text-xs w-20 truncate">{p2Name}</span>
                </div>
              </div>
            )}
            {set2IsTB && outcome !== "default" && (
              <div className="pl-0 pt-1">
                <div className="text-xs text-muted-foreground mb-1">Set 2 tiebreak score <span className="text-muted-foreground/60">(optional)</span></div>
                <div className="flex items-center gap-2">
                  <span className="text-xs w-20 truncate">{p1Name}</span>
                  <ScoreInput value={tb2p1} onChange={setTb2p1} max={99} testId="input-p1-tb2" className="h-9 w-14 text-sm" />
                  <span className="text-xs text-muted-foreground">–</span>
                  <ScoreInput value={tb2p2} onChange={setTb2p2} max={99} testId="input-p2-tb2" className="h-9 w-14 text-sm" />
                  <span className="text-xs w-20 truncate">{p2Name}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Winner display */}
        {winnerName && (
          <div className="text-center text-sm font-semibold text-green-600 py-1">
            {winnerName} wins
            {outcome === "retired" && " (opponent retired)"}
            {outcome === "default" && " (opponent defaulted)"}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-1">
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            data-testid="button-submit-score"
            onClick={handleSubmit}
            disabled={!canSubmit}
          >
            {updateMatch.isPending ? "Submitting..." : "Submit Result"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
