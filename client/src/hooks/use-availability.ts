import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { InsertAvailability } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export function useAvailability(filters?: { userId?: string, startDate?: string, endDate?: string }) {
  return useQuery({
    queryKey: [api.availability.list.path, filters],
    queryFn: async () => {
      const url = new URL(api.availability.list.path, window.location.origin);
      if (filters?.userId) url.searchParams.append("userId", filters.userId);
      if (filters?.startDate) url.searchParams.append("startDate", filters.startDate);
      if (filters?.endDate) url.searchParams.append("endDate", filters.endDate);

      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch availability");
      return api.availability.list.responses[200].parse(await res.json());
    },
  });
}

export function useSetAvailability() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: InsertAvailability) => {
      const res = await fetch(api.availability.create.path, {
        method: api.availability.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to set availability");
      }
      return api.availability.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.availability.list.path] });
      toast({ title: "Availability Updated" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    }
  });
}

export function useSetAvailabilityBulk() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (dates: string[]) => {
      if (dates.length === 0) return;

      await Promise.all(
        dates.map(async (date) => {
          const res = await fetch(api.availability.create.path, {
            method: api.availability.create.method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date, isAvailable: true } satisfies InsertAvailability),
            credentials: "include",
          });

          if (!res.ok) {
            const error = await res.json().catch(() => null);
            throw new Error(error?.message || "Failed to set availability");
          }
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.availability.list.path] });
      toast({ title: "Availability Updated" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    }
  });
}

export function useDeleteAvailability() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.availability.delete.path, { id });
      const res = await fetch(url, { 
        method: api.availability.delete.method,
        credentials: "include" 
      });

      if (!res.ok) throw new Error("Failed to delete availability");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.availability.list.path] });
    },
  });
}

export function useDeleteAvailabilityBulk() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (ids: number[]) => {
      if (ids.length === 0) return;

      await Promise.all(
        ids.map(async (id) => {
          const url = buildUrl(api.availability.delete.path, { id });
          const res = await fetch(url, {
            method: api.availability.delete.method,
            credentials: "include",
          });

          if (!res.ok) {
            const error = await res.json().catch(() => null);
            throw new Error(error?.message || "Failed to delete availability");
          }
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.availability.list.path] });
      toast({ title: "Availability Updated" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });
}
