"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "./lang";

/**
 * The first-shirt check on the press operator's phone (lib/firstShirt.ts; Nick, Dec 8 2026). Shown while a screen print
 * side is set up: what the customer approved, a photo of the first shirt, the AI's read of it, a conversation, and the
 * button to start the run once it's passed (by the AI, or Jose / Nick / Amanda).
 */
type Line = { from: "ai" | "crew" | "staff"; who: string; text: string; at: string };
type Check = { id: string; location: string; status: "checking" | "more" | "ok" | "ask" | "customer" | "approved" | "held"; url: string; thread: Line[]; decided_by: string | null; closeups?: { what: string; url?: string }[];
  ai: { verdict: "ok" | "ask" | "more"; summary: string; checks: { ok: boolean; warn?: boolean; text: string }[]; fix: string[]; closeups?: string[] } | null };

const NOT_SCREEN = /embroid|dtf|heat|transfer|dtg|sublim|patch|vinyl/i;
/** a side of the job printed on a screen press (the ones checked) */
export function needsShirtCheck(card: { kind: string; groups: { name: string; prints: { location: string; method: string }[] }[] }, side: string): boolean {
  if (card.kind !== "o" || !side || side === "Whole job") return false;
  const g = card.groups.find((x) => side.startsWith(`${x.name} · `));
  const loc = g ? side.slice(g.name.length + 3) : side;
  return (g ? [g] : card.groups).some((x) => x.prints.some((p) => p.location === loc && !NOT_SCREEN.test(p.method || "")));
}

/** a phone photo made small enough to send quickly (long side 1600px, JPEG), turned the right way up */
async function shrink(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b || f), "image/jpeg", 0.85));
  } catch { return f; }
}

/** the new process, explained once to each press operator, in Spanish (Nick, Dec 8 2026: "none of them speak English…
 *  Ana, Miguel, Juan, Kelsey"): four short steps, then never again on that phone for that person */
const INTRO: { i: string; h: string; p: string; ex?: boolean; ok?: boolean }[] = [
  { i: "📸", h: "Nuevo: la foto de la primera camisa", p: "Antes de correr cada trabajo, le tomas una foto a la primera camisa. La computadora la compara con lo que aprobó el cliente.", ex: true },
  { i: "👕", h: "Cómo tomar la foto", p: "Pon la camisa plana. Que salga todo el estampado en la foto, con buena luz. Una camisa de prueba está bien. Una foto por cada lugar: frente, espalda, manga." },
  { i: "✅", ok: true, h: "Qué pasa después", p: "Verde: está bien, empieza a imprimir. Azul: te pide una foto de cerca de algo pequeño, tómala. Amarillo: Jose, Nick o Amanda lo revisan y te contestan aquí. Espera su respuesta." },
  { i: "💬", h: "Puedes preguntar", p: "Si tienes una duda, escríbela abajo (por ejemplo: \"¿el gris se ve bien?\") y te contesta. Así no se imprime un trabajo con errores." },
];
function Intro({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0), s = INTRO[n], last = n === INTRO.length - 1;
  return (
    <div className="jm-ask-bg"><div className="jm-card jm-ask fs-intro" role="dialog" aria-label={s.h} lang="es" data-notranslate>
      <div className="fs-intro-i" aria-hidden>{s.i}</div>
      <h2 className="jm-h">{s.h}</h2>
      {/* the ROULETTES job (#50227) as the example: what the customer approved, the photo of the first shirt */}
      {s.ex && <div className="fs-intro-ex"><figure><img src="/tour/firstshirt-proof.jpg" alt="" /><figcaption>Lo que aprobó el cliente</figcaption></figure><figure><img src="/tour/firstshirt-photo.jpg" alt="" /><figcaption>Tu foto de la primera camisa</figcaption></figure></div>}
      {s.ok && <div className="fs-intro-ok"><b>✓ Se ve bien. Córrelo.</b><span>Está todo: leopardo, Roulettes, Cali Bullets, labios, la estrella CA.</span><span>! Tapa las marcas de registro arriba y abajo.</span></div>}
      <p>{s.p}</p>
      <div className="fs-intro-dots" aria-hidden>{INTRO.map((_, i) => <span key={i} className={i === n ? "on" : ""} />)}</div>
      <button type="button" className="jm-go" onClick={() => (last ? onDone() : setN(n + 1))}>{last ? "Entendido · empezar" : "Siguiente"}</button>
      {n > 0 && <button type="button" className="jm-link" onClick={() => setN(n - 1)}>Atrás</button>}
    </div></div>
  );
}
const INTRO_KEY = "fbs:firstshirt-intro";

