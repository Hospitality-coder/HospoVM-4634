import { z } from "zod";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { sopChannels, sopDocs, sopNotices, sopNoticeRecipients, user, profiles, userVenues, venues, pushSubscriptions, onboardingAssignments } from "../database/schema";
import { need, can, computePerms, type Me } from "../lib/permissions";
import { sendPush } from "../lib/push";
import type { Role } from "../../shared/modules";

const seesManagerOnly = (me: Me) => me.role !== "staff";

/** Docs with a notice the caller hasn't opened yet. */
async function unreadDocIds(me: Me) {
  const rows = await db
    .select({ docId: sopNotices.docId })
    .from(sopNoticeRecipients)
    .innerJoin(sopNotices, eq(sopNotices.id, sopNoticeRecipients.noticeId))
    .where(and(eq(sopNoticeRecipients.userId, me.id), isNull(sopNoticeRecipients.readAt)));
  return new Set(rows.map((r) => r.docId));
}

async function loadDoc(me: Me, docId: number) {
  const [d] = await db.select().from(sopDocs).where(eq(sopDocs.id, docId));
  if (!d) throw new ORPCError("NOT_FOUND", { message: "That procedure no longer exists." });
  const [ch] = await db.select().from(sopChannels).where(eq(sopChannels.id, d.channelId));
  if (!ch || (ch.managersOnly && !seesManagerOnly(me))) throw new ORPCError("NOT_FOUND", { message: "That procedure no longer exists." });
  return { doc: d, channel: ch };
}

/**
 * Everyone the sender could notify about this procedure: active, at one of the sender's venues (admins: anyone),
 * able to read procedures, and not staff when the channel is managers-only.
 */
