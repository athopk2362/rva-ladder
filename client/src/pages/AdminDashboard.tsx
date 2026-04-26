import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, Swords, Mail, KeyRound } from "lucide-react";

export default function AdminDashboard() {
  const cards = [
    {
      href: "/admin/matches",
      icon: Swords,
      title: "Match Management",
      description: "View all matches, report scores, and adjudicate disputes",
    },
    {
      href: "/admin/messages",
      icon: Mail,
      title: "Send Messages",
      description: "Broadcast announcements or send direct messages to players",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-accent" />
          Tennis Chair Admin
        </h1>
        <p className="text-muted-foreground mt-1">Manage the league ladder, matches, and communications</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((card) => (
          <Link key={card.href} href={card.href}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <card.icon className="h-5 w-5 text-primary" />
                  {card.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{card.description}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
