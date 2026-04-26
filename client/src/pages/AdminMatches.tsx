import { useState } from "react";
import { useAdminMatches, useAdminUpdateMatch } from "@/hooks/use-admin-matches";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MatchWithPlayers } from "@shared/schema";
import { format } from "date-fns";
import { Swords, Trophy, Loader2, MapPin, CalendarClock, Pencil, ArrowLeft, Plus } from "lucide-react";
import { Link } from "wouter";
import { AdminRecordMatchModal } from "@/components/AdminRecordMatchModal";

const statusColors: Record<string, string> = {
  pending: "border-amber-300 text-amber-700 bg-amber-50",
  scheduled: "border-blue-300 text-blue-700 bg-blue-50",
  completed: "border-green-300 text-green-700 bg-green-50",
  cancelled: "border-red-300 text-red-600 bg-red-50",
  forfeit: "border-gray-300 text-gray-600 bg-gray-50",
};

function EditMatchModal({ match, onClose }: { match: MatchWithPlayers; onClose: () => void }) {
  const updateMatch = useAdminUpdateMatch();
  const [scoreFormat, setScoreFormat] = useState<"pro_set" | "two_set">("pro_set");
  const [winnerId, setWinnerId] = useState(match.winnerId || "");
  const [status, setStatus] = useState<string>(match.status || "scheduled");
  const [notes, setNotes] = useState(match.notes || "");

  // Pro set scores
  const [p1Score, setP1Score] = useState("");
  const [p2Score, setP2Score] = useState("");

  // Two set scores
  const [p1Set1, setP1Set1] = useState("");
  const [p2Set1, setP2Set1] = useState("");
  const [p1Set2, setP1Set2] = useState("");
  const [p2Set2, setP2Set2] = useState("");
  const [p1TB, setP1TB] = useState("");
  const [p2TB, setP2TB] = useState("");

  function buildScore() {
    if (scoreFormat === "pro_set") {
      return { format: "pro_set" as const, sets: [{ p1: Number(p1Score), p2: Number(p2Score) }] };
    }
    const score: any = {
      format: "two_set",
      sets: [
        { p1: Number(p1Set1), p2: Number(p2Set1) },
        { p1: Number(p1Set2), p2: Number(p2Set2) },
      ],
    };
    if (p1TB || p2TB) {
      score.tiebreak = { p1: Number(p1TB), p2: Number(p2TB) };
    }
    return score;
  }

  async function handleSubmit() {
    const data: any = { id: match.id, status, notes };
    if (status === "completed" || status === "forfeit") {
      data.winnerId = winnerId;
      if (status === "completed") {
        data.score = buildScore();
      }
    }
    await updateMatch.mutateAsync(data);
    onClose();
  }

  const canSubmit = status === "completed" || status === "forfeit" ? !!winnerId : true;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Pencil className="h-5 w-5 text-accent" />
            Edit Match
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            {match.player1.firstName} {match.player1.lastName} vs {match.player2.firstName} {match.player2.lastName}
          </p>
        </DialogHeader>

        <div className="space-y-4">
          {/* Status */}
          <div>
            <label className="text-sm font-medium mb-1 block">Status</label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="forfeit">Forfeit</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Winner (for completed/forfeit) */}
          {(status === "completed" || status === "forfeit") && (
            <div>
              <label className="text-sm font-medium mb-1 block">Winner</label>
              <Select value={winnerId} onValueChange={setWinnerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select winner" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={match.player1Id}>
                    {match.player1.firstName} {match.player1.lastName}
                  </SelectItem>
                  <SelectItem value={match.player2Id}>
                    {match.player2.firstName} {match.player2.lastName}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Score entry (for completed) */}
          {status === "completed" && (
            <>
              <div className="flex gap-2 p-1 bg-muted rounded-xl">
                <button
                  type="button"
                  onClick={() => setScoreFormat("pro_set")}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${scoreFormat === "pro_set" ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Pro Set
                </button>
                <button
                  type="button"
                  onClick={() => setScoreFormat("two_set")}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${scoreFormat === "two_set" ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Two Sets
                </button>
              </div>

              {scoreFormat === "pro_set" ? (
                <div className="grid grid-cols-3 gap-3 items-center">
                  <div />
                  <div className="text-center font-semibold text-sm">{match.player1.firstName}</div>
                  <div className="text-center font-semibold text-sm">{match.player2.firstName}</div>
                  <div className="font-medium text-sm text-muted-foreground">Games</div>
                  <Input type="number" min={0} max={8} value={p1Score} onChange={e => setP1Score(e.target.value)} className="text-center text-lg font-bold h-12" />
                  <Input type="number" min={0} max={8} value={p2Score} onChange={e => setP2Score(e.target.value)} className="text-center text-lg font-bold h-12" />
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 items-center">
                  <div />
                  <div className="text-center font-semibold text-sm">{match.player1.firstName}</div>
                  <div className="text-center font-semibold text-sm">{match.player2.firstName}</div>
                  <div className="font-medium text-sm text-muted-foreground">Set 1</div>
                  <Input type="number" min={0} max={7} value={p1Set1} onChange={e => setP1Set1(e.target.value)} className="text-center text-lg font-bold h-12" />
                  <Input type="number" min={0} max={7} value={p2Set1} onChange={e => setP2Set1(e.target.value)} className="text-center text-lg font-bold h-12" />
                  <div className="font-medium text-sm text-muted-foreground">Set 2</div>
                  <Input type="number" min={0} max={7} value={p1Set2} onChange={e => setP1Set2(e.target.value)} className="text-center text-lg font-bold h-12" />
                  <Input type="number" min={0} max={7} value={p2Set2} onChange={e => setP2Set2(e.target.value)} className="text-center text-lg font-bold h-12" />
                  <div className="text-sm font-medium text-amber-700">Tiebreak</div>
                  <Input type="number" min={0} max={10} value={p1TB} onChange={e => setP1TB(e.target.value)} className="text-center text-lg font-bold h-12 border-amber-300" />
                  <Input type="number" min={0} max={10} value={p2TB} onChange={e => setP2TB(e.target.value)} className="text-center text-lg font-bold h-12 border-amber-300" />
                </div>
              )}
            </>
          )}

          {/* Notes */}
          <div>
            <label className="text-sm font-medium mb-1 block">Admin Notes</label>
            <Textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Reason for override, dispute details, etc."
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={updateMatch.isPending || !canSubmit}>
              {updateMatch.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function formatScore(match: MatchWithPlayers): string {
  if (!match.score) return "—";
  const s = match.score as any;
  const parts = s.sets?.map((set: any) => `${set.p1}-${set.p2}`) || [];
  if (s.tiebreak) parts.push(`TB ${s.tiebreak.p1}-${s.tiebreak.p2}`);
  return parts.join(", ");
}

export default function AdminMatches() {
  const { data: matches, isLoading } = useAdminMatches();
  const [filter, setFilter] = useState<string>("all");
  const [editingMatch, setEditingMatch] = useState<MatchWithPlayers | null>(null);
  const [recordOpen, setRecordOpen] = useState(false);

  const filtered = matches?.filter(m => filter === "all" || m.status === filter) || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-display font-bold flex items-center gap-3">
            <Swords className="h-8 w-8 text-accent" />
            All Matches
          </h1>
          <p className="text-muted-foreground mt-1">{matches?.length} total matches</p>
        </div>
        <Button onClick={() => setRecordOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Record Match
        </Button>
      </div>

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {["all", "pending", "scheduled", "completed", "cancelled", "forfeit"].map(s => (
          <Button
            key={s}
            variant={filter === s ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(s)}
            className="capitalize"
          >
            {s}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No matches found
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map(match => (
            <Card key={match.id}>
              <CardContent className="py-4">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-sm">
                        {match.player1.firstName} {match.player1.lastName}
                      </span>
                      <span className="text-muted-foreground text-sm">vs</span>
                      <span className="font-semibold text-sm">
                        {match.player2.firstName} {match.player2.lastName}
                      </span>
                      <Badge variant="outline" className={`text-[10px] ${statusColors[match.status || "scheduled"]}`}>
                        {match.status}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" />
                        {format(new Date(match.date), "MMM d, yyyy")}
                      </span>
                      {match.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {match.location}
                        </span>
                      )}
                      {match.winner && (
                        <span className="flex items-center gap-1 text-green-600 font-medium">
                          <Trophy className="h-3 w-3" />
                          {match.winner.firstName} won {formatScore(match)}
                        </span>
                      )}
                    </div>
                    {match.notes && (
                      <p className="text-xs text-muted-foreground mt-1 italic">Note: {match.notes}</p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingMatch(match)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editingMatch && (
        <EditMatchModal match={editingMatch} onClose={() => setEditingMatch(null)} />
      )}

      <AdminRecordMatchModal open={recordOpen} onOpenChange={setRecordOpen} />
    </div>
  );
}
