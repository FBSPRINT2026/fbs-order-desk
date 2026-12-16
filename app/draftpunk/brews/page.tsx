import Link from "next/link";
import { requireBrewer } from "@/lib/draftpunk/server";
import { createClient } from "@/lib/supabase/server";
import Shell from "@/components/draftpunk/Shell";
import { fmtDate } from "@/lib/draftpunk/defaults";
import { fermentingNow } from "@/lib/draftpunk/fermenting";

export const dynamic = "force-dynamic";

type Row = { id: string; brewed_on: string; name: string; status?: string; label?: string; size?: string; color?: string; ferment?: { name: string; days?: number }[];
  measured: { og?: number; fg?: number; autopilot?: { on: boolean; stage: number }; alarms?: { text: string }[]; day?: { startedAt?: string; finishedAt?: string } }; tasting: { rating?: number } };

/** every brew session, newest first: what's fermenting now (with its step and any alarm) on top */
export default async function Brews() {
  const { brewer, userId } = await requireBrewer();
  const sb = await createClient();
  const { data } = await sb.from("dp_brews").select("id, brewed_on, status, plan->>label, plan->>sizeLabel, recipe_snapshot->name, recipe_snapshot->ferment, measured, tasting").eq("owner_id", userId).order("brewed_on", { ascending: false });
  const all = ((data || []) as unknown as (Row & { sizeLabel?: string })[]).map((b) => ({ ...b, size: b.sizeLabel }));
  // today's brew on top with one big button (Nick, Dec 6 2026: "it should be like start brew day"), the brewer's day
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const todays = all.filter((b) => b.brewed_on === today && !b.measured?.day?.finishedAt);
  // planned brews (Brew it, for another day) first, soonest on top
  const plans = all.filter((b) => b.status === "planned" && !todays.includes(b)).sort((a, b) => a.brewed_on.localeCompare(b.brewed_on));
  const rows = all.filter((b) => b.status !== "planned" && !todays.includes(b));
  const { data: kg } = await sb.from("dp_kegs").select("brew_id").eq("owner_id", userId).not("brew_id", "is", null);
  const live = fermentingNow(rows, ((kg || []) as { brew_id: string }[]).map((x) => x.brew_id));
  const done = rows.filter((b) => !live.includes(b));
  const card = (b: Row, fermenting = false) => {
    const step = b.measured?.autopilot?.on ? b.ferment?.[b.measured.autopilot.stage]?.name : undefined;
    const abv = b.measured?.og && b.measured?.fg ? ((b.measured.og - b.measured.fg) * 131.25).toFixed(1) : null;
    return (
      <Link key={b.id} href={`/draftpunk/brews/${b.id}`} className="dp-card dp-bcard">
        <div>
          <h3>{b.name || "Brew"}{b.label ? <span className="dp-dim"> · {b.label}</span> : null}</h3>
          <div className="dp-dim" style={{ fontSize: 13 }}>{b.status === "planned" ? "Brewing" : "Brewed"} {fmtDate(b.brewed_on)}{b.size ? ` · ${b.size}` : ""}{step ? ` · ${step}` : ""}</div>
          {!!b.measured?.alarms?.length && <div className="dp-note">{b.measured.alarms[0].text}</div>}
        </div>
        <div className="dp-rnums">
          <span><b>{b.measured?.og?.toFixed(3) || "–"}</b>OG</span>
          <span><b>{b.measured?.fg?.toFixed(3) || "–"}</b>FG</span>
          <span><b>{abv ? `${abv}%` : "–"}</b>ABV</span>
          {!!b.tasting?.rating && <span><b>{"★".repeat(Math.round(b.tasting.rating))}</b>Rating</span>}
        </div>
      </Link>
    );
  };
  return (
    <Shell name={brewer.name}>
      <h1 className="dp-h1">Brew days</h1>
      {/* Upcoming on top, Past under it, each card a day (Nick, Dec 6 2026) */}
      <h2 className="dp-h2">Upcoming</h2>
      <div className="dp-bdays">
        {todays.map((b) => (
          <Link key={b.id} href={`/draftpunk/brews/${b.id}`} className="dp-card dp-bday dp-bday-now">
            <span className="dp-bl-k">Today · {fmtDate(b.brewed_on)}</span>
            <b>{b.name || "Brew"}{b.label ? ` · ${b.label}` : ""}</b>
            <span className="dp-dim">{b.size || ""}</span>
            <span className="dp-btn dp-go">{b.measured?.day?.startedAt ? "▶ Back to brew day" : "▶ Start brew day"}</span>
          </Link>
        ))}
        {plans.map((b) => (
          <Link key={b.id} href={`/draftpunk/brews/${b.id}`} className="dp-card dp-bday">
            <span className="dp-bl-k">{fmtDate(b.brewed_on)}</span>
            <b>{b.name || "Brew"}{b.label ? ` · ${b.label}` : ""}</b>
            <span className="dp-dim">{b.size || ""}</span>
            <span className="dp-btn">Open the plan</span>
          </Link>
        ))}
        <Link href="/draftpunk?tab=mine" className="dp-card dp-bday dp-bday-add">+ Plan a brew<span className="dp-dim">open a recipe and press Brew it</span></Link>
      </div>
      <h2 className="dp-h2" style={{ marginTop: 24 }}>Past</h2>
      {!rows.length ? <p className="dp-dim">No brews logged yet.</p> : <div className="dp-cards">{[...live, ...done].map((b) => card(b, live.includes(b)))}</div>}
    </Shell>
  );
}
