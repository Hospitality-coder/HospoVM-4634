import { useParams } from "wouter";
import { Sparkles, UtensilsCrossed, ChefHat, BarChart3, Bot, HeartHandshake, Check } from "lucide-react";
import { MODULES, type ModuleKey } from "../../shared/modules";
import { Card, Pill, Reveal } from "@/components/ui/kit";
import { Locked } from "@/components/locked";

const DETAIL: Partial<Record<ModuleKey, { icon: typeof Sparkles; blurb: string; points: string[] }>> = {
  operations: {
    icon: UtensilsCrossed,
    blurb: "Floor plans, service run sheets and maintenance logs for each venue.",
    points: ["Live floor plan with SevenRooms bookings", "Shift handover notes", "Equipment & maintenance tickets", "Daily ops report to Monday.com"],
  },
  catering: {
    icon: ChefHat,
    blurb: "Quotes, menus and production sheets for functions and Flex Catering orders.",
    points: ["Flex Catering order sync", "Function quotes & deposits", "Kitchen production sheets", "Delivery & pickup scheduling"],
  },
  cogs: {
    icon: BarChart3,
    blurb: "Recipe costing and food & beverage cost-of-goods against Nomni sales.",
    points: ["Recipe cards with live costing", "Theoretical vs actual COGS", "Menu engineering matrix", "Supplier price-change alerts"],
  },
  ai_reports: {
    icon: Bot,
    blurb: "Ask questions of your group's numbers in plain English and get weekly briefs.",
    points: ["Weekly performance brief per venue", "Anomaly alerts on sales & labour", "Natural-language questions", "Export to Excel & Google Drive"],
  },
  crm: {
    icon: HeartHandshake,
    blurb: "Guest profiles and loyalty across Oriental Teahouse and David's.",
    points: ["Unified guest profiles from SevenRooms", "Visit history & preferences", "Loyalty points & rewards", "Birthday & win-back campaigns"],
  },
};

export default function Soon() {
  const { key } = useParams<{ key: string }>();
  const mod = MODULES.find((m) => m.key === key && m.phase === 2);
  if (!mod) return <Locked reason="missing" />;
  const d = DETAIL[mod.key];
  const Icon = d?.icon ?? Sparkles;
  return (
    <div className="mx-auto max-w-3xl">
      <Reveal>
        <div className="relative overflow-hidden rounded-[18px] bg-ink p-8 text-[#f3ebdf] md:p-12">
          <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-cinnabar/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 size-60 rounded-full bg-gold/20 blur-3xl" />
          <div className="relative">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-[14px] bg-white/10 text-gold"><Icon className="size-6" /></span>
              <Pill tone="gold">Phase 2 · Coming soon</Pill>
            </div>
            <h1 className="font-display text-[40px] leading-[1.05] font-semibold md:text-[52px]">{mod.label}</h1>
            <p className="mt-3 max-w-xl text-[14.5px] text-[#f3ebdf]/70">{d?.blurb}</p>
          </div>
        </div>
      </Reveal>
      <Reveal i={1}>
        <Card className="mt-5 p-6">
          <div className="mb-4 flex items-center gap-3"><span className="eyebrow">What's planned</span><span className="gold-rule" /></div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {d?.points.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-[13.5px]">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-jade-soft text-jade"><Check className="size-3" /></span>
                {p}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[12.5px] text-mute">This module is included in your $149/month plan and will switch on automatically when it ships. Permissions for it can already be set under Users.</p>
        </Card>
      </Reveal>
    </div>
  );
}
