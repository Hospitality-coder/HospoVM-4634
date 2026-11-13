/**
 * Website paths ↔ app screens. Native screens: Home, Chat, Announcements, Shifts, Checklists, Account.
 * Everything else opens the website inside the app (app/web.tsx).
 */
export type AppHref = string;

export function hrefForWebPath(path: string): AppHref {
  const [pathname, rest = ""] = path.split(/(?=[?#])/);
  const p = pathname || "/";
  if (p === "/" || p === "/login") return "/";
  if (p === "/chat") {
    const g = rest.match(/[?&]g=(\d+)/)?.[1];
    return g ? `/chat/${g}` : "/chat";
  }
  if (p.startsWith("/announcements")) return "/announcements";
  if (p === "/checklists") return "/checklists";
  if (p === "/account") return "/account";
  if (p === "/billing") return "/";
  return webHref(`${p}${rest.startsWith("?") ? rest : ""}`);
}

/** Open a website path inside the app. */
export function webHref(path: string): AppHref {
  return `/web?path=${encodeURIComponent(path)}`;
}

/** Page titles for the in-app website screens. */
const TITLES: [RegExp, string][] = [
  [/^\/roster/, "Roster"],
  [/^\/staff\/./, "Staff member"],
  [/^\/staff/, "Staff & Progress"],
  [/^\/onboarding\/review/, "Onboarding Tracker"],
  [/^\/onboarding/, "My onboarding"],
  [/^\/training\/./, "Course"],
  [/^\/training/, "Training"],
  [/^\/compliance/, "Compliance"],
  [/^\/inventory/, "Inventory & Stock"],
  [/^\/checklists/, "Manage checklists"],
  [/^\/events/, "Functions & Events"],
  [/^\/announcements/, "Announcements"],
  [/^\/procedures/, "Procedures & SOPs"],
  [/^\/sales/, "Sales & Revenue"],
  [/^\/admin\/users/, "Users & Access"],
  [/^\/admin\/onboarding/, "Onboarding Builder"],
  [/^\/admin\/settings/, "Group Settings"],
  [/^\/admin\/integrations/, "Integrations"],
  [/^\/$/, "Group Dashboard"],
  [/^\/soon/, "Coming soon"],
];

export function titleForWebPath(path: string) {
  return TITLES.find(([re]) => re.test(path))?.[1] ?? "OT Group";
}
