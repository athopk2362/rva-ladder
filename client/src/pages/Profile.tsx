import { useProfile, useUpdateProfile } from "@/hooks/use-profiles";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertProfileSchema } from "@shared/schema";
import { Loader2, Save } from "lucide-react";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

const profileFormSchema = insertProfileSchema.pick({
  bio: true,
  handedness: true,
  backhand: true,
  matchPreference: true,
  preferredCourt: true,
  preferredCourtOther: true,
}).extend({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
});

export default function Profile() {
  const { user } = useAuth();
  const { data: profile, isLoading } = useProfile("me");
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();

  const form = useForm<z.infer<typeof profileFormSchema>>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      bio: "",
      handedness: "right",
      backhand: "2h",
      matchPreference: "pro_set",
      preferredCourt: "Flexible",
      preferredCourtOther: "",
    },
    values: profile ? {
      firstName: user?.firstName || "",
      lastName: user?.lastName || "",
      bio: profile.bio || "",
      handedness: profile.handedness || "right",
      backhand: profile.backhand || "2h",
      matchPreference: profile.matchPreference || "pro_set",
      preferredCourt: profile.preferredCourt || "Flexible",
      preferredCourtOther: profile.preferredCourtOther || "",
    } : undefined
  });

  // Populate name fields from the auth cache (useProfile("me") is disabled in the hook,
  // so we can't rely on the profile query for user-table fields).
  useEffect(() => {
    if (user?.firstName) form.setValue("firstName", user.firstName);
    if (user?.lastName)  form.setValue("lastName",  user.lastName);
  }, [user?.firstName, user?.lastName]);

  async function onSubmit(values: z.infer<typeof profileFormSchema>) {
    const { firstName, lastName, ...profileFields } = values;
    // Update name on users table
    await fetch("/api/user", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ firstName, lastName }),
    });
    // Refresh the cached user so the header name updates immediately
    await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    // Update profile fields
    await updateProfile.mutateAsync(profileFields);
  }

  if (isLoading) return <div className="flex justify-center p-8"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header Profile Card */}
      <Card className="border-none shadow-lg overflow-hidden">
        <div className="h-32 bg-primary relative">
          <div className="absolute -bottom-12 left-8">
            <Avatar className="h-24 w-24 border-4 border-background shadow-md">
              <AvatarImage src={user?.profileImageUrl} />
              <AvatarFallback className="text-2xl bg-muted text-muted-foreground">
                {user?.firstName?.[0]}
              </AvatarFallback>
            </Avatar>
          </div>
        </div>
        <CardContent className="pt-16 pb-6 px-8 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-display font-bold">{user?.firstName} {user?.lastName}</h1>
            <p className="text-muted-foreground flex items-center gap-2">
              {user?.email} 
              {profile?.rank && <Badge className="bg-accent text-accent-foreground hover:bg-accent/90">Rank #{profile.rank}</Badge>}
            </p>
          </div>
          <div className="text-right hidden sm:block">
             <div className="text-sm text-muted-foreground uppercase tracking-wider font-bold">Current Record</div>
             <div className="text-2xl font-mono font-bold">5 - 2</div>
          </div>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Edit Profile</CardTitle>
              <CardDescription>Update your player details and preferences.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>First Name</FormLabel>
                          <FormControl>
                            <Input placeholder="First name" {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Last Name</FormLabel>
                          <FormControl>
                            <Input placeholder="Last name" {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="handedness"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Handedness</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value || 'right'}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="right">Right Handed</SelectItem>
                              <SelectItem value="left">Left Handed</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="backhand"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Backhand Style</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value || '2h'}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="1h">One-Handed</SelectItem>
                              <SelectItem value="2h">Two-Handed</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="matchPreference"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Preferred Match Format</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value || 'pro_set'}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select format" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="pro_set">Pro Set (8 games)</SelectItem>
                              <SelectItem value="two_set">Two Sets (Best of 3)</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="preferredCourt"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Preferred Court</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value || 'Flexible'}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select court" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="Byrd">Byrd Park</SelectItem>
                              <SelectItem value="Battery">Battery Park</SelectItem>
                              <SelectItem value="Flexible">Flexible</SelectItem>
                              <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {form.watch("preferredCourt") === "Other" && (
                    <FormField
                      control={form.control}
                      name="preferredCourtOther"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Other Court Name</FormLabel>
                          <FormControl>
                            <Input placeholder="Enter your preferred court..." {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  <FormField
                    control={form.control}
                    name="bio"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bio</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Tell us about your tennis experience..." 
                            className="resize-none min-h-[100px]"
                            {...field}
                            value={field.value || ''}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button type="submit" className="w-full sm:w-auto" disabled={updateProfile.isPending}>
                    {updateProfile.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save Changes
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
        
        <div className="space-y-6">
           {/* Stats Card */}
           <Card>
             <CardHeader>
               <CardTitle>Season Stats</CardTitle>
             </CardHeader>
             <CardContent className="space-y-4">
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="text-muted-foreground">Matches Played</span>
                  <span className="font-bold">7</span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="text-muted-foreground">Sets Won</span>
                  <span className="font-bold">11</span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="text-muted-foreground">Games Won</span>
                  <span className="font-bold">84</span>
                </div>
             </CardContent>
           </Card>
        </div>
      </div>
    </div>
  );
}
