import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Every background job reports in (Nick, Dec 4 2026, after the DST Finder's catalog sat stuck for a day and he found it,
 * not us: "you should have told me that the DST checker wasn't working, not the other way around… we're working on this
 * together"). One runner for all of them, so none has to remember to:
 *
 *  - each run is written down as it starts and as it ends (`watched`, wrapped around the job's route): how long, whether
 *    it worked, what it said. A run that never ends was cut off at the server's 5-minute limit.
 *  - each job's own backlog is read from the database (`backlog` below), not trusted from the job: how many items wait
 *    and how many it finished in the last hour. Work waiting with nothing finishing is a stuck job, whatever the job thinks.
 *  - what each one is for is checked too (`check`): the newest finished backup, the backup drive at home, the time
 *    clock, label printers, mailboxes, both timers. A job that runs and produces nothing is "behind" (Dec 4 2026).
 *  - every 15 minutes `checkJobs` (/api/jobs/health) decides each job's state: ok, stuck (work waits, nothing moves),
 *    failing (its last runs all failed), cut off (its runs keep hitting the time limit), silent (it hasn't run when it
 *    should have). A job that isn't ok puts one to-do on the owner's My Day saying which job and why; the to-do closes
 *    itself once the job is healthy again. Settings → Background jobs lists every job and its last runs.
 *
 * Every outside call already has a time limit (instrumentation.ts: a server fetch that never answers gives up), and a
 * job's saves are checked (`must`), so one bad item can't stop a job without anyone hearing about it.
 *
 * A new background job: add it to JOBS, and wrap its route's export in `watched("<key>", handler)`.
 */
export type JobDef = {
  key: string;
  label: string;
  what: string;
  /** minutes without a run before it's "silent" (only jobs that run on a clock whatever's waiting) */
  quiet?: number;
  /** only silent inside these Central-time hours / weekdays (a job that runs in the mornings, on workdays) */
  hours?: [number, number];
  weekdays?: boolean;
  /** what waits for it and what it finished in the last hour, read from the database */
  backlog?: (admin: SupabaseClient) => Promise<{ waiting: number; movedHour: number; note?: string }>;
  /** what it's for, checked by itself: "" when the result is there, else what's wrong in a sentence. A job can run
   *  every time and still produce nothing (the weekly backup, Nov 13 – Dec 4 2026), and some things aren't our runs
   *  at all (the backup drive at home, the time clock, label printers): this is how those are watched. */
  check?: (admin: SupabaseClient) => Promise<string>;
  /** watched only through `check` (no runs of its own to judge) */
  noRuns?: boolean;
};

const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count || 0;
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const hrs = (iso: string | null | undefined) => (iso ? (Date.now() - Date.parse(iso)) / 3600e3 : Infinity);
const shopHours = () => { const c = central(); return !["Sat", "Sun"].includes(c.wd) && c.h >= 8 && c.h < 17; };

/** the weekly backup's result: a full backup finished and copied to Dropbox within 8 days, and none half built for a day */
async function backupProblem(a: SupabaseClient) {
  const { data } = await a.from("data_backups").select("status, created_at, dropbox").eq("kind", "full").order("created_at", { ascending: false }).limit(20);
  const rows = (data || []) as { status: string; created_at: string; dropbox: { done?: boolean } | null }[];
  const good = rows.find((r) => r.status === "done" && r.dropbox?.done);
  const building = rows.find((r) => r.status === "building");
  if (building && hrs(building.created_at) > 24) return `A backup started ${when(building.created_at)} is still being built.${good ? ` The last finished one is from ${when(good.created_at)}.` : ""}`;
  if (!good) return "No finished backup is in Dropbox.";
  if (hrs(good.created_at) > 8 * 24) return `The last backup copied to Dropbox is from ${when(good.created_at)} (${Math.floor(hrs(good.created_at) / 24)} days ago).`;
  return "";
}

/** both timers: Vercel's can't start our jobs without its secret, and the database's keeps its own record of failures */
async function schedulerProblem(a: SupabaseClient) {
  // Nov 10 – Dec 3 2026: CRON_SECRET went missing in Vercel and every Vercel-timed job (the weekly backup, the daily
  // checks…) was turned away without a word
  if (!process.env.CRON_SECRET) return "Vercel's timer can't start the daily checks or the weekly backup: CRON_SECRET is missing in Vercel (Nick adds it).";
  const { data, error } = await a.rpc("cron_health");
  if (error) return `Couldn't read the database's timer: ${error.message}`;
  const rows = (data || []) as { jobname: string; active: boolean; runs: number; fails: number; last_error: string | null }[];
  const off = rows.filter((r) => !r.active).map((r) => r.jobname);
  const bad = rows.filter((r) => r.runs >= 4 && r.fails / r.runs > 0.5);
  const parts = [
    ...bad.map((r) => `${r.jobname} failed ${r.fails} of ${r.runs} times in 2 hours (${r.last_error || "no message"})`),
    ...(off.length ? [`switched off: ${off.join(", ")}`] : []),
  ];
  return parts.length ? `The database's timer: ${parts.join("; ")}.` : "";
}

/** every clock on the wall checks in about once a minute; one quiet for 30 minutes from 5 AM to 8 PM is off or offline */
async function clockProblem(a: SupabaseClient) {
  const c = central();
  if (c.h < 5 || c.h >= 20) return "";
  const { data } = await a.from("timeclock_devices").select("name, last_seen_at").eq("active", true);
  const off = ((data || []) as { name: string; last_seen_at: string | null }[]).filter((d) => hrs(d.last_seen_at) > 0.5);
  return off.map((d) => `${d.name} hasn't checked in since ${when(d.last_seen_at)}: punches aren't coming in. Is it on and on the network?`).join(" ");
}

/** a label printer's relay asks for labels while its computer is on; quiet an hour in shop hours, labels won't print there */
async function relayProblem(a: SupabaseClient) {
  if (!shopHours()) return "";
  const { data } = await a.from("print_relays").select("name, last_seen_at").eq("revoked", false);
  const off = ((data || []) as { name: string; last_seen_at: string | null }[]).filter((r) => r.last_seen_at && hrs(r.last_seen_at) > 1);
  return off.map((r) => `${r.name}'s label printer relay hasn't checked in since ${when(r.last_seen_at)}: labels sent there won't print. Is that computer on with its relay running?`).join(" ");
}

/** a mailbox that hasn't read mail for an hour, or whose last try failed */
async function mailboxProblem(a: SupabaseClient) {
  const { data } = await a.from("mail_accounts").select("email, last_ok_at, last_error, last_error_at").eq("enabled", true);
  const bad = ((data || []) as { email: string; last_ok_at: string | null; last_error: string | null; last_error_at: string | null }[])
    .filter((m) => hrs(m.last_ok_at) > 1 && (!m.last_error_at || hrs(m.last_error_at) < hrs(m.last_ok_at) || !m.last_ok_at));
  return bad.map((m) => `${m.email} hasn't read mail since ${when(m.last_ok_at)}${m.last_error ? ` (${m.last_error.slice(0, 120)})` : ""}.`).join(" ");
}

export const JOBS: JobDef[] = [
  { key: "qbo-sync", label: "QuickBooks sync", what: "Sends invoices, payments, credits and customers to QuickBooks", quiet: 45,
    backlog: async (a) => ({
      // only what's been due for 15 minutes: something just changed is normal
      waiting: await count(a.from("qbo_queue").select("id", { count: "exact", head: true }).in("status", ["pending", "error"]).lte("run_after", ago(15))),
      movedHour: await count(a.from("qbo_queue").select("id", { count: "exact", head: true }).in("status", ["done", "skipped", "needs_review"]).gte("updated_at", ago(60))),
    }) },
  { key: "stitch-catalog", label: "DST Finder catalog", what: "Reads every stitch file and describes each logo for the picture search",
    backlog: async (a) => ({
      waiting: (await count(a.from("stitch_files").select("id", { count: "exact", head: true }).eq("status", "new")))
        + (await count(a.from("stitch_logos").select("id", { count: "exact", head: true }).not("pic_path", "is", null).is("ai", null))),
      movedHour: (await count(a.from("stitch_files").select("id", { count: "exact", head: true }).in("status", ["read", "error"]).gte("updated_at", ago(60))))
        + (await count(a.from("stitch_logos").select("id", { count: "exact", head: true }).not("ai", "is", null).gte("updated_at", ago(60)))),
    }) },
  { key: "quick-drop", label: "Portal Quick Drop", what: "Brings a Dropbox Quick Drop folder in as logos",
    backlog: async (a) => ({
      waiting: await count(a.from("quick_drops").select("id", { count: "exact", head: true }).in("status", ["pending", "running"]).lte("created_at", ago(20))),
      movedHour: await count(a.from("quick_drops").select("id", { count: "exact", head: true }).gte("done_at", ago(60))),
    }) },
  { key: "mail-sync", label: "Email: new mail", what: "Checks every connected mailbox for new mail", quiet: 30 },
  { key: "mail-cache", label: "Email: mailbox copy", what: "Keeps the copy of each mailbox the inbox reads from", quiet: 30 },
  { key: "mail-bodies", label: "Email: message bodies", what: "Fills in the text of emails the inbox shows", quiet: 30 },
  { key: "clickup", label: "ClickUp sync", what: "Brings customers' ClickUp jobs and comments in", quiet: 30 },
  { key: "away", label: "Away & out-of-office", what: "Turns staff's away replies on and off", quiet: 30 },
  { key: "uattend", label: "Time clock (uAttend)", what: "Brings punches in from the uAttend clocks", quiet: 30, hours: [6, 19] },
  { key: "goods-match", label: "Goods tracking", what: "Matches supplier shipments to orders", quiet: 150, hours: [8, 17], weekdays: true },
  { key: "sanmar", label: "SanMar catalog", what: "Keeps SanMar's styles and prices current" },
  { key: "label-replies", label: "Label replies", what: "Reads replies to shipping-label emails", quiet: 60 },
  { key: "draftpunk", label: "Draft Punk", what: "Draft Punk's own scheduled work", quiet: 60 },
  { key: "morning-orders", label: "Morning orders", what: "The morning order checks on workdays", quiet: 26 * 60, hours: [6, 9], weekdays: true },
  { key: "assistant", label: "Daily checks", what: "The Assistant's daily follow-ups, bill reminders and the backup drive check", quiet: 26 * 60 },
  { key: "corrections", label: "Overnight corrections review", what: "Gathers the day's AI corrections for review", quiet: 26 * 60 },
  { key: "sep-coach", label: "Separation coach", what: "The nightly separation lessons", quiet: 26 * 60 },
  { key: "backup", label: "Weekly Dropbox backup", what: "Copies the database and files to Dropbox every week", quiet: 8 * 24 * 60, check: backupProblem },
  { key: "ar-report", label: "Daily A/R report", what: "Emails Amanda and Claudia QuickBooks' A/R aging every workday morning", quiet: 4 * 24 * 60 },
  { key: "job-health", label: "This health check", what: "Checks every background job every 15 minutes", quiet: 45 },
  // things that aren't our own runs: checked by what they produce
  { key: "scheduler", label: "Schedulers", what: "Vercel's and the database's timers that start every job above", noRuns: true, check: schedulerProblem },
  { key: "backup-drive", label: "Backup drive at home", what: "Copies the whole Dropbox to the FBS Backup drive every night", noRuns: true,
    check: async (a) => { const { driveState, driveProblem } = await import("@/lib/backupDrive"); return driveProblem((await driveState(a)).st).replace(/^Backup drive: /, ""); } },
  { key: "time-clock", label: "Time clock on the wall", what: "The ZKTeco clock sends every punch as it happens", noRuns: true, check: clockProblem },
  { key: "label-printers", label: "Label printers", what: "Each shop computer's Zebra relay picks up box labels", noRuns: true, check: relayProblem },
  { key: "mailboxes", label: "Mailboxes", what: "Each connected mailbox signs in and reads mail", noRuns: true, check: mailboxProblem },
];
export const jobDef = (key: string) => JOBS.find((j) => j.key === key);

/** a save that didn't go through is an error with its reason, never a quiet nothing */
export function must<T extends { error: { message: string } | null }>(r: T, what = "save"): T {
  if (r.error) throw new Error(`Couldn't ${what}: ${r.error.message}`);
  return r;
}

const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? Math.round(v) : null);

/**
 * A job's route, written down as it runs. The run's numbers come from its answer when it gives them (`moved`,
 * `waiting`, or the same under `job`), and its first error. A refusal (not signed in) isn't a run.
 */
export function watched<A extends unknown[]>(key: string, handler: (req: Request, ...rest: A) => Promise<Response> | Response) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    const admin = createAdminClient();
    const t0 = Date.now();
    const { data: row } = await admin.from("job_runs").insert({ job: key }).select("id").single().then((r) => r, () => ({ data: null }));
    const id = (row as { id?: number } | null)?.id;
    const done = async (fields: Record<string, unknown>) => { if (id) await admin.from("job_runs").update({ finished_at: new Date().toISOString(), ms: Date.now() - t0, ...fields }).eq("id", id).then(() => null, () => null); };
    try {
      const res = await handler(req, ...rest);
      // a person not signed in isn't a run; a timer turned away is a failure (Nov 10 – Dec 3 2026: Vercel's timer lost its
      // secret, every weekly backup was turned away, and nothing was written down)
      const ua = (req.headers.get("user-agent") || "").toLowerCase();
      const fromTimer = ua.includes("vercel-cron") || ua.includes("pg_net") || req.headers.has("x-sync-token");
      if ((res.status === 401 || res.status === 403) && !fromTimer) { if (id) await admin.from("job_runs").delete().eq("id", id).then(() => null, () => null); return res; }
      if (res.status === 401 || res.status === 403) { await done({ ok: false, status: res.status, error: "The timer was turned away (its secret or token doesn't match)." }); return res; }
      let body: Record<string, unknown> | null = null;
      if ((res.headers.get("content-type") || "").includes("json")) body = await res.clone().json().catch(() => null);
      const j = (body?.job && typeof body.job === "object" ? body.job : body) as Record<string, unknown> | null;
      const err = body && typeof body.error === "string" ? body.error : null;
      await done({ ok: res.ok && !err, status: res.status, moved: num(j?.moved), waiting: num(j?.waiting), error: err?.slice(0, 500) || null, note: body ? JSON.stringify(body).slice(0, 600) : null });
      return res;
    } catch (e) {
      await done({ ok: false, status: 500, error: (e instanceof Error ? e.message : String(e)).slice(0, 500) });
      throw e;
    }
  };
}

