import { useState } from "react";
import { useSendMessage, useAdminSentMessages } from "@/hooks/use-messages";
import { useLadder } from "@/hooks/use-ladder";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Mail, Megaphone, Send, ArrowLeft, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { format } from "date-fns";

export default function AdminMessages() {
  const sendMessage = useSendMessage();
  const { data: sentMessages, isLoading: sentLoading } = useAdminSentMessages();
  const { data: players } = useLadder();

  const [mode, setMode] = useState<"broadcast" | "direct">("broadcast");
  const [toUserId, setToUserId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  async function handleSend() {
    await sendMessage.mutateAsync({
      toUserId: mode === "direct" ? toUserId : undefined,
      subject,
      body,
    });
    setSubject("");
    setBody("");
    setToUserId("");
  }

  const canSend = subject.trim() && body.trim() && (mode === "broadcast" || toUserId);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-display font-bold flex items-center gap-3">
            <Mail className="h-8 w-8 text-accent" />
            Messages
          </h1>
          <p className="text-muted-foreground mt-1">Send announcements or direct messages to players</p>
        </div>
      </div>

      {/* Compose */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Compose Message</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Mode toggle */}
          <div className="flex gap-2 p-1 bg-muted rounded-xl">
            <button
              type="button"
              onClick={() => setMode("broadcast")}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${mode === "broadcast" ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Megaphone className="h-4 w-4" />
              Broadcast to All
            </button>
            <button
              type="button"
              onClick={() => setMode("direct")}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${mode === "direct" ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Mail className="h-4 w-4" />
              Direct Message
            </button>
          </div>

          {/* Player picker for direct messages */}
          {mode === "direct" && (
            <div>
              <label className="text-sm font-medium mb-1 block">To</label>
              <Select value={toUserId} onValueChange={setToUserId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a player" />
                </SelectTrigger>
                <SelectContent>
                  {players?.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} {p.profile?.rank ? `(#${p.profile.rank})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <label className="text-sm font-medium mb-1 block">Subject</label>
            <Input
              value={subject}
              onChange={e => setSubject(e.target.value)}
              placeholder="Message subject"
            />
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Message</label>
            <Textarea
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="Write your message..."
              rows={5}
            />
          </div>

          <Button
            onClick={handleSend}
            disabled={!canSend || sendMessage.isPending}
            className="w-full"
          >
            <Send className="h-4 w-4 mr-2" />
            {sendMessage.isPending ? "Sending..." : mode === "broadcast" ? "Send to All Players" : "Send Message"}
          </Button>
        </CardContent>
      </Card>

      {/* Sent Messages */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Sent Messages</h2>
        {sentLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : !sentMessages?.length ? (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              No messages sent yet
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {sentMessages.map(msg => (
              <Card key={msg.id}>
                <CardContent className="py-3">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold">{msg.subject}</h3>
                    <Badge variant="outline" className={`text-[10px] ${msg.toUserId ? "border-blue-300 text-blue-700 bg-blue-50" : "border-amber-300 text-amber-700 bg-amber-50"}`}>
                      {msg.toUserId ? "Direct" : "Broadcast"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2">{msg.body}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(new Date(msg.createdAt!), "MMM d, yyyy 'at' h:mm a")}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
