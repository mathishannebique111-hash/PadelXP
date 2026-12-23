"use client";

import { ArrowUp } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type { ChatLine } from "@/lib/player/server/chats";
import { api } from "../api";
import { usePlayer, type SheetState } from "../store";
import { Button, plural, Sheet } from "../ui";

/** Texte du coach : paragraphes, listes et gras, sans HTML venu de l'extérieur */
function Rich({ text }: { text: string }) {
  const bold = (s: string): ReactNode => s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length) blocks.push(<ul key={blocks.length}>{items.map((t, i) => <li key={i}>{bold(t)}</li>)}</ul>);
    items = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
    if (item) items.push(item[1]);
    else {
      flush();
      if (line) blocks.push(<p key={blocks.length}>{bold(line.replace(/^#+\s*/, ""))}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

function Thread({ messages, writing, empty }: { messages: ChatLine[]; writing?: boolean; empty: ReactNode }) {
  const end = useRef<HTMLDivElement>(null);
  const count = messages.length;
  const length = messages[count - 1]?.text.length ?? 0;
  // Accolades nécessaires : les Chrome récents renvoient une promesse, que React prendrait pour un nettoyage
  useEffect(() => {
    void end.current?.scrollIntoView({ block: "end" });
  }, [count, length, writing]);
  return (
    <div className="pj-thread" aria-live="polite">
      {messages.length === 0 && empty}
      {messages.map((m) => <div key={m.id} className={m.mine ? "is-mine" : ""}>{m.mine ? m.text : <Rich text={m.text} />}</div>)}
      {writing && <div className="is-writing" aria-label="Réponse en cours"><i /><i /><i /></div>}
      <div ref={end} />
    </div>
  );
}

function Composer({ onSend, disabled, placeholder }: { onSend: (text: string) => void; disabled?: boolean; placeholder: string }) {
  const [text, setText] = useState("");
  const send = () => {
    const t = text.trim();
    if (!t || disabled) return;
    setText("");
    onSend(t);
  };
  return (
    <form className="pj-composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea value={text} rows={1} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={2000}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      <button type="submit" disabled={disabled || !text.trim()} aria-label="Envoyer"><ArrowUp size={22} strokeWidth={2.6} /></button>
    </form>
  );
}

const IDEAS = ["Comment progresser vite à mon niveau ?", "Quoi faire quand on se fait lober ?", "Un échauffement en 5 minutes"];

export function CoachSheet({ onClose, closing, nested }: { state: Extract<SheetState, { type: "coach" }>; onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { open, toast, snap } = usePlayer();
  const [thread, setThread] = useState<{ name: string; conversationId: string | null; messages: ChatLine[]; remaining: number | null } | null>(null);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    void api<NonNullable<typeof thread>>("GET", "/api/app/coach").then((res) => (res.ok ? setThread(res) : toast(res.error)));
  }, [toast, snap.me.premium]);

  const send = async (text: string) => {
    if (!thread) return;
    const stamp = Date.now();
    setThread((t) => t && { ...t, messages: [...t.messages, { id: `m${stamp}`, mine: true, text }] });
    setWriting(true);
    try {
      let id = thread.conversationId;
      if (!id) {
        const created = await fetch("/api/coach/conversations", { method: "POST" }).then((r) => r.json());
        id = created.conversation.id as string;
      }
      const res = await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: id, message: text }) });
      if (res.status === 429) {
        setThread((t) => t && { ...t, remaining: 0, messages: t.messages.slice(0, -1) });
        return;
      }
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        const line = { id: `r${stamp}`, mine: false, text: answer };
        setWriting(false);
        setThread((t) => t && { ...t, conversationId: id, messages: [...t.messages.filter((m) => m.id !== line.id), line] });
      }
      setThread((t) => t && { ...t, remaining: t.remaining === null ? null : Math.max(0, t.remaining - 1) });
    } catch {
      toast("Le coach ne répond pas. Réessaie dans un instant.");
    } finally {
      setWriting(false);
    }
  };

  const blocked = thread?.remaining === 0;
  return (
    <Sheet title={thread ? `${thread.name}, ton coach` : "Ton coach"} onClose={onClose} closing={closing} nested={nested}
      footer={!thread ? undefined : blocked ? (
        <div className="pj-stack"><p className="pj-help">Tu as posé tes questions du jour. Reviens demain, ou continue sans limite.</p><Button tone="ball" wide onClick={() => open({ type: "premium", reason: "coach" })}>Voir le Premium</Button></div>
      ) : <Composer onSend={send} disabled={writing} placeholder="Ta question" />}>
      {!thread ? <div className="pj-loading" aria-label="Chargement"><span /><span /></div> : (
        <Thread messages={thread.messages} writing={writing} empty={
          <div className="pj-blank">
            <p>Technique, tactique, préparation : demande ce que tu veux. Le coach est une intelligence artificielle qui connaît ton niveau et tes derniers matchs.</p>
            <div className="pj-stack">{IDEAS.map((q) => <Button key={q} tone="soft" wide onClick={() => send(q)}>{q}</Button>)}</div>
          </div>
        } />
      )}
      {thread && thread.remaining !== null && thread.remaining > 0 && thread.messages.length > 0 && <p className="pj-help is-center">Encore {plural(thread.remaining, "question")} aujourd&apos;hui</p>}
    </Sheet>
  );
}

const DRAFT = "envoi-";

export function HelpSheet({ onClose, closing, nested }: { onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { toast } = usePlayer();
  const [messages, setMessages] = useState<ChatLine[] | null>(null);

  useEffect(() => {
    let live = true;
    // Un message en cours d'envoi reste affiché quand la conversation se recharge
    const load = () => api<{ messages: ChatLine[] }>("GET", "/api/app/support").then((res) => {
      if (live) setMessages((m) => (res.ok ? [...res.messages, ...(m ?? []).filter((x) => x.id.startsWith(DRAFT))] : m ?? []));
    });
    void load();
    const timer = setInterval(load, 20_000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  const send = async (text: string) => {
    const draft = { id: `${DRAFT}${Date.now()}`, mine: true, text };
    setMessages((m) => [...(m ?? []), draft]);
    const res = await api<{ message: ChatLine }>("POST", "/api/app/support", { text });
    setMessages((m) => [...(m ?? []).filter((x) => x.id !== draft.id && !(res.ok && x.id === res.message.id)), ...(res.ok ? [res.message] : [])]);
    if (!res.ok) toast(res.error);
  };

  return (
    <Sheet title="Aide" onClose={onClose} closing={closing} nested={nested} footer={<Composer onSend={send} placeholder="Ton message" />}>
      {!messages ? <div className="pj-loading" aria-label="Chargement"><span /><span /></div>
        : <Thread messages={messages} empty={<div className="pj-blank"><p>Un souci, une idée, une question ? Écris-nous ici. On te répond dans cette conversation.</p></div>} />}
    </Sheet>
  );
}
