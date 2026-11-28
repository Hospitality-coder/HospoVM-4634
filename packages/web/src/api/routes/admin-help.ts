import { generateText, Output } from "ai";
import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { member } from "../middleware/auth";
import { db } from "../database";
import { venues } from "../database/schema";
import { gateway } from "../lib/ai";
import { getModulesEnabled, needAdmin } from "../lib/permissions";
import { pushConfigured } from "../lib/push";
import { ADMIN_TOPICS } from "../../shared/admin-guide";
import { MODULES } from "../../shared/modules";

const active = new Set<string>();
const recent = new Map<string, number>();
const outputSchema = z.object({ answer: z.string(), topics: z.array(z.string()).max(4) });

export const adminHelp = {
  ask: member.input(z.object({ question: z.string().trim().min(3).max(800) })).handler(async ({ context, input }) => {
    const me = context.me;
    needAdmin(me);
    const now = Date.now();
    for (const [id, until] of recent) if (now >= until) recent.delete(id);
    if (active.has(me.id) || active.size >= 5 || recent.has(me.id)) throw new ORPCError("TOO_MANY_REQUESTS", { message: "Give the last question a moment before trying again." });
    active.add(me.id);
    recent.set(me.id, now + 5_000);
    try {
      const [venueCount, enabled] = await Promise.all([db.$count(venues), getModulesEnabled()]);
      const setup = { venueCount, modulesOff: MODULES.filter((m) => !m.phase && enabled[m.key] === false).map((m) => m.label), rosterPushConfigured: pushConfigured };
      const { output } = await generateText({
        model: gateway("google/gemini-3-flash"),
        system: `You are the read-only help guide for the Oriental Teahouse team app. Answer only app navigation, available workflows and setup questions, using the exact supplied guide and setup facts. Never claim to inspect staff records, perform actions, or expose passwords, integration credentials or hidden configuration. If a setup detail isn't in the facts, identify where to look or say you can't verify it. Do not make up screens, labels or settings. Give a short plain-text answer with numbered steps when useful; no Markdown links. Return up to four actual relevant topic IDs, the UI renders these as navigation links.\nGuide: ${JSON.stringify(ADMIN_TOPICS)}\nCurrent non-sensitive setup facts: ${JSON.stringify(setup)}`,
        prompt: input.question, output: Output.object({ schema: outputSchema }), maxRetries: 0, maxOutputTokens: 2600,
        providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } } }, abortSignal: AbortSignal.timeout(25_000),
      });
      const topics = [...new Set(output.topics)].filter((id) => ADMIN_TOPICS.some((t) => t.id === id));
      return { answer: output.answer.trim().slice(0, 4000), topics };
    } catch (e) {
      console.error("[admin-help] Could not answer", e instanceof Error ? e.name : "unknown");
      throw new ORPCError("SERVICE_UNAVAILABLE", { message: "AI help is unavailable right now. You can still search the quick guide below." });
    } finally { active.delete(me.id); }
  }),
};
