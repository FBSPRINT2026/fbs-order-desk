"use client";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";

export type JobView = {
  key: string; label: string; what: string; state: string; why: string; since: string | null; checked: string | null;
  lastRun: string | null; lastOk: string | null; waiting: number | null; movedHour: number | null;
  runs: { id: number; started_at: string; finished_at: string | null; ok: boolean | null; ms: number | null; moved: number | null; waiting: number | null; error: string | null }[];
};

const WORD: Record<string, [string, string]> = {
  ok: ["Working", "var(--ok)"], stuck: ["Stuck", "var(--danger)"], failing: ["Failing", "var(--danger)"],
  cut_off: ["Cut off", "var(--danger)"], silent: ["Not running", "var(--warn)"], behind: ["Needs a look", "var(--danger)"], unknown: ["Not checked yet", "var(--ink-3)"],
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "never");
const dur = (ms: number | null) => (ms == null ? "" : ms < 1000 ? `${ms} ms` : ms < 60_000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);

export default function BackgroundJobs({ jobs }: { jobs: JobView[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const bad = jobs.filter((j) => j.state !== "ok" && j.state !== "unknown");
  const check = async () => {
    setBusy(true); setMsg("");
    const r = await fetch("/api/jobs/health").then((x) => x.json()).catch(() => ({ error: "Couldn't reach the server." }));
    setBusy(false);
    setMsg(r.error ? r.error : r.notOk?.length ? `${r.notOk.length} job${r.notOk.length === 1 ? "" : "s"} need${r.notOk.length === 1 ? "s" : ""} a look.` : "Every job is working.");
    router.refresh();
  };
  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-h">
          <h2>{bad.length ? `${bad.length} job${bad.length === 1 ? "" : "s"} need${bad.length === 1 ? "s" : ""} a look` : "Every job is working"}</h2>
          <span className="faint">Checked every 15 minutes. A job that isn't working puts a to-do on the owner&apos;s My Day, and closes it once it&apos;s working again.</span>
          <button type="button" className="btn sm" disabled={busy} onClick={() => void check()}>{busy ? "Checking…" : "Check now"}</button>
          {msg && <span className="faint">{msg}</span>}
        </div>
        <div className="panel-b">
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Job</th><th>State</th><th>Last ran</th><th>Last worked</th><th>Waiting</th><th>Done in the last hour</th></tr></thead>
              <tbody>
                {jobs.map((j) => {
                  const [w, c] = WORD[j.state] || WORD.unknown;
                  return (
                    <Fragment key={j.key}>
                      <tr onClick={() => setOpen(open === j.key ? null : j.key)} style={{ cursor: "pointer" }}>
                        <td><b>{j.label}</b><div className="sub">{j.what}</div>{j.why && <div className="sub" style={{ color: c }}>{j.why}</div>}</td>
                        <td><span className="pill" style={{ ["--sc" as string]: c }}><span className="pill-t">{w}</span></span></td>
                        <td style={{ whiteSpace: "nowrap" }}>{when(j.lastRun)}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{when(j.lastOk)}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{j.waiting == null ? "" : j.waiting.toLocaleString()}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{j.movedHour == null ? "" : j.movedHour.toLocaleString()}</td>
                      </tr>
                      {open === j.key && (
                        <tr><td colSpan={6}>
                          {j.runs.length ? (
                            <table className="tbl">
                              <thead><tr><th>Started</th><th>Took</th><th>Result</th><th>Moved</th><th>Waiting</th></tr></thead>
                              <tbody>{j.runs.map((r) => (
                                <tr key={r.id}>
                                  <td style={{ whiteSpace: "nowrap" }}>{when(r.started_at)}</td>
                                  <td style={{ whiteSpace: "nowrap" }}>{r.finished_at ? dur(r.ms) : ""}</td>
                                  <td>{!r.finished_at ? (Date.now() - new Date(r.started_at).getTime() > 6 * 60_000 ? "Cut off at the time limit" : "Running") : r.ok ? "Worked" : `Failed${r.error ? `: ${r.error}` : ""}`}</td>
                                  <td style={{ whiteSpace: "nowrap" }}>{r.moved ?? ""}</td>
                                  <td style={{ whiteSpace: "nowrap" }}>{r.waiting ?? ""}</td>
                                </tr>
                              ))}</tbody>
                            </table>
                          ) : <span className="faint">No runs in the last 3 days.</span>}
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
