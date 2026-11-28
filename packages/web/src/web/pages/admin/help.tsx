import { useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight, Search, Sparkles } from "lucide-react";
import { ADMIN_TOPICS, findAdminTopics } from "../../../shared/admin-guide";
import { useAskAdmin } from "@/queries/admin-help";
import { Button, Card, Empty, ErrorNote, Field, Input, PageHeader } from "@/components/ui/kit";

export default function AdminHelp() {
  const [question, setQuestion] = useState("");
  const ask = useAskAdmin();
  const results = question.trim() ? findAdminTopics(question) : ADMIN_TOPICS;
  const links = ask.data?.topics.flatMap((id) => ADMIN_TOPICS.filter((t) => t.id === id)) ?? [];
  return <div>
    <PageHeader eyebrow="Admin" title="Search & Ask AI" subtitle="Find a screen or ask how a workflow or setting works." />
    <div className="max-w-3xl space-y-5">
      <Card className="p-4 sm:p-5">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!ask.isPending && question.trim().length >= 3) ask.mutate({ question: question.trim() }); }}>
          <Field label="Search or ask a question"><Input value={question} maxLength={800} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. How do I publish a roster?" /></Field>
          <div className="flex flex-wrap items-center gap-3"><Button type="submit" icon={<Sparkles className="size-4" />} loading={ask.isPending} disabled={ask.isPending || question.trim().length < 3}>Ask AI</Button><span className="text-[12px] text-mute">Read-only help. Don’t enter passwords or staff details.</span></div>
        </form>
      </Card>
      {ask.isError && <div role="alert"><ErrorNote error={ask.error} /></div>}
      {ask.data && <Card className="space-y-3 p-4 sm:p-5" aria-live="polite">
        <div><div className="eyebrow">AI guide</div><h2 className="mt-1 break-words font-display text-[23px] font-semibold">{ask.variables?.question}</h2></div>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{ask.data.answer}</p>
        {links.length > 0 && <div className="flex flex-wrap gap-3">{links.map((t) => <Link key={t.id} href={t.path} className="inline-flex items-center gap-1 text-[13px] font-medium text-cinnabar hover:underline">{t.title}<ArrowUpRight className="size-3.5" /></Link>)}</div>}
      </Card>}
      <section aria-label="Quick guide">
        <h2 className="mb-2 flex items-center gap-2 font-display text-[25px] font-semibold"><Search className="size-4 text-mute" /> Quick guide</h2>
        {results.length ? <div className="grid gap-3 sm:grid-cols-2">{results.map((t) => <Card key={t.id} className="p-4"><Link href={t.path} className="inline-flex items-center gap-1 text-sm font-semibold hover:text-cinnabar">{t.title}<ArrowUpRight className="size-3.5" /></Link><p className="mt-1 text-[12.5px] leading-relaxed text-mute">{t.guide}</p></Card>)}</div> : <Card><Empty title="No guide matches" body="Try a shorter search or ask AI above." /></Card>}
      </section>
    </div>
  </div>;
}
