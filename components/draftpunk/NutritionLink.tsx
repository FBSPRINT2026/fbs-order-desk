"use client";
import { useState } from "react";
import { newNutritionLink } from "@/app/draftpunk/nutrition/actions";

/** the private link and its two buttons: Copy, and New link (the old one stops working) */
export default function NutritionLink({ url, count }: { url: string; count: number }) {
  const [u, setU] = useState(url);
  const [msg, setMsg] = useState("");
  return (
    <div className="dp-card">
      <p style={{ marginTop: 0 }}>
        Calories and carbs for all {count} of your beers, on one private page anyone with the link can read (no sign-in).
        Paste it into your health chat once: &quot;My homebrew calories are at this link; check it when I log a homebrew.&quot;
      </p>
      <p style={{ wordBreak: "break-all" }}><b>{u}</b></p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="dp-btn dp-go" onClick={() => navigator.clipboard.writeText(u).then(() => setMsg("Copied"), () => setMsg("Couldn't copy"))}>Copy link</button>
        <button className="dp-btn" onClick={async () => { if (!confirm("Make a new link? The old one stops working.")) return; const n = await newNutritionLink(); setU(n); setMsg("New link made: paste it into your health chat"); }}>New link</button>
        {msg && <small style={{ alignSelf: "center" }}>{msg}</small>}
      </div>
    </div>
  );
}
