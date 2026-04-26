import { useMessages, useMarkMessageRead } from "@/hooks/use-messages";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Mail, MailOpen, Megaphone, Loader2 } from "lucide-react";
import { format } from "date-fns";

export default function Messages() {
  const { data: messages, isLoading } = useMessages();
  const markRead = useMarkMessageRead();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold flex items-center gap-3">
          <Mail className="h-8 w-8 text-accent" />
          Messages
        </h1>
        <p className="text-muted-foreground mt-1">Announcements and messages from the Tennis Chair</p>
      </div>

      {!messages?.length ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Mail className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>No messages yet</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {messages.map((msg) => {
            const isUnread = msg.toUserId && !msg.isRead;
            return (
              <Card
                key={msg.id}
                className={`transition-colors ${isUnread ? "border-primary/30 bg-primary/5" : ""}`}
                onClick={() => {
                  if (isUnread) markRead.mutate(msg.id);
                }}
              >
                <CardContent className="py-4">
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg mt-0.5 ${msg.toUserId ? "bg-primary/10" : "bg-amber-100"}`}>
                      {msg.toUserId ? (
                        isUnread ? <Mail className="h-4 w-4 text-primary" /> : <MailOpen className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <Megaphone className="h-4 w-4 text-amber-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className={`text-sm font-semibold truncate ${isUnread ? "text-foreground" : "text-muted-foreground"}`}>
                          {msg.subject}
                        </h3>
                        {!msg.toUserId && (
                          <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700 bg-amber-50 flex-shrink-0">
                            Announcement
                          </Badge>
                        )}
                        {isUnread && (
                          <Badge className="text-[10px] flex-shrink-0">New</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">{msg.body}</p>
                      <p className="text-xs text-muted-foreground mt-2">
                        From {msg.from.firstName} {msg.from.lastName} &middot; {format(new Date(msg.createdAt!), "MMM d, yyyy 'at' h:mm a")}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
