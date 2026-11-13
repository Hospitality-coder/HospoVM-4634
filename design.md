# Oriental Teahouse Group — Design System

## Mood
Premium teahouse back-of-house. Ink, rice paper, cinnabar seal, fine gold linework. Calm and confident — dense data presented with editorial restraint.

## Colour
| Token | Hex | Use |
|---|---|---|
| ink | #15110E | Sidebar, primary text, dark cards |
| ink-2 | #231C17 | Hover/raised on ink |
| paper | #F4EEE3 | App background |
| paper-2 | #EBE3D4 | Muted panels, table stripes |
| card | #FFFCF6 | Cards |
| line | #E0D5C2 | Borders / hairlines |
| cinnabar | #D7261E | Primary accent (Oriental Teahouse red), CTAs, active nav |
| cinnabar-soft | #F7DDD6 | Red tint backgrounds |
| gold | #B8924A | Hairline accents, highlights, progress |
| jade | #2F6B57 | Success / on target |
| amber | #C98A1B | Warning |
| navy | #160F3F | David's brand accent |
| muted | #7A6E62 | Secondary text |

Venue accent: Oriental Teahouse venues → cinnabar; David's → navy (with red seal). Applied via `--venue` CSS var.

## Typography
- Display: **Cormorant Garamond** 600/700 — page titles, big numbers, card headings.
- UI/body: **Poppins** 400/500/600 — everything else. 13–14px base in data views.
- Eyebrow labels: Poppins 600, 10.5px, letter-spacing .16em, uppercase, muted.

## Layout
- Fixed ink sidebar 248px (collapses to drawer on mobile) with logo, venue switcher, grouped nav, user chip.
- Content: max 1440px, 28px gutters; top bar with page title in Cormorant + date + actions.
- Cards: `card` bg, 1px `line` border, radius 14px, no heavy shadow. One hero card per page may be ink with gold hairline.
- Thin gold rule (1px, 40px wide) under section eyebrows.

## Components
- Buttons: primary cinnabar fill; secondary outline ink; ghost. Radius 10px, 36px tall.
- Pills/status: soft tinted bg + saturated text (jade/amber/cinnabar).
- Tables: hairline rows, sticky header in paper-2, numeric right-aligned tabular-nums.
- Roster grid: staff rows × 7 day columns, shift blocks tinted by station.
- Journey path: winding SVG path with circular step nodes (done = jade check, current = cinnabar ring pulse, locked = paper-2).
- Locked areas: lock icon + "Unlocks when onboarding is complete".

## Motion
Staggered fade-up on page load (motion, 40ms stagger). Path nodes pop in sequence. No gratuitous hover animation.

## Mobile app (v2.0, "OT Group", packages/mobile)
- Hybrid: native sign-in, Home, Chat, Announcements, Shifts, Checklists, More/My account; all other modules open the website in a WebView (`app/web.tsx`, `components/site-view.tsx`) already signed in, in "app mode" (no sidebar, no billing).
- Palette from `constants/theme.ts`: ink #15110E, paper #F4EEE3, card #FFFCF6, line #E0D5C2, cinnabar #D7261E, gold #B8924A, jade #2F6B57, muted #7A6E62.
- Tab bar: height 60 + max(bottom inset, 8) so labels never clip.
- No billing anywhere in the app (Apple 3.1.1). Account deletion in-app (More → My account), confirmed with password.
- Push: Expo push tokens (`device_push_tokens`), dead tokens pruned; Android channel "chat". Android needs `google-services.json` before `android.googleServicesFile` is added.
- `packages/mobile/jsconfig.json` exists because typescript 7 rc (tsgo) has no JS API, so Metro can't read tsconfig `paths`; jsconfig gives Metro the `@/*` alias. Keep it.
- App ID `au.com.orientalteahouse.otgroup` (permanent). Store assets and steps: /home/user/store (PUBLISHING.md, listing.md).
