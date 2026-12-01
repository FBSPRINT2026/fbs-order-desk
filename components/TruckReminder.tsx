"use client";
import { useEffect, useState } from "react";

/**
 * The receiving computer asks about the S&S truck (Nick, Dec 1 2026: "if 1 o'clock comes around and no one has clicked
 * receive S&S truck, a pop-up needs to come up once an hour… people are forgetting to receive the truck"). Only on the
 * FBS-REC shop computer (StationShell), weekdays from 1 PM shop time, while nobody has signed for the truck today and
 * something is waiting on it. "Not yet" asks again in an hour; "No truck today" stops for the day.
 */
const KEY = "fbs:truckReminder";
const START_HOUR = 13, EVERY_MIN = 60;
const shopNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false, weekday: "short" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour % 24, wd: p.weekday }; };
const read = (): { day: string; until?: number; off?: boolean } => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return { day: "" }; } };
const write = (v: { day: string; until?: number; off?: boolean }) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } };

export default function TruckReminder({ home }: { home: string }) {
  const [ask, setAsk] = useState<{ waiting: number } | null>(null);
  useEffect(() => {
    let dead = false;
    const check = async () => {
      const n = shopNow();
      if (n.hour < START_HOUR || n.wd === "Sat" || n.wd === "Sun") return;
      const st = read();
      if (st.day === n.day && (st.off || (st.until && Date.now() < st.until))) return;
      const r = await fetch("/api/goods/manifest?truckToday=1", { cache: "no-store" }).then((x) => x.json()).catch(() => null) as { received?: boolean; waiting?: number } | null;
      if (dead || !r || r.received || !r.waiting) return;
      setAsk({ waiting: r.waiting });
    };
    void check();
    const t = setInterval(() => void check(), 5 * 60000);
    return () => { dead = true; clearInterval(t); };
  }, []);
  if (!ask) return null;
  const later = () => { write({ day: shopNow().day, until: Date.now() + EVERY_MIN * 60000 }); setAsk(null); };
  const none = () => { write({ day: shopNow().day, off: true }); setAsk(null); };
  const yes = () => { later(); const u = new URL(home, location.origin); u.searchParams.set("truck", "1"); window.location.assign(u.toString()); };
  return (
    <div className="trr-bg">
      <div className="trr" role="dialog" aria-label="Did the S&S truck come?">
        <div className="trr-ic" aria-hidden><svg viewBox="0 0 24 24"><rect x="1" y="6" width="14" height="10" /><path d="M15 10h4l3 3v3h-7z" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></svg></div>
        <h2>Did the S&amp;S truck come today?</h2>
        <p>Nobody has received it yet. {ask.waiting} {ask.waiting === 1 ? "order is" : "orders are"} waiting on it.</p>
        <div className="trr-b">
          <button type="button" className="btn primary" onClick={yes}>Yes · receive the truck</button>
          <button type="button" className="btn" onClick={later}>Not yet · ask in an hour</button>
          <button type="button" className="linkbtn" onClick={none}>No truck today</button>
        </div>
      </div>
    </div>
  );
}
