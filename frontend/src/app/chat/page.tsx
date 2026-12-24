"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import AuthorAvatar from "@/components/AuthorAvatar";
import { VerifiedMark } from "@/components/Badges";
import { api, timeAgo, type ChatMessage, type Conversation, type Thread } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n-client";

const EVERY = 4000; // cada cuánto se miran mensajes nuevos con la conversación abierta

function Chat() {
  const { user, ready } = useAuth();
  const { t, lang } = useI18n();
  const other = useSearchParams().get("u");
  const [list, setList] = useState<Conversation[] | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const newest = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);
  const signedIn = user?.id;

  const refreshList = useCallback(() => { api<Conversation[]>("/chat").then(setList).catch(() => setList(l => l ?? [])); }, []);
  useEffect(() => {
    if (!signedIn) return;
    refreshList();
    const timer = setInterval(() => { if (document.visibilityState === "visible") refreshList(); }, 15_000);
    return () => clearInterval(timer);
  }, [signedIn, refreshList]);

  function merge(previous: ChatMessage[], fresh: ChatMessage[]) {
    return [...previous, ...fresh.filter(m => !previous.some(p => p.id === m.id))].sort((a, b) => a.id - b.id);
  }

  useEffect(() => {
    setThread(null); setError(""); setText(""); newest.current = 0;
    if (!signedIn || !other) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      if (document.visibilityState === "visible") {
        try {
          const data = await api<Thread>(`/chat/${encodeURIComponent(other!)}${newest.current ? `?after=${newest.current}` : ""}`);
          if (!live) return;
          setThread(prev => ({ ...data, messages: prev ? merge(prev.messages, data.messages) : data.messages }));
          setError("");
          if (data.messages.length) {
            newest.current = data.messages[data.messages.length - 1].id;
            window.dispatchEvent(new Event("klk:chat-read"));
            refreshList();
          }
        } catch (e) { if (live) setError((e as Error).message); }
      }
      if (live) timer = setTimeout(load, EVERY);
    }
    void load();
    return () => { live = false; clearTimeout(timer); };
  }, [signedIn, other, refreshList]);

  const count = thread?.messages.length ?? 0;
  useEffect(() => { bottom.current?.scrollIntoView({ block: "nearest" }); }, [count]);

  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">{t("Inicia sesión")}</Link> {t("para ver tus mensajes.")}</p>;

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const body = text.trim();
    if (!body || busy || !other) return;
    setBusy(true); setError("");
    try {
      const sent = await api<ChatMessage>(`/chat/${encodeURIComponent(other)}`, { method: "POST", json: { body } });
      setText("");
      setThread(prev => prev && { ...prev, messages: merge(prev.messages, [sent]) });
      refreshList();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function toggleBlock() {
    if (!thread || !other) return;
    if (!thread.blocked && !window.confirm(t("¿Bloquear a @{name}? No podrá escribirte.", { name: other }))) return;
    try {
      await api(`/chat/${encodeURIComponent(other)}/block`, { method: thread.blocked ? "DELETE" : "PUT" });
      setThread({ ...thread, blocked: !thread.blocked });
      refreshList();
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className={`chat ${other ? "chat-open" : ""}`}>
      <section className="chat-list panel" aria-label={t("Conversaciones")}>
        <h1 className="text-2xl font-extrabold">{t("Mensajes")}</h1>
        {list?.length === 0 && <p className="mt-2 text-sm text-muted">{t("Todavía no tienes conversaciones. Entra al perfil de alguien y pulsa «Enviar mensaje».")}</p>}
        <ul className="mt-2">
          {list?.map(c => (
            <li key={c.user.username}>
              <Link href={`/chat?u=${c.user.username}`} className="chat-item" aria-current={c.user.username === other ? "page" : undefined}>
                <AuthorAvatar name={c.user.username} url={c.user.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.user.display_name || `@${c.user.username}`}</span>
                  <span className="block truncate text-xs text-muted">{c.last.mine ? t("Tú: ") : ""}{c.last.body}</span>
                </span>
                {c.unread > 0 && <span className="chat-unread">{c.unread}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="chat-thread panel" aria-label={t("Conversación")}>
        {!other ? <p className="text-muted">{t("Elige una conversación.")}</p> : (
          <>
            <header className="chat-head">
              <Link href="/chat" className="chat-back" aria-label={t("Volver a las conversaciones")}>←</Link>
              <Link href={`/u/${other}`} className="min-w-0 truncate font-extrabold hover:underline">{thread?.user.display_name || `@${other}`}</Link>
              {thread?.user.is_verified && <VerifiedMark />}
              {thread && <button type="button" className="notice-read ml-auto" onClick={toggleBlock}>{t(thread.blocked ? "Desbloquear" : "Bloquear")}</button>}
            </header>
            <ol className="chat-messages" aria-live="polite">
              {thread?.messages.map(m => (
                <li key={m.id} className={m.mine ? "chat-mine" : "chat-theirs"}>
                  <p>{m.body}</p>
                  <time dateTime={m.created_at}>{timeAgo(m.created_at, lang)}</time>
                </li>
              ))}
              <li aria-hidden="true"><div ref={bottom} /></li>
            </ol>
            {error && <p role="alert" className="text-sm font-bold text-red">{error}</p>}
            {thread?.blocked ? <p className="text-sm text-muted">{t("Bloqueaste a esta persona. Desbloquéala para escribirle.")}</p> : thread && (
              <form className="chat-form" onSubmit={send}>
                <textarea className="field" aria-label={t("Mensaje")} placeholder={t("Escribe un mensaje…")} rows={2} maxLength={2000} value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
                <button className="btn btn-red" disabled={busy || !text.trim()}>{t("Enviar")}</button>
              </form>
            )}
            <p className="mt-2 text-xs text-muted">{t("No compartas contraseñas ni datos bancarios por chat.")}</p>
          </>
        )}
      </section>
    </div>
  );
}

export default function ChatPage() {
  return <Suspense><Chat /></Suspense>;
}
