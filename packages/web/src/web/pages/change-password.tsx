import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useChangePassword } from "@/queries/me";
import { signOut } from "@/lib/auth";
import { Button, Card, Field, Input } from "@/components/ui/kit";
import { MIN_PASSWORD } from "../../shared/passwords";

export default function ChangePassword() {
  const change = useChangePassword();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm.length > 0 && next !== confirm;

  return (
    <div className="paper-texture flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md p-8">
        <div className="grid size-12 place-items-center rounded-full bg-gold-soft text-[#7d5f26]">
          <KeyRound className="size-5" />
        </div>
        <div className="eyebrow mt-5">First sign in</div>
        <h1 className="font-display mt-1 text-[32px] font-semibold leading-tight">Choose your own password</h1>
        <p className="mt-1 text-[13px] text-mute">Your admin asked you to pick your own password. Replace the one they gave you with one only you know.</p>
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (mismatch || next.length < MIN_PASSWORD) return;
            change.mutate({ currentPassword: cur, newPassword: next });
          }}
        >
          <Field label="Password you were given">
            <Input type="password" required value={cur} onChange={(e) => setCur(e.target.value)} />
          </Field>
          <Field label="New password" hint={`At least ${MIN_PASSWORD} characters.`}>
            <Input type="password" required minLength={MIN_PASSWORD} value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="Confirm new password">
            <Input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          {mismatch && <p className="text-[12px] text-cinnabar">Passwords don't match.</p>}
          <div className="flex items-center justify-between pt-2">
            <button type="button" onClick={() => signOut()} className="text-[12.5px] text-mute hover:text-ink">
              Sign out
            </button>
            <Button type="submit" loading={change.isPending} disabled={mismatch || next.length < MIN_PASSWORD}>
              Save password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
