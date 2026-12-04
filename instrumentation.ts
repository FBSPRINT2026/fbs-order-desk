/**
 * Every call the server makes to an outside service has a time limit (Dec 4 2026: one Dropbox download that never
 * answered held up the DST Finder's catalog for a day). A server fetch given no limit of its own gives up after
 * 4 minutes, inside the server's 5-minute limit, and fails like any other failed call, so the job that made it can
 * carry on and report it (lib/jobRunner.ts). A call that sets its own signal keeps it.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { fetch: typeof fetch; __fbsFetchLimit?: boolean };
  if (g.__fbsFetchLimit) return;
  g.__fbsFetchLimit = true;
  const base = g.fetch.bind(globalThis);
  g.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    // the caller's own limit wins; a Request object carries its own signal
    if (init?.signal || (typeof Request !== "undefined" && input instanceof Request)) return base(input, init);
    return base(input, { ...(init || {}), signal: AbortSignal.timeout(240_000) });
  }) as typeof fetch;
}
