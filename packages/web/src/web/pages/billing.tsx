import { useState } from "react";
import { Check, CreditCard, KeyRound, RefreshCw, ExternalLink, LogOut, ShieldCheck, UserCog } from "lucide-react";
import { useBillingStatus, useCheckout, usePortal, useRedeemCode, useRefreshBilling } from "@/queries/billing";
import { useMe } from "@/lib/me";
import { signOut } from "@/lib/auth";
import { shortDate } from "@/lib/format";
import { Button, Card, ErrorNote, Input, Loading, PageHeader, Pill, Reveal } from "@/components/ui/kit";
import { inApp } from "@/lib/app-mode";

const FEATURES = [
  "All three venues under one login",
  "Rosters, labour % and progress tracking",
  "Inventory, par levels and stock movements",
  "Training, onboarding journeys & certificates",
  "Announcements, SOPs, chat and checklists",
  "Phase 2 modules as they ship",
];

function PlanCard() {
  const status = useBillingStatus();
  const checkout = useCheckout();
  const portal = usePortal();
  const refresh = useRefreshBilling();
  const s = status.data;
  const returnUrl = `${window.location.origin}/billing`;
  const amount = s?.plan?.amount ?? 0;
  const free = s?.mode === "free" || amount === 0;

  return (
    <Card className="ink-panel overflow-hidden border-0 p-7">
      <div className="flex items-center gap-3">
        <span className="text-[10.5px] font-semibold uppercase tracking-[.2em] text-gold">Group plan</span>
        <span className="h-px w-10 bg-gold" />
      </div>
      <div className="mt-4 flex items-end gap-2">
        <span className="font-display text-[64px] leading-none font-semibold text-white">${amount}</span>
        <span className="pb-2 text-[13px] text-[#c9bcaa]">{free ? "AUD · free for the whole group" : "AUD / month · flat for the group"}</span>
      </div>
      <ul className="mt-6 space-y-2.5">
        {FEATURES.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-[13px] text-[#e8dfd2]">
            <Check className="mt-0.5 size-4 shrink-0 text-gold" /> {f}
          </li>
        ))}
      </ul>
      {status.isLoading ? (
        <Loading className="py-6" />
      ) : s?.active ? (
        <div className="mt-7 space-y-3">
          <div className="flex items-center gap-2 rounded-[10px] bg-white/[0.06] px-3 py-2.5 text-[13px] text-white">
            <ShieldCheck className="size-4 text-[#7fc4a6]" />
            {s.mode === "free" ? "Included — no subscription needed" : s.mode === "code" ? `Founders access — free, permanent${s.grantedAt ? ` · since ${shortDate(s.grantedAt)}` : ""}` : "Subscription active"}
          </div>
          {s.mode === "subscription" && (
            <Button variant="secondary" loading={portal.isPending} icon={<ExternalLink className="size-4" />} onClick={() => portal.mutate({ returnUrl }, { onSuccess: (r) => r.url && (window.location.href = r.url) })}>
              Manage billing
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-7 flex flex-wrap gap-2">
          <Button
            size="lg"
            loading={checkout.isPending}
            icon={<CreditCard className="size-4" />}
            onClick={() => checkout.mutate({ returnUrl }, { onSuccess: (r) => r.url && (window.location.href = r.url) })}
          >
            Subscribe — ${amount}/mo
          </Button>
          <Button size="lg" variant="ghost" className="text-[#e8dfd2] hover:bg-white/5" loading={refresh.isPending} icon={<RefreshCw className="size-4" />} onClick={() => refresh.mutate({})}>
            I've paid — refresh
          </Button>
        </div>
      )}
    </Card>
  );
}

function SeatsCard() {
  const status = useBillingStatus();
  const seats = status.data?.seats;
  return (
    <Card className="p-6">
      <div className="flex items-center gap-2">
        <UserCog className="size-4 text-gold" />
        <span className="eyebrow">Admin seats</span>
      </div>
      {status.isLoading || !seats ? (
        <Loading className="py-6" />
      ) : (
        <>
          <p className="mt-2 text-[13px] text-mute">
            Managers and staff are always unlimited. {seats.included} administrator {seats.included === 1 ? "is" : "are"} included; extra admins are billed per seat.
          </p>
          <dl className="mt-4 divide-y divide-line text-[13px]">
            <div className="flex justify-between py-2.5"><dt className="text-mute">Administrators</dt><dd className="font-medium">{seats.admins}</dd></div>
            <div className="flex justify-between py-2.5"><dt className="text-mute">Included</dt><dd className="font-medium">{seats.included}</dd></div>
            <div className="flex justify-between py-2.5"><dt className="text-mute">Price per extra admin</dt><dd className="font-medium">${seats.extraPrice}/mo each</dd></div>
            <div className="flex justify-between py-2.5"><dt className="text-mute">Additional seats in use</dt><dd className="font-medium">{seats.extra}</dd></div>
            <div className="flex justify-between pt-3"><dt className="font-semibold">Monthly total</dt><dd className="font-display text-[22px] font-semibold">${seats.monthlyTotal} {seats.currency}</dd></div>
          </dl>
        </>
      )}
    </Card>
  );
}

function RedeemCard() {
  const redeem = useRedeemCode();
  const [code, setCode] = useState("");
  return (
    <Card className="p-6">
      <div className="flex items-center gap-2">
        <KeyRound className="size-4 text-gold" />
        <span className="eyebrow">Have an access code?</span>
      </div>
      <p className="mt-2 text-[13px] text-mute">Enter a founders code to unlock the whole group for free. Each code works once.</p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) redeem.mutate({ code });
        }}
      >
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="OTG-XXXX-XXXX" className="h-10 font-mono tracking-wider" />
        <Button type="submit" variant="ink" className="h-10" loading={redeem.isPending}>
          Redeem
        </Button>
      </form>
      {redeem.error && <div className="mt-3"><ErrorNote error={redeem.error} /></div>}
    </Card>
  );
}

