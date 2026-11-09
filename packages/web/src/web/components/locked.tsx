import { Link } from "wouter";
import { Lock, ShieldOff, Compass } from "lucide-react";
import { Card } from "./ui/kit";

const COPY = {
  onboarding: { icon: Lock, title: "Unlocks when onboarding is complete", body: "Finish every step on your onboarding path. Once your manager approves it, this area opens up." },
  permission: { icon: ShieldOff, title: "You don't have access here", body: "Your administrator controls which areas you can see. Ask them if you need access." },
  admin: { icon: ShieldOff, title: "Administrators only", body: "This area is reserved for the group administrator." },
  missing: { icon: Compass, title: "Page not found", body: "That page doesn't exist — it may have moved." },
};

export function Locked({ reason }: { reason: keyof typeof COPY }) {
  const c = COPY[reason];
  const Icon = c.icon;
  return (
    <Card className="mx-auto mt-10 max-w-lg p-10 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-paper-2 text-gold">
        <Icon className="size-6" />
      </div>
      <h2 className="font-display mt-4 text-[28px] font-semibold">{c.title}</h2>
      <p className="mt-2 text-[13.5px] text-mute">{c.body}</p>
      <Link href={reason === "onboarding" ? "/onboarding" : "/"} className="mt-6 inline-flex h-9 items-center rounded-[10px] bg-ink px-4 text-[13px] font-medium text-[#f3ebdf] hover:bg-ink-2">
        {reason === "onboarding" ? "Back to my onboarding" : "Go home"}
      </Link>
    </Card>
  );
}