type Run = { job: string; started_at: string; finished_at: string | null; ok: boolean | null; error: string | null };
export type JobState = "ok" | "stuck" | "failing" | "cut_off" | "silent" | "behind";
export type JobRow = { job: string; state: JobState; why: string | null; since: string | null; task_id: string | null; checked_at: string | null; last_run: string | null; last_ok: string | null; waiting: number | null; moved_hour: number | null };

/** Central time, for "only in the mornings" */
const central = () => { const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(new Date()); return { h: +(p.find((x) => x.type === "hour")?.value || 0), wd: p.find((x) => x.type === "weekday")?.value || "" }; };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "never");

/** one job's state from its runs and its backlog */
function judge(def: JobDef, runs: Run[], bl: { waiting: number; movedHour: number } | null, watchFrom: number, result: string): { state: JobState; why: string } {
  if (def.noRuns) return result ? { state: "behind", why: result } : { state: "ok", why: "" };
  const now = Date.now();
  const finished = runs.filter((r) => r.finished_at);
  // started more than 6 minutes ago and never finished: the server cut it off
  const cut = runs.filter((r) => !r.finished_at && now - new Date(r.started_at).getTime() > 6 * 60_000);
  const last3 = runs.filter((r) => r.finished_at || now - new Date(r.started_at).getTime() > 6 * 60_000).slice(0, 3);
  if (last3.length >= 2 && last3.filter((r) => !r.finished_at).length >= 2) return { state: "cut_off", why: `Its runs keep getting cut off at the server's 5-minute limit (${cut.length} of its last ${runs.length} runs). It's stuck on something inside a run.` };
  const lastF = finished.slice(0, 3);
  if (lastF.length >= 3 && lastF.every((r) => r.ok === false)) return { state: "failing", why: `Its last ${lastF.length} runs failed: ${lastF[0].error || "an error with no message"}` };
  if (bl && bl.waiting > 0 && bl.movedHour === 0) {
    const oldest = runs[runs.length - 1];
    const watchedFor = oldest ? (now - new Date(oldest.started_at).getTime()) / 60_000 : 0;
    // only once it's had an hour to move something (a job that's waited on is called, so it ran or should have)
    if (watchedFor >= 60 || !runs.length) return { state: "stuck", why: `${bl.waiting.toLocaleString()} item${bl.waiting === 1 ? "" : "s"} waiting and nothing finished in the last hour.` };
  }
  if (def.quiet) {
    const c = central();
    const inHours = !def.hours || (c.h >= def.hours[0] && c.h < def.hours[1]);
    const workday = !def.weekdays || !["Sat", "Sun"].includes(c.wd);
    const lastStart = runs[0] ? new Date(runs[0].started_at).getTime() : 0;
    // only once runs have been written down for longer than its quiet time (the first check after the watcher started
    // found no runs for any job and called every one silent, Dec 4 2026)
    const watched = now - watchFrom > def.quiet * 60_000;
    if (watched && inHours && workday && now - lastStart > def.quiet * 60_000) return { state: "silent", why: `It hasn't run since ${when(runs[0]?.started_at || null)} (it should run at least every ${def.quiet >= 120 ? `${Math.round(def.quiet / 60)} hours` : `${def.quiet} minutes`}).` };
  }
  // it runs, but what it's for isn't there
  if (result) return { state: "behind", why: result };
  return { state: "ok", why: "" };
}