/** Admin billing page inside the app. */
export default function Billing() {
  const status = useBillingStatus();
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Billing" subtitle="Every venue, manager and staff member is included. Only additional admin seats are billed." actions={status.data && <Pill tone={status.data.active ? "jade" : "red"}>{status.data.active ? (status.data.mode === "free" ? "Free plan" : "Active") : "Inactive"}</Pill>} />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Reveal i={0}><PlanCard /></Reveal>
        <Reveal i={1}>
          <div className="space-y-5">
            <SeatsCard />
            {status.data && status.data.mode !== "code" && status.data.mode !== "free" && <RedeemCard />}
          </div>
        </Reveal>
      </div>
    </div>
  );
}

/** Full-screen gate shown when the group subscription is inactive. */
export function Paywall() {
  const me = useMe();
  return (
    <div className="paper-texture min-h-screen px-5 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 flex items-center justify-between">
          <div className="rounded-[10px] bg-ink px-3 py-2">
            <img src="/images/ot-logo.png" alt="Oriental Teahouse" className="h-7 w-auto" />
          </div>
          <button onClick={() => signOut()} className="flex items-center gap-2 text-[12.5px] text-mute hover:text-ink">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
        {inApp ? (
          <Card className="mx-auto max-w-lg p-10 text-center">
            <h1 className="font-display text-[32px] font-semibold">The workspace is paused</h1>
            <p className="mt-2 text-[13.5px] text-mute">OT Group isn't active for your team right now. Please contact your administrator.</p>
          </Card>
        ) : me.role === "admin" ? (
          <>
            <div className="mb-2 flex items-center gap-3">
              <span className="eyebrow">Activate the group</span>
              <span className="gold-rule" />
            </div>
            <h1 className="font-display text-[44px] leading-[1.05] font-semibold">Unlock Oriental Teahouse Group</h1>
            <p className="mt-2 max-w-xl text-[14px] text-mute">Subscribe once for every venue and every team member, or redeem your founders code.</p>
            <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
              <Reveal i={0}><PlanCard /></Reveal>
              <Reveal i={1}><RedeemCard /></Reveal>
            </div>
          </>
        ) : (
          <Card className="mx-auto max-w-lg p-10 text-center">
            <h1 className="font-display text-[32px] font-semibold">The workspace is paused</h1>
            <p className="mt-2 text-[13.5px] text-mute">The group subscription isn't active right now. Your administrator can reactivate it from Billing.</p>
          </Card>
        )}
      </div>
    </div>
  );
}
