"use client";
import { useSticky } from "@/lib/useSticky";
import AssistantPage from "./AssistantPage";
import BestEver from "./BestEver";

/**
 * Workshop (Nick, Dec 6 2026: "what are you trying to brew… I'm trying to make an Irish red… give suggestions… the best
 * beer ever, competitions, the assistant"): where a next beer is worked out. A first version: the assistant and the
 * club's best-ever recipes in one place; its own layout comes next.
 */
export default function Workshop({ userId, brewerName }: { userId: string; brewerName: string }) {
  const [tab, setTab] = useSticky<"ask" | "best">("dp.workshop", "ask");
  return (
    <div className="dp-ws">
      <h1 className="dp-h1">Workshop</h1>
      <p className="dp-dim" style={{ margin: "-6px 0 14px" }}>What do you want to brew next?</p>
      <div className="dp-rs-seg dp-ws-tabs" role="tablist" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
        <button type="button" role="tab" aria-selected={tab === "ask"} className={tab === "ask" ? "on" : ""} onClick={() => setTab("ask")}>Work out a beer</button>
        <button type="button" role="tab" aria-selected={tab === "best"} className={tab === "best" ? "on" : ""} onClick={() => setTab("best")}>Best ever recipes</button>
      </div>
      {tab === "ask" ? <AssistantPage userId={userId} brewerName={brewerName} /> : <BestEver userId={userId} brewerName={brewerName} />}
    </div>
  );
}
