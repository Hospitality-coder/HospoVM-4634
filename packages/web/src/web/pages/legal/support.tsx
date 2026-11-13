import { H2, LegalLayout, List, SUPPORT_EMAIL } from "./layout";

export default function Support() {
  return (
    <LegalLayout eyebrow="Support" title="Help with OT Group">
      <p>
        OT Group is the team app for Oriental Teahouse Group. If something isn&apos;t working, talk to your venue manager or email{" "}
        <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we&apos;ll get back to you.
      </p>

      <H2>Signing in</H2>
      <List
        items={[
          "Sign in with your full legal name exactly as your manager entered it (capital letters don't matter), and the password your manager gave you.",
          "Forgot your password? Ask your venue manager or an administrator — they can set a new one for you straight away.",
          "There is no public sign-up: accounts are created by Oriental Teahouse Group administrators for team members.",
        ]}
      />

      <H2>Notifications</H2>
      <List
        items={[
          "Allow notifications when the app asks. You can change this later in your phone's Settings → Notifications → OT Group.",
          "To stop alerts from one chat group, open the group and tap Alerts on → Muted.",
          "No alert appears while you already have that chat open.",
        ]}
      />

      <H2>Your account</H2>
      <List
        items={[
          "Update your mobile number in More → My account.",
          <>To delete your account, go to More → My account → Delete my account, or read <a className="underline" href="/delete-account">deleting your account</a>.</>,
          <>Read our <a className="underline" href="/privacy">privacy policy</a>.</>,
        ]}
      />

      <H2>Contact</H2>
      <p>
        Email: <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        <br />
        Oriental Teahouse Group, Melbourne, Victoria, Australia
      </p>
    </LegalLayout>
  );
}
