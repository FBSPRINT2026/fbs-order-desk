"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Pull down to refresh in DraftPunk's Home Screen app (Nick, Dec 3 2026: "when I drag down the app it doesn't refresh").
 * An iPhone Home Screen app has no pull-to-refresh of its own (Safari's is only in the browser), so: at the top of the
 * page, pull down past the line and let go, and the page reloads. Only in the installed app; the browser keeps its own.
 */
const PULL = 70;

export default function PullRefresh() {
  const [d, setD] = useState(0);
  const [going, setGoing] = useState(false);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const app = (navigator as Navigator & { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
    if (!app) return;
    const down = (e: TouchEvent) => {
      // only from the very top, and not inside a pop-up or a box that scrolls on its own
      const t = e.target as Element;
      start.current = window.scrollY <= 0 && e.touches.length === 1 && !t.closest(".dp-modal, [data-noprefresh]") ? e.touches[0].clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (start.current == null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) { setD(0); return; }
      setD(Math.min(120, dy * 0.5));
    };
    const up = () => {
      if (start.current == null) return;
      start.current = null;
      setD((now) => { if (now >= PULL) { setGoing(true); window.location.reload(); } return now >= PULL ? now : 0; });
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => { window.removeEventListener("touchstart", down); window.removeEventListener("touchmove", move); window.removeEventListener("touchend", up); window.removeEventListener("touchcancel", up); };
  }, []);
  if (!d && !going) return null;
  const ready = d >= PULL || going;
  return (
    <div className="dp-ptr" style={{ transform: `translate(-50%, ${Math.min(d, 90) - 44}px)` }} aria-hidden>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
        className={going ? "spin" : ""} style={going ? undefined : { transform: `rotate(${ready ? 180 : d * 2}deg)` }}>
        {going ? <path d="M21 12a9 9 0 1 1-6.2-8.6" /> : <path d="M12 5v14M5 12l7 7 7-7" />}
      </svg>
    </div>
  );
}
