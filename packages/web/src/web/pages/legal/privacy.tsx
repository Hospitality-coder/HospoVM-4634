import { H2, LegalLayout, List, SUPPORT_EMAIL, UPDATED } from "./layout";

export default function Privacy() {
  return (
    <LegalLayout eyebrow="Privacy policy" title="Your privacy in OT Group">
      <p className="text-[13px] text-mute">Last updated {UPDATED}</p>
      <p>
        OT Group is the internal team app and website of Oriental Teahouse Group (Oriental Teahouse South Yarra, Oriental Teahouse CBD and
        David&apos;s). It is only for our team members — accounts are created by our administrators and there is no public sign-up. This policy
        explains what we collect, why, and the choices you have. We handle personal information in line with the Australian Privacy Act 1988
        and the Australian Privacy Principles.
      </p>

      <H2>What we collect</H2>
      <List
        items={[
          <><b>Account details</b> — your full name (used to sign in), role, position, venue(s), and optionally an email address.</>,
          <><b>Contact details</b> — the mobile number you or your manager add, shown to people in your chat groups and to managers so they can reach you about shifts.</>,
          <><b>Employment and work records</b> — rosters and shifts, employment type, start date, pay rate (visible only to authorised managers), onboarding steps, training progress, certificates and compliance records, and checklists you complete.</>,
          <><b>Messages</b> — team chat messages and which announcements you have read.</>,
          <><b>Device information</b> — when you turn on notifications, a push token for your phone or browser and a short device description (for example &ldquo;iPhone · OT Group app&rdquo;).</>,
          <><b>Basic usage statistics</b> — anonymous, cookie-free page and screen counts that help us keep the app working well. They are not used to identify you.</>,
        ]}
      />

      <H2>How we use it</H2>
      <List
        items={[
          "To run our venues: rosters, training, compliance, stock, checklists and team communication.",
          "To send you notifications for new chat messages and announcements (you can mute any chat group or turn notifications off).",
          "To keep accounts secure and to meet our legal obligations as an employer.",
        ]}
      />
      <p>We do not sell your information, we do not show advertising, and we do not use your information to track you across other apps or websites.</p>

      <H2>Who can see it</H2>
      <p>
        Access follows your role. Team members see their own records, their chat groups and shared team content. Managers and administrators
        see the records they need to run the venues. Sensitive figures (such as pay rates and sales) are limited to the people our
        administrators allow.
      </p>
      <p>We use trusted service providers to operate the app, who process information only on our behalf:</p>
      <List
        items={[
          "Hosting and database providers that store the app and its data.",
          "Apple Push Notification service, Google Firebase Cloud Messaging and Expo, which deliver notifications to your phone.",
        ]}
      />
      <p>Some of these providers may store data outside Australia. We only use providers with appropriate security safeguards.</p>

      <H2>How long we keep it</H2>
      <p>
        We keep your account while you work with us. Work records (for example past shifts and compliance records) are kept for as long as
        Australian employment and tax laws require. Device push tokens are removed when you sign out of the app, turn notifications off, or
        delete your account.
      </p>

      <H2>Your choices</H2>
      <List
        items={[
          "View and update your phone number and notification settings on the My account screen.",
          "Mute any chat group, or turn notifications off for a device, at any time.",
          <>Delete your account from the app (More → My account → Delete my account) or see <a className="underline" href="/delete-account">how to delete your account</a>.</>,
          <>Ask for a copy of your information or a correction by emailing <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</>,
        ]}
      />

      <H2>Security</H2>
      <p>
        Connections are encrypted, passwords are stored as one-way hashes, and sign-in tokens on phones are kept in the device&apos;s secure
        storage. No system is perfectly secure, so please keep your password private.
      </p>

      <H2>Children</H2>
      <p>OT Group is a workplace app for our team and is not directed at children.</p>

      <H2>Contact and complaints</H2>
      <p>
        Questions or concerns? Email <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. If you are not satisfied
        with our response, you can contact the Office of the Australian Information Commissioner (oaic.gov.au).
      </p>
      <p>We may update this policy from time to time. The date at the top shows when it last changed.</p>
    </LegalLayout>
  );
}
