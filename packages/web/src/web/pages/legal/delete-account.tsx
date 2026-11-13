import { H2, LegalLayout, List, SUPPORT_EMAIL } from "./layout";

export default function DeleteAccount() {
  return (
    <LegalLayout eyebrow="Account deletion" title="Deleting your OT Group account">
      <p>You can delete your OT Group account at any time, directly in the app.</p>

      <H2>In the app</H2>
      <List
        items={[
          "Open OT Group and sign in.",
          "Tap More → My account.",
          "Tap Delete my account, enter your password and confirm.",
        ]}
      />
      <p>Your account is deleted straight away and you are signed out on every device.</p>

      <H2>Without the app</H2>
      <p>
        Email <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20OT%20Group%20account`}>{SUPPORT_EMAIL}</a> from
        the address we have for you (or ask your venue manager) with the subject &ldquo;Delete my OT Group account&rdquo; and your full name. We
        will confirm once it&apos;s done, within 30 days.
      </p>

      <H2>What is deleted</H2>
      <List
        items={[
          "Your sign-in details and password, and every signed-in session.",
          "Your mobile number and email address.",
          "Every phone and browser connected for notifications, and your chat group memberships.",
        ]}
      />

      <H2>What we keep, and for how long</H2>
      <p>
        Work records connected to your employment — such as past rosters and shifts, completed checklists, training and compliance records —
        are kept under your name for as long as Australian employment and tax laws require (generally up to 7 years), and are then removed. Our
        administrators can remove them sooner when they are no longer needed.
      </p>
    </LegalLayout>
  );
}