export default function FirstShirt({ orderId, side, press, approved, busy, onRun, who = "" }: { orderId: string; side: string; press: string;
  /** the approved mockup picture(s) for this side */ approved: string[]; busy: boolean; onRun: () => void; /** who's signed in (the intro is once per person) */ who?: string }) {
  const { t, lang } = useT();
  const [intro, setIntro] = useState(false);
  useEffect(() => { try { const seen = JSON.parse(localStorage.getItem(INTRO_KEY) || "[]") as string[]; if (!seen.includes(who || "*")) setIntro(true); } catch { setIntro(true); } }, [who]);
  const introDone = () => { setIntro(false); try { const seen = JSON.parse(localStorage.getItem(INTRO_KEY) || "[]") as string[]; localStorage.setItem(INTRO_KEY, JSON.stringify([...new Set([...seen, who || "*"])])); } catch { /* private mode */ } };
  const [ck, setCk] = useState<Check | null>(null), [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);
  // the close-up being taken (what the check asked for), or "" for the first shirt itself
  const want = useRef("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/jobs/first-shirt?order=${orderId}`, { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setCk((j.checks || {})[side] || null); setLoaded(true);
  }, [orderId, side]);
  useEffect(() => { load(); }, [load]);
  // waiting on a person: look again every 10 seconds
  useEffect(() => { if (ck?.status !== "ask" && ck?.status !== "customer") return; const i = setInterval(load, 10_000); return () => clearInterval(i); }, [ck?.status, load]);

  async function send(f: File) {
    setSending(true); setErr("");
    const fd = new FormData();
    fd.set("order", orderId); fd.set("side", side);
    if (want.current && ck) { fd.set("check", ck.id); fd.set("what", want.current); } fd.set("press", press); fd.set("lang", lang === "es" ? "es" : "en");
    fd.set("photo", await shrink(f), "first-shirt.jpg");
    const r = await fetch("/api/jobs/first-shirt", { method: "POST", body: fd }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Offline. Try again." };
    setSending(false);
    if (!r?.ok || !j.check) return setErr(t(j.error || "Couldn't check it. Try again."));
    want.current = "";
    setCk(j.check);
  }
  const shoot = (what = "") => { want.current = what; file.current?.click(); };
  async function ask() {
    const text = msg.trim(); if (!text || !ck) return;
    setSending(true); setErr("");
    const r = await fetch("/api/jobs/first-shirt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ck.id, say: text }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Offline. Try again." };
    setSending(false);
    if (!r?.ok || !j.check) return setErr(t(j.error || "Couldn't send."));
    setMsg(""); setCk(j.check);
  }

  if (intro) return <Intro onDone={introDone} />;
  if (!loaded) return <p className="jm-faint">{t("Loading…")}</p>;
  const ok = ck && (ck.status === "ok" || ck.status === "approved");
  const picker = <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void send(f); }} />;

  if (!ck || sending && !ck.ai) return (
    <div className="fs-box">
      {picker}
      <div className="jm-label">{t("First shirt check")}</div>
      {approved[0] && <div className="fs-ref"><img src={approved[0]} alt="" /><span>{t("What the customer approved")}</span></div>}
      <button type="button" className="jm-go" disabled={sending || busy} onClick={() => shoot()}>{sending ? t("Checking the shirt…") : "📷 " + t("Take a photo of the first shirt")}</button>
      <p className="jm-faint">{t("Lay it flat with the whole print in the picture. A test shirt is fine.")}</p>
      {err && <div className="jm-err">{err}</div>}
    </div>
  );

  return (
    <div className="fs-box">
      {picker}
      <div className="fs-pic"><img src={ck.url} alt={t("First shirt")} />{approved[0] && <span className="fs-mini"><img src={approved[0]} alt="" /><i>{t("approved")}</i></span>}</div>
      <div className={"fs-msg ai"}>
        <div className={"fs-verdict " + (ok ? "ok" : ck.status === "held" ? "held" : ck.status === "checking" ? "" : ck.status === "more" ? "more" : ck.status === "customer" ? "more" : "ask")}>
          {ck.status === "checking" ? t("Checking the shirt…") : ck.status === "more" ? "🔍 " + (ck.ai?.summary || t("Need a closer look")) : ck.status === "customer" ? "⏳ " + t("Looks right. Waiting on the customer's press check") : ck.status === "approved" ? "✓ " + t("Approved. Run it.") : ck.status === "ok" ? "✓ " + (ck.ai?.summary || t("Looks good. Run it.")) : ck.status === "held" ? "✕ " + t("Held: don't run yet") : "! " + (ck.ai?.summary || t("Needs an OK before you run"))}
        </div>
        {ck.ai?.checks?.length ? <ul className="fs-chk">{ck.ai.checks.map((c, i) => <li key={i} className={c.ok ? (c.warn ? "w" : "") : "x"}>{c.text}</li>)}</ul> : null}
        {ck.ai?.fix?.length ? <ul className="fs-chk">{ck.ai.fix.map((c, i) => <li key={i} className="w">{c}</li>)}</ul> : null}
        {/* the check asks for close-ups of what it can't make out (Nick, Dec 8 2026): one button each */}
        {ck.status === "more" && (ck.ai?.closeups || []).map((w) => <button key={w} type="button" className="jm-go fs-close" disabled={sending || busy} onClick={() => shoot(w)}>📷 {t("Close-up")}: {w}</button>)}
        {ck.status === "ask" && <p className="fs-wait">{t("Sent to the office for an OK. Wait here for their answer.")}</p>}
      </div>
      {(ck.closeups || []).length > 0 && <div className="fs-cps">{(ck.closeups || []).map((x, i) => <figure key={i}>{x.url && <img src={x.url} alt="" />}<figcaption>{x.what}</figcaption></figure>)}</div>}
      {ck.thread.map((l, i) => <div key={i} className={"fs-msg " + (l.from === "crew" ? "me" : l.from === "staff" ? "staff" : "ai")}>{l.from !== "crew" && <b>{l.who} · </b>}{l.text}</div>)}
      {ok && <button type="button" className="jm-go ok" disabled={busy} onClick={onRun}>✓ {t("Approved · start printing")}</button>}
      {(ck.status === "ask" || ck.status === "customer") && <button type="button" className="jm-ghost" disabled>{t("Waiting on approval…")}</button>}
      <div className="fs-ask">
        <input className="fs-in" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t("Ask about it…")} onKeyDown={(e) => { if (e.key === "Enter") void ask(); }} />
        <button type="button" className="fs-send" disabled={sending || !msg.trim()} onClick={() => void ask()} aria-label={t("Send")}>➤</button>
      </div>
      <button type="button" className="jm-link" disabled={sending} onClick={() => shoot()}>{sending ? t("Checking the shirt…") : t("Take another photo")}</button>
      {err && <div className="jm-err">{err}</div>}
    </div>
  );
}