async function eligiblePeople(me: Me, managersOnly: boolean) {
  const rows = await db
    .select({ id: user.id, name: user.name, role: profiles.role, department: profiles.department, position: profiles.position, avatarColor: profiles.avatarColor })
    .from(user).innerJoin(profiles, eq(profiles.userId, user.id)).where(eq(profiles.active, true));
  const uv = await db.select().from(userVenues);
  const ob = await db.select().from(onboardingAssignments);
  const subs = await db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions);
  const out = [];
  for (const r of rows) {
    if (r.id === me.id) continue;
    const vids = uv.filter((u) => u.userId === r.id).map((u) => u.venueId);
    // Managers reach people who share one of their venues; admins reach everyone.
    if (me.role !== "admin" && !vids.some((v) => me.venueIds.includes(v))) continue;
    if (managersOnly && r.role === "staff") continue;
    const a = ob.find((o) => o.userId === r.id);
    const perms = await computePerms(r.id, r.role as Role, r.role === "staff" && !!a?.isOnboarding && a.status !== "approved");
    if (perms.procedures === "none") continue;
    out.push({ ...r, role: r.role as Role, venueIds: vids, push: subs.some((s) => s.userId === r.id) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const audienceZ = z.object({
  mode: z.enum(["everyone", "venues", "roles", "people"]),
  venueIds: z.array(z.number()).default([]),
  roles: z.array(z.enum(["admin", "manager", "staff"])).default([]),
  departments: z.array(z.string()).default([]),
  userIds: z.array(z.string()).default([]),
});
type Audience = z.infer<typeof audienceZ>;

type Person = Awaited<ReturnType<typeof eligiblePeople>>[number];
function pick(people: Person[], a: Audience) {
  switch (a.mode) {
    case "everyone": return people;
    case "venues": return people.filter((p) => p.venueIds.some((v) => a.venueIds.includes(v)));
    case "roles": return people.filter((p) => a.roles.includes(p.role) && (!a.departments.length || a.departments.includes(p.department)));
    case "people": return people.filter((p) => a.userIds.includes(p.id));
  }
}

export const sops = {
  channels: member.handler(async ({ context }) => {
    const me = context.me;
    need(me, "procedures", "view");
    const chs = (await db.select().from(sopChannels)).filter((c) => !c.managersOnly || seesManagerOnly(me));
    const docs = await db.select({ id: sopDocs.id, channelId: sopDocs.channelId }).from(sopDocs);
    const unread = await unreadDocIds(me);
    return {
      canEdit: can(me, "procedures", "edit"),
      channels: chs.sort((a, b) => a.sortOrder - b.sortOrder).map((c) => ({
        ...c,
        docs: docs.filter((d) => d.channelId === c.id).length,
        unread: docs.filter((d) => d.channelId === c.id && unread.has(d.id)).length,
      })),
    };
  }),

  docs: member.input(z.object({ channelId: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "view");
    const [ch] = await db.select().from(sopChannels).where(eq(sopChannels.id, input.channelId));
    if (!ch || (ch.managersOnly && !seesManagerOnly(context.me))) throw new ORPCError("NOT_FOUND");
    const rows = await db
      .select({ d: sopDocs, author: user.name })
      .from(sopDocs)
      .leftJoin(user, eq(user.id, sopDocs.authorId))
      .where(eq(sopDocs.channelId, input.channelId));
    const unread = await unreadDocIds(context.me);
    return rows.map((r) => ({ ...r.d, author: r.author, isNew: unread.has(r.d.id) })).sort((a, b) => Number(b.isNew) - Number(a.isNew) || a.title.localeCompare(b.title));
  }),

  /** Where a procedure lives — used when a notification link opens it directly. */
  locate: member.input(z.object({ docId: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "view");
    const { doc } = await loadDoc(context.me, input.docId);
    return { docId: doc.id, channelId: doc.channelId };
  }),

  /** Clears the "New" badge once the person opens the procedure. */
  markSeen: member.input(z.object({ docId: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "view");
    const ids = (await db.select({ id: sopNotices.id }).from(sopNotices).where(eq(sopNotices.docId, input.docId))).map((n) => n.id);
    if (!ids.length) return { ok: true };
    await db.update(sopNoticeRecipients).set({ readAt: new Date() })
      .where(and(eq(sopNoticeRecipients.userId, context.me.id), inArray(sopNoticeRecipients.noticeId, ids), isNull(sopNoticeRecipients.readAt)));
    return { ok: true };
  }),

  /** People, venues and departments the sender can pick from for this procedure. */
  audience: member.input(z.object({ docId: z.number() })).handler(async ({ context, input }) => {
    const me = context.me;
    need(me, "procedures", "edit");
    const { channel } = await loadDoc(me, input.docId);
    const people = await eligiblePeople(me, channel.managersOnly);
    const vs = (await db.select({ id: venues.id, name: venues.name, shortName: venues.shortName }).from(venues).where(eq(venues.active, true)))
      .filter((v) => me.venueIds.includes(v.id));
    return {
      managersOnly: channel.managersOnly,
      venues: vs,
      departments: [...new Set(people.map((p) => p.department))].sort(),
      people,
    };
  }),

  /** Send a phone notification about a procedure to a chosen group of people. */
  notify: member
    .input(z.object({ docId: z.number(), message: z.string().trim().min(1).max(200), audience: audienceZ }))
    .handler(async ({ context, input }) => {
      const me = context.me;
      need(me, "procedures", "edit");
      const { doc, channel } = await loadDoc(me, input.docId);
      const people = await eligiblePeople(me, channel.managersOnly);
      const a = input.audience;
      a.venueIds = a.venueIds.filter((v) => me.venueIds.includes(v));
      const chosen = pick(people, a);
      if (!chosen.length) throw new ORPCError("BAD_REQUEST", { message: "Nobody matches that selection." });
      const vs = await db.select({ id: venues.id, shortName: venues.shortName }).from(venues);
      const roleName = { admin: "Admins", manager: "Managers", staff: "Staff" } as const;
      const label =
        a.mode === "everyone" ? "Everyone"
        : a.mode === "venues" ? a.venueIds.map((v) => vs.find((x) => x.id === v)?.shortName ?? "?").join(", ")
        : a.mode === "roles" ? `${a.roles.map((r) => roleName[r]).join(", ")}${a.departments.length ? ` · ${a.departments.join(", ")}` : ""}`
        : chosen.length <= 3 ? chosen.map((p) => p.name).join(", ") : `${chosen.slice(0, 2).map((p) => p.name).join(", ")} + ${chosen.length - 2} more`;
      const [notice] = await db.insert(sopNotices).values({
        docId: doc.id, sentBy: me.id, message: input.message, audienceLabel: label, recipientCount: chosen.length,
      }).returning();
      await db.insert(sopNoticeRecipients).values(chosen.map((p) => ({ noticeId: notice.id, userId: p.id })));
      const res = await sendPush(chosen.map((p) => p.id), {
        title: `Procedure · ${doc.title}`,
        body: input.message,
        url: `/procedures?doc=${doc.id}`,
        tag: `sop-${doc.id}`,
      });
      await db.update(sopNotices).set({ pushDevices: res.sent }).where(eq(sopNotices.id, notice.id));
      return { people: chosen.length, withPush: chosen.filter((p) => p.push).length, devices: res.sent };
    }),

  /** Notification history for one procedure. */
  notices: member.input(z.object({ docId: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "edit");
    const rows = await db
      .select({ n: sopNotices, sender: user.name })
      .from(sopNotices).leftJoin(user, eq(user.id, sopNotices.sentBy))
      .where(eq(sopNotices.docId, input.docId)).orderBy(desc(sopNotices.id)).limit(20);
    const ids = rows.map((r) => r.n.id);
    const rec = ids.length ? await db.select().from(sopNoticeRecipients).where(inArray(sopNoticeRecipients.noticeId, ids)) : [];
    return rows.map((r) => ({
      ...r.n, sender: r.sender,
      opened: rec.filter((x) => x.noticeId === r.n.id && x.readAt).length,
    }));
  }),

  saveChannel: member
    .input(z.object({ id: z.number().optional(), name: z.string().min(1), description: z.string().nullish(), icon: z.string().default("book"), managersOnly: z.boolean().default(false) }))
    .handler(async ({ context, input }) => {
      need(context.me, "procedures", "edit");
      const { id, ...rest } = input;
      if (id) await db.update(sopChannels).set(rest).where(eq(sopChannels.id, id));
      else {
        const n = (await db.select().from(sopChannels)).length;
        await db.insert(sopChannels).values({ ...rest, sortOrder: n });
      }
      return { ok: true };
    }),

  deleteChannel: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "edit");
    await db.delete(sopChannels).where(eq(sopChannels.id, input.id));
    return { ok: true };
  }),

  saveDoc: member
    .input(z.object({ id: z.number().optional(), channelId: z.number(), title: z.string().min(1), body: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      need(context.me, "procedures", "edit");
      const { id, ...rest } = input;
      if (id) await db.update(sopDocs).set({ ...rest, authorId: context.me.id, updatedAt: new Date() }).where(eq(sopDocs.id, id));
      else await db.insert(sopDocs).values({ ...rest, authorId: context.me.id });
      return { ok: true };
    }),

  deleteDoc: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "edit");
    await db.delete(sopDocs).where(eq(sopDocs.id, input.id));
    return { ok: true };
  }),
};
