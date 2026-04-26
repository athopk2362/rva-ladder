import { useQuery } from "@tanstack/react-query";
import { api } from "@shared/routes";

export function useLadder() {
  return useQuery({
    queryKey: [api.ladder.list.path],
    queryFn: async () => {
      const res = await fetch(api.ladder.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch ladder");
      return api.ladder.list.responses[200].parse(await res.json());
    },
  });
}
