import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";

function playBeep() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(880, ctx.currentTime);
    gain1.gain.setValueAtTime(0.3, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc1.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.3);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(1100, ctx.currentTime + 0.35);
    gain2.gain.setValueAtTime(0, ctx.currentTime + 0.35);
    gain2.gain.setValueAtTime(0.3, ctx.currentTime + 0.35);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    osc2.start(ctx.currentTime + 0.35);
    osc2.stop(ctx.currentTime + 0.65);
  } catch (e) {
    // Audio not available
  }
}

export function useNotifications() {
  const { user } = useAuth();

  // Track which IDs we've already seen so we only beep for genuinely new ones
  const lastSeenIncomingIds = useRef<Set<number>>(new Set());
  const lastSeenRejectionIds = useRef<Set<number>>(new Set());
  // New rejections that appeared since app load (used for bell count + popover)
  const newRejectionIds = useRef<Set<number>>(new Set());
  const isFirstFetch = useRef(true);

  const { data: allMatches } = useQuery({
    queryKey: ["/api/matches", "notifications", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const url = new URL("/api/matches", window.location.origin);
      url.searchParams.set("userId", user.id);
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!user,
    refetchInterval: 30000,
  });

  const matches = allMatches || [];

  // Incoming challenges: pending matches where I am the challenged player
  const pendingChallenges = matches.filter(
    (m: any) => m.status === "pending" && m.player2Id === user?.id
  );

  // Rejections: cancelled matches where I was the challenger
  const rejectedChallenges = matches.filter(
    (m: any) => m.status === "cancelled" && m.player1Id === user?.id
  );

  useEffect(() => {
    if (!allMatches) return;

    const currentIncomingIds = new Set(pendingChallenges.map((m: any) => m.id as number));
    const currentRejectionIds = new Set(rejectedChallenges.map((m: any) => m.id as number));

    if (isFirstFetch.current) {
      // Silently record everything present on first load — no beep, no count
      lastSeenIncomingIds.current = currentIncomingIds;
      lastSeenRejectionIds.current = currentRejectionIds;
      isFirstFetch.current = false;
      return;
    }

    let shouldBeep = false;

    // New incoming challenge?
    for (const id of currentIncomingIds) {
      if (!lastSeenIncomingIds.current.has(id)) {
        shouldBeep = true;
      }
    }

    // New rejection?
    for (const id of currentRejectionIds) {
      if (!lastSeenRejectionIds.current.has(id)) {
        shouldBeep = true;
        newRejectionIds.current.add(id);
      }
    }
    // Remove rejections that disappeared (e.g. deleted)
    for (const id of newRejectionIds.current) {
      if (!currentRejectionIds.has(id)) newRejectionIds.current.delete(id);
    }

    if (shouldBeep) playBeep();

    lastSeenIncomingIds.current = currentIncomingIds;
    lastSeenRejectionIds.current = currentRejectionIds;
  }, [allMatches]);

  // New rejections this session (for bell badge)
  const newRejections = rejectedChallenges.filter((m: any) =>
    newRejectionIds.current.has(m.id)
  );

  const pendingCount = pendingChallenges.length + newRejections.length;

  return { pendingChallenges, rejectedChallenges, newRejections, pendingCount };
}