/** the owner's email: who the to-dos go to */
async function ownerEmail(admin: SupabaseClient) {
  const { data } = await admin.from("staff").select("email").eq("role", "owner").limit(1);
  return (data?.[0]?.email as string | undefined)?.toLowerCase() || null;
}

/** every job checked: its state saved, a to-do opened while it's not ok, closed when it's ok again */
export async function checkJobs(admin: SupabaseClient) {
  const since = ago(26 * 60 + 60);
  const { data: runsAll } = await admin.from("job_runs").select("job, started_at, finished_at, ok, error").gte("started_at", ago(9 * 24 * 60)).order("started_at", { ascending: false }).limit(1000);
  const { data: prevAll } = await admin.from("job_health").select("*");
  // when the watcher started writing runs down: nothing is "not running" before it has had time to see a run
  const { data: first } = await admin.from("job_runs").select("started_at").order("started_at").limit(1);
  const watchFrom = first?.[0]?.started_at ? new Date(first[0].started_at as string).getTime() : Date.now();
  const prev = new Map(((prevAll || []) as JobRow[]).map((r) => [r.job, r]));
  const owner = await ownerEmail(admin);
  const out: { job: string; state: JobState; why: string }[] = [];
  for (const def of JOBS) {
    // the last hour's runs, at least the last 5, for its state; the newest for when it last ran
    const mine = ((runsAll || []) as Run[]).filter((r) => r.job === def.key);
    const recent = mine.filter((r, i) => i < 5 || r.started_at >= ago(70)).filter((r) => r.started_at >= since || mine.indexOf(r) < 5);
    const bl = def.backlog ? await def.backlog(admin).catch(() => null) : null;
    const result = def.check ? await def.check(admin).catch((e) => `Couldn't check it: ${e instanceof Error ? e.message : String(e)}`) : "";
    const { state, why } = judge(def, recent, bl, watchFrom, result);
    const p = prev.get(def.key);
    const row: Partial<JobRow> & { job: string } = {
      job: def.key, state, why: why || null, checked_at: new Date().toISOString(),
      since: state === (p?.state || "ok") && p?.since ? p.since : new Date().toISOString(),
      last_run: mine[0]?.started_at || null, last_ok: mine.find((r) => r.ok)?.finished_at || null,
      waiting: bl?.waiting ?? null, moved_hour: bl?.movedHour ?? null, task_id: p?.task_id || null,
    };
    // the owner's to-do: one while it's not ok; done by itself once it is
    if (state !== "ok" && owner) {
      const open = row.task_id ? (await admin.from("tasks").select("id, status").eq("id", row.task_id).maybeSingle()).data : null;
      const title = `Needs a look: ${def.label}`.slice(0, 200);
      const notes = `${why}\n\n${def.what}. Settings → Background jobs shows its last runs.`;
      if (open?.status === "open") await admin.from("tasks").update({ notes }).eq("id", open.id);
      else if (!open || open.status === "done") {
        // a to-do they dismissed stays dismissed until the job has been ok again
        const { data: t } = await admin.from("tasks").insert({ owner, title, notes, area: "shop", source: "auto", created_by: owner, url: "/shop/settings/background", ref: `job:${def.key}` }).select("id").single();
        row.task_id = (t?.id as string) || null;
      }
    } else if (state === "ok" && row.task_id) {
      await admin.from("tasks").update({ status: "done", done_at: new Date().toISOString(), done_by: "Background jobs (fixed itself)" }).eq("id", row.task_id).eq("status", "open");
      row.task_id = null;
    }
    await admin.from("job_health").upsert(row);
    out.push({ job: def.key, state, why });
  }
  // runs older than two weeks go
  await admin.from("job_runs").delete().lt("started_at", ago(14 * 24 * 60));
  return out;
}

/** the health check itself (the daily checks run this): if it hasn't checked in an hour, nothing else is being watched */
export async function healthCheckAlive(admin: SupabaseClient) {
  const { data } = await admin.from("job_health").select("checked_at").order("checked_at", { ascending: false }).limit(1);
  const last = (data?.[0]?.checked_at as string | undefined) || null;
  if (last && Date.now() - new Date(last).getTime() < 60 * 60_000) return;
  const owner = await ownerEmail(admin);
  if (!owner) return;
  const { data: open } = await admin.from("tasks").select("id").eq("owner", owner).eq("ref", "job:job-health").eq("status", "open").limit(1);
  if (open?.length) return;
  await admin.from("tasks").insert({ owner, title: "Background jobs aren't being checked", notes: `The 15-minute health check last ran ${when(last)}, so a stuck job wouldn't be noticed. Settings → Background jobs.`, area: "shop", source: "auto", created_by: owner, url: "/shop/settings/background", ref: "job:job-health" });
}
