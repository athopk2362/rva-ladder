import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateMatch } from "@/hooks/use-matches";
import { useAvailability } from "@/hooks/use-availability";
import { format, addDays, startOfDay, endOfDay } from "date-fns";
import { Swords, MapPin, Calendar, ChevronRight, CalendarX } from "lucide-react";
import { UserWithProfile } from "@shared/schema";
import { cn } from "@/lib/utils";

const formSchema = z.object({
  date: z.date({ required_error: "Please select a date." }),
  location: z.string().min(1, "Please select a location."),
  notes: z.string().optional(),
});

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

interface ChallengeModalProps {
  opponent: UserWithProfile;
}

export function ChallengeModal({ opponent }: ChallengeModalProps) {
  const [open, setOpen] = useState(false);
  const createMatch = useCreateMatch();
  const nextWeekDays = getNextSevenDays();

  const nextWeekStart = addDays(startOfDay(new Date()), 1);
  const nextWeekEnd = addDays(startOfDay(new Date()), 7);

  const { data: opponentAvailability, isLoading: availLoading } = useAvailability({
    userId: opponent.id,
    startDate: nextWeekStart.toISOString(),
    endDate: endOfDay(nextWeekEnd).toISOString(),
  });

  // Use a.date directly (already "yyyy-MM-dd") — avoids UTC off-by-one
  const opponentAvailableDates = new Set(
    (opponentAvailability || []).map(a => a.date)
  );

  const availableDays = nextWeekDays.filter(day =>
    opponentAvailableDates.has(format(day, "yyyy-MM-dd"))
  );

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      location: "",
      notes: "",
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    try {
      await createMatch.mutateAsync({
        player2Id: opponent.id,
        date: values.date.toISOString(),
        location: values.location,
        notes: values.notes,
      } as any);
      setOpen(false);
      form.reset();
    } catch (error) {
      console.error(error);
    }
  }

  const selectedDate = form.watch("date");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          data-testid={`button-challenge-${opponent.id}`}
          size="sm"
          className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-md font-semibold"
        >
          <Swords className="mr-2 h-4 w-4" />
          Challenge
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Swords className="h-5 w-5 text-accent" />
            Challenge {opponent.firstName} {opponent.lastName}
          </DialogTitle>
          <DialogDescription>
            Propose a match date and location. They'll be notified of your challenge.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 mt-2">
            {/* Date Selection — next 7 days */}
            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    Proposed Date
                  </FormLabel>
                  {availLoading ? (
                    <p className="text-sm text-muted-foreground py-2">Checking availability...</p>
                  ) : availableDays.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                      <CalendarX className="h-4 w-4 shrink-0" />
                      <span>
                        {opponent.firstName} hasn't marked any availability in the next 7 days. You can still challenge them — choose any date below.
                      </span>
                    </div>
                  ) : null}
                  <div className="grid grid-cols-4 gap-2">
                    {(availableDays.length > 0 ? availableDays : nextWeekDays).map((day) => {
                      const isSelected = field.value?.toDateString() === day.toDateString();
                      return (
                        <button
                          key={day.toISOString()}
                          type="button"
                          data-testid={`button-date-${format(day, "yyyy-MM-dd")}`}
                          onClick={() => field.onChange(day)}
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
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Location Dropdown */}
            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    Location
                  </FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-location" className="h-11">
                        <SelectValue placeholder="Select a location..." />
                      </SelectTrigger>
                    </FormControl>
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
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Message (Optional)</FormLabel>
                  <FormControl>
                    <Textarea 
                      data-testid="input-challenge-notes"
                      placeholder="e.g. 'I'll bring the balls. Does 6pm work?'"
                      className="resize-none"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Summary */}
            {selectedDate && form.watch("location") && (
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 text-sm">
                <p className="font-medium text-primary">Challenge Summary</p>
                <p className="text-muted-foreground mt-1">
                  {format(selectedDate, "EEEE, MMMM d")} · {form.watch("location") === "Other" ? "TBD Location" : form.watch("location") + " Park"}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button 
                data-testid="button-send-challenge"
                type="submit" 
                disabled={createMatch.isPending}
                className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1"
              >
                {createMatch.isPending ? "Sending..." : "Send Challenge"}
                {!createMatch.isPending && <ChevronRight className="h-4 w-4" />}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
