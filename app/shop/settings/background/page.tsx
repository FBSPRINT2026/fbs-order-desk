import SettingsTabs, { SettingsHead } from "@/components/SettingsTabs";
import { createClient } from "@/lib/supabase/server";
import { JOBS } from "@/lib/jobRunner";
import BackgroundJobs, { type JobView } from "./view";

export const dynamic = "force-dynamic";

/** Settings → Background jobs: every job the site runs by itself, whether it's working, and its last runs (lib/jobRunner.ts) */
export default async function Page() {
  const sb = await createClient();
  const [{ data: health }, { data: runs }] = await Promise.all([
    sb.from("job_health").select("*"),
    sb.from("job_runs").select("id, job, started_at, finished_at, ok, ms, moved, waiting, error").gte("started_at", new Date(Date.now() - 3 * 86_400_000).toISOString()).order("started_at", { ascending: false }).limit(1000),
  ]);
  const h = new Map((health || []).map((r) => [r.job as string, r]));
  const jobs: JobView[] = JOBS.map((j) => {
    const r = h.get(j.key) as Record<string, unknown> | undefined;
    return {
      key: j.key, label: j.label, what: j.what,
      state: (r?.state as string) || "unknown", why: (r?.why as string) || "", since: (r?.since as string) || null,
      checked: (r?.checked_at as string) || null, lastRun: (r?.last_run as string) || null, lastOk: (r?.last_ok as string) || null,
      waiting: (r?.waiting as number | null) ?? null, movedHour: (r?.moved_hour as number | null) ?? null,
      runs: (runs || []).filter((x) => x.job === j.key).slice(0, 12) as JobView["runs"],
    };
  });
  return (
    <>
      <SettingsHead title="Background jobs" note="Everything the site does by itself, whether it's working, and its last runs" />
      <SettingsTabs />
      <BackgroundJobs jobs={jobs} />
    </>
  );
}
