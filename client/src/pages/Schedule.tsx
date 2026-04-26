import { useState } from "react";
import { useAvailability, useDeleteAvailabilityBulk, useSetAvailabilityBulk } from "@/hooks/use-availability";
import { useMatches } from "@/hooks/use-matches";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  eachDayOfInterval, format, startOfMonth, endOfMonth, addMonths, subMonths,
  isToday, startOfDay, isBefore, isAfter, isSameDay, getDay, getDaysInMonth, addDays,
} from "date-fns";
import { Availability, MatchWithPlayers } from "@shared/schema";
import { Loader2, ChevronLeft, ChevronRight, CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function Schedule() {
  const { user } = useAuth();
  const [viewMonth, setViewMonth] = useState(startOfMonth(new Date()));
  const [selectionStart, setSelectionStart] = useState<Date | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<Date | null>(null);

  const today = startOfDay(new Date());
  const availabilityStart = startOfMonth(new Date());
  const availabilityEnd = endOfMonth(addMonths(new Date(), 2));

  const { data: myAvailability, isLoading } = useAvailability({
    userId: user?.id,
    startDate: availabilityStart.toISOString(),
    endDate: availabilityEnd.toISOString(),
  });

  const { data: myMatches } = useMatches({ userId: user?.id });

  // Build a map of date → match type for calendar display
  type MatchDayType = "match" | "challenge-sent" | "challenge-received";
  const matchDayMap = new Map<string, MatchDayType>();
  (myMatches || []).forEach((m: MatchWithPlayers) => {
    const dateStr = format(new Date(m.date), "yyyy-MM-dd");
    if (m.status === "scheduled") {
      matchDayMap.set(dateStr, "match");
    } else if (m.status === "pending") {
      matchDayMap.set(dateStr, m.player1Id === user?.id ? "challenge-sent" : "challenge-received");
    }
  });

  const setAvailabilityBulk = useSetAvailabilityBulk();
  const deleteAvailabilityBulk = useDeleteAvailabilityBulk();
  const isMutating = setAvailabilityBulk.isPending || deleteAvailabilityBulk.isPending;

  // Use a.date directly as key — it's already "yyyy-MM-dd" from the DB.
  // Never do new Date(a.date) here: ISO date strings parse as UTC midnight,
  // which shifts to the previous day in US timezones.
  const availabilityByDateStr = new Map(
    (myAvailability || []).map((a: Availability) => [a.date, a])
  );

  const isAvailable = (date: Date) => availabilityByDateStr.has(format(date, "yyyy-MM-dd"));
  const isPastDate = (date: Date) => isBefore(startOfDay(date), today);
  const isOutOfRange = (date: Date) => isBefore(date, availabilityStart) || isAfter(date, availabilityEnd);
  const isDisabled = (date: Date) => isPastDate(date) || isOutOfRange(date);

  // Only show range once both dates are picked
  const rangeStart = selectionStart && selectionEnd
    ? (isBefore(selectionStart, selectionEnd) ? selectionStart : selectionEnd)
    : selectionStart;
  const rangeEnd = selectionStart && selectionEnd
    ? (isBefore(selectionStart, selectionEnd) ? selectionEnd : selectionStart)
    : selectionStart;

  const isInRange = (date: Date) => {
    if (!rangeStart) return false;
    const d = startOfDay(date);
    const s = startOfDay(rangeStart);
    const e = rangeEnd ? startOfDay(rangeEnd) : s;
    return !isBefore(d, s) && !isAfter(d, e);
  };

  const isRangeStart = (date: Date) => rangeStart ? isSameDay(date, rangeStart) : false;
  const isRangeEnd = (date: Date) => rangeEnd ? isSameDay(date, rangeEnd) : false;

  // Confirmed selection (after both clicks)
  const confirmedRange: Date[] = selectionStart && selectionEnd
    ? eachDayOfInterval({
        start: isBefore(selectionStart, selectionEnd) ? selectionStart : selectionEnd,
        end: isBefore(selectionStart, selectionEnd) ? selectionEnd : selectionStart,
      }).filter(d => !isDisabled(d))
    : [];

  const confirmedDateStrs = confirmedRange.map(d => format(d, "yyyy-MM-dd"));
  const existingInConfirmed = confirmedDateStrs
    .map(ds => availabilityByDateStr.get(ds))
    .filter((v): v is Availability => v !== undefined);
  const missingInConfirmed = confirmedDateStrs.filter(ds => !availabilityByDateStr.has(ds));

  // Build calendar grid
  const firstDay = startOfMonth(viewMonth);
  const totalDays = getDaysInMonth(viewMonth);
  const startOffset = getDay(firstDay);
  const calendarDays: (Date | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => addDays(firstDay, i)),
  ];
  while (calendarDays.length % 7 !== 0) calendarDays.push(null);

  function handleDayClick(date: Date) {
    if (isDisabled(date)) return;
    // Don't allow selecting days that already have matches
    if (matchDayMap.has(format(date, "yyyy-MM-dd"))) return;

    const hasRange = selectionStart && selectionEnd && !isSameDay(selectionStart, selectionEnd);

    if (!selectionStart || hasRange) {
      // No selection, or range already set — start fresh single-day
      setSelectionStart(date);
      setSelectionEnd(date);
    } else if (isAfter(startOfDay(date), startOfDay(selectionStart))) {
      // Clicked a later date — extend to range
      setSelectionEnd(date);
    } else {
      // Clicked same date or earlier — restart at new date
      setSelectionStart(date);
      setSelectionEnd(date);
    }
  }

  async function markAvailable() {
    if (missingInConfirmed.length === 0) return;
    await setAvailabilityBulk.mutateAsync(missingInConfirmed);
    clearSelection();
  }

  async function markUnavailable() {
    if (existingInConfirmed.length === 0) return;
    await deleteAvailabilityBulk.mutateAsync(existingInConfirmed.map(e => e.id));
    clearSelection();
  }

  function clearSelection() {
    setSelectionStart(null);
    setSelectionEnd(null);
  }

  const canGoPrev = isAfter(viewMonth, startOfMonth(today));
  const canGoNext = isBefore(viewMonth, startOfMonth(availabilityEnd));

  const hasConfirmedSelection = selectionStart !== null;

  return (
    <div className="grid lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold mb-2">My Availability</h1>
          <p className="text-muted-foreground">
            Tap a date, then tap a later date to extend your selection.
          </p>
        </div>

        <Card className="border-none shadow-lg">
          <CardContent className="p-6">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <div className="space-y-5">
                {/* Month navigation */}
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setViewMonth(m => subMonths(m, 1))}
                    disabled={!canGoPrev}
                    className="p-2 rounded-full hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-semibold tracking-tight">
                    {format(viewMonth, "MMMM yyyy")}
                  </h2>
                  <button
                    onClick={() => setViewMonth(m => addMonths(m, 1))}
                    disabled={!canGoNext}
                    className="p-2 rounded-full hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* Weekday headers */}
                <div className="grid grid-cols-7">
                  {WEEKDAYS.map(d => (
                    <div key={d} className="text-center text-xs font-semibold text-muted-foreground py-1 uppercase tracking-wider">
                      {d}
                    </div>
                  ))}
                </div>

                {/* Calendar grid */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((date, i) => {
                    if (!date) return <div key={i} />;

                    const disabled = isDisabled(date);
                    const available = isAvailable(date);
                    const inRange = isInRange(date);
                    const rangeS = isRangeStart(date);
                    const rangeE = isRangeEnd(date);
                    const todayMark = isToday(date);
                    const isSingleDay = rangeStart && rangeEnd && isSameDay(rangeStart, rangeEnd);
                    const matchDay = matchDayMap.get(format(date, "yyyy-MM-dd"));

                    return (
                      <button
                        key={i}
                        onClick={() => handleDayClick(date)}
                        disabled={disabled || !!matchDay}
                        className={cn(
                          "relative flex flex-col items-center justify-center rounded-xl text-sm font-medium transition-all select-none h-11",
                          // Disabled / past
                          disabled && "opacity-20 cursor-not-allowed text-muted-foreground",
                          // Match scheduled — red, blocked
                          !disabled && matchDay === "match" &&
                            "bg-red-500 text-white cursor-not-allowed shadow-sm",
                          // Challenge sent — orange
                          !disabled && matchDay === "challenge-sent" &&
                            "bg-orange-400 text-white cursor-not-allowed shadow-sm",
                          // Challenge received — amber
                          !disabled && matchDay === "challenge-received" &&
                            "bg-amber-400 text-white cursor-not-allowed shadow-sm",
                          // Available (not in range, no match)
                          !disabled && !matchDay && available && !inRange &&
                            "bg-green-500 text-white hover:bg-green-600 shadow-sm",
                          // Not available, not in range, no match
                          !disabled && !matchDay && !available && !inRange &&
                            "bg-muted/40 text-foreground hover:bg-green-50 hover:text-green-800 cursor-pointer",
                          // In range — middle cells
                          !disabled && !matchDay && inRange && !rangeS && !rangeE && !isSingleDay &&
                            "bg-primary/10 text-primary rounded-none",
                          // Range endpoints
                          !disabled && !matchDay && inRange && (rangeS || rangeE || isSingleDay) &&
                            "bg-primary text-primary-foreground rounded-xl z-10 shadow",
                          // Left cap
                          !disabled && !matchDay && inRange && rangeS && !isSingleDay && "rounded-r-none",
                          // Right cap
                          !disabled && !matchDay && inRange && rangeE && !isSingleDay && "rounded-l-none",
                        )}
                      >
                        <span>{format(date, "d")}</span>
                        {/* Match day label */}
                        {matchDay && (
                          <span className="text-[9px] leading-tight font-semibold opacity-90">
                            {matchDay === "match" ? "Match" : matchDay === "challenge-sent" ? "Pending" : "Respond"}
                          </span>
                        )}
                        {/* Today dot */}
                        {todayMark && !matchDay && (
                          <span className={cn(
                            "absolute bottom-1 w-1 h-1 rounded-full",
                            available && !inRange ? "bg-white/70" : "bg-primary"
                          )} />
                        )}
                        {/* Available check indicator */}
                        {!matchDay && available && !inRange && !disabled && (
                          <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-white/50" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded-lg bg-green-500 shadow-sm" />
                    <span>Available</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded-lg bg-muted/40 border border-border" />
                    <span>Not available</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded-lg bg-red-500 shadow-sm" />
                    <span>Match Scheduled</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded-lg bg-orange-400 shadow-sm" />
                    <span>Challenge Sent</span>
                  </div>
                </div>

                {/* Action panel */}
                {hasConfirmedSelection && confirmedRange.length > 0 && (
                  <div className="border rounded-2xl p-4 space-y-3 bg-muted/20">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-sm">
                          {confirmedRange.length === 1
                            ? format(confirmedRange[0], "EEEE, MMMM d")
                            : `${format(confirmedRange[0], "MMM d")} – ${format(confirmedRange[confirmedRange.length - 1], "MMM d, yyyy")}`}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {confirmedRange.length} {confirmedRange.length === 1 ? "day" : "days"} selected
                          {existingInConfirmed.length > 0 && ` · ${existingInConfirmed.length} already available`}
                        </p>
                      </div>
                      <button
                        className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                        onClick={clearSelection}
                      >
                        Clear
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        className="bg-green-500 hover:bg-green-600 text-white font-semibold rounded-xl"
                        disabled={missingInConfirmed.length === 0 || isMutating}
                        onClick={markAvailable}
                      >
                        {isMutating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4 mr-1.5" />
                            Available
                            {missingInConfirmed.length > 0 && (
                              <span className="ml-1 opacity-75 text-xs">({missingInConfirmed.length})</span>
                            )}
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        className="border-red-200 text-red-600 hover:bg-red-50 font-semibold rounded-xl"
                        disabled={existingInConfirmed.length === 0 || isMutating}
                        onClick={markUnavailable}
                      >
                        {isMutating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <XCircle className="h-4 w-4 mr-1.5" />
                            Unavailable
                            {existingInConfirmed.length > 0 && (
                              <span className="ml-1 opacity-75 text-xs">({existingInConfirmed.length})</span>
                            )}
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                {!selectionStart && (
                  <p className="text-center text-xs text-muted-foreground">
                    Tap a date to get started
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div>
        <Card className="bg-primary text-primary-foreground h-full">
          <CardHeader>
            <CardTitle className="text-white">Quick Tips</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-primary-foreground/80">
            <p>• Provide at least 2-3 dates per month to maintain active status.</p>
            <p>• You can be challenged by players up to 2 ranks below you.</p>
            <p>• Matches must be played within 14 days of the challenge being accepted.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
