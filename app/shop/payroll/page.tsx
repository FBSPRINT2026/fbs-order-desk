"use client";
import { PayButton, PayCover } from "@/components/PayLock";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useSticky } from "@/lib/useSticky";
import { addDays, dayLabel, fullName, localDay, mergeTime, periodOf, r2 } from "@/lib/timeclock";
import { advanceLeft, extraLine, guessPayee, loadPayday, payDateOf, planLabel, type CheckSetup, type Keyed, type Payday, type PaydayRow } from "@/lib/payday";
import { addVendor, closePayday, issueAdvance, makeChecks, markEntered, payEarly, payrollQbo, pullActuals, type Payee } from "./actions";
import { allRows } from "@/lib/readAll";

/**
 * Payroll Center (Admin Tools, Oct 30, Nick: "make a payday tool… create checks from the time clock… paycheck
 * advances… deduct it automatically"). One payday, in order:
 *   1. fix the time clock problems (missed punches) so the hours are right;
 *   2. W-2 payroll: each person's regular and overtime hours, a bonus and the advance to take out, in QuickBooks'
 *      list order, to type into QuickBooks Payroll and Save for later (Nick submits it himself);
 *   3. contractor checks: one Print-later check each in QuickBooks, laid out like Nick's (REGULAR PAY, OVERTIME,
 *      the advance as a minus line), made only when he presses the button, never twice.
 * Paycheck advances: given once, then taken out of each check by their plan until they're paid off.
 * The numbers come from lib/payday.ts, the same function the server uses to write the checks.
 */
type Data = Awaited<ReturnType<typeof loadPayday>>;
const $ = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const h2 = (n: number) => n.toFixed(2);
const nm = (r: { e: { first_name: string; last_name: string } }) => `${r.e.last_name}, ${r.e.first_name}`.replace(/^, /, "");
/** paid in QuickBooks under another name (Sept 30 rule: Ana Guzman is "Miguel Rodriguez" there): the name to look for */
const asQb = (r: { e: { first_name: string; last_name: string; qbo_vendor_name?: string | null } }) => {
  const w = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const q = w(r.e.qbo_vendor_name || "");
  // only when it's really another name: their first name and every part of their last name aren't all in it
  return q.length > 0 && !(q.includes(w(r.e.first_name)[0]) && w(r.e.last_name).every((x) => q.includes(x)));
};

export default function PayrollCenter() {
  const today = localDay(new Date());
  const [tab, setTab] = useSticky<"payday" | "advances" | "past">("payroll.tab", "payday");
  const [start, setStart] = useState<string | null>(null);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [role, setRole] = useState("");
  const [qb, setQb] = useState<{ payees: Payee[]; accounts: string[] } | null>(null), [qbErr, setQbErr] = useState("");
  const [busy, setBusy] = useState(""), [confirm, setConfirm] = useState<"" | "checks" | "entered" | "close">("");
  const [newAdv, setNewAdv] = useState(false);
  // a closed payday shows its summary; its steps open with "See this payday's details" (Oct 30, Nick)
  const [detailsOpen, setDetailsOpen] = useState(false);
  useEffect(() => setDetailsOpen(false), [start]);

  // first: the last finished pay period
  useEffect(() => {
    const sb = createClient();
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      const [{ data: s }, { data: st }] = await Promise.all([sb.from("settings").select("data").eq("id", 1).maybeSingle(), sb.from("staff").select("role, sees_pay").eq("email", (user?.email || "").toLowerCase()).maybeSingle()]);
      const set = mergeTime((s?.data as { time?: unknown } | null)?.time);
      const rl = (st?.role as string) || "";
      setRole(rl);
      // payroll managers only: owners, admins, and whoever runs the time clock with pay
      if (!(rl === "owner" || rl === "admin" || (st as { sees_pay?: boolean } | null)?.sees_pay)) { setErr("The Payroll Center is for payroll managers."); return; }
      // the period running now when it's being paid early (Pay early, Dec 23 2026), else the last finished one
      const cur = periodOf(set, today).start;
      const { data: e } = await sb.from("paydays").select("checks_date, closed_at").eq("period_start", cur).maybeSingle();
      const early = e && !e.closed_at && e.checks_date && e.checks_date <= today;
      setStart(early ? cur : periodOf(set, addDays(cur, -1)).start);
    })();
  }, [today]);
  const load = useCallback(async () => {
    if (!start) return;
    try { setD(await loadPayday(createClient(), start)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [start]);
  useEffect(() => { setD(null); load(); }, [load]);
  useEffect(() => {
    if (role !== "owner") return;
    payrollQbo().then((r) => (r.ok ? setQb(r.data || null) : setQbErr(r.error)));
  }, [role]);

  const rows = d?.rows || [];
  // the Bonus column only when asked for, or when someone has one (Oct 30, Nick: "hide the bonus… click a button… add
  // that column back")
  const [bonusOn, setBonusOn] = useSticky("payroll.bonus", false);
  const showBonus = bonusOn || rows.some((r) => r.bonus > 0);
  const w2 = rows.filter((r) => r.kind === "payroll"), cons = rows.filter((r) => r.kind === "contract");
  const toFix = rows.filter((r) => r.issues > 0);
  const payeeOf = (r: PaydayRow) => (r.e.qbo_vendor_id ? { id: r.e.qbo_vendor_id, name: r.e.qbo_vendor_name || r.e.qbo_vendor_id, type: (r.e.qbo_payee_type || "Vendor") as Payee["type"], saved: true } : null);
  const guesses = useMemo(() => {
    const m = new Map<string, Payee>();
    if (!qb) return m;
    const vendors = qb.payees.filter((p) => p.type === "Vendor");
    for (const r of cons) if (!r.e.qbo_vendor_id) { const g = guessPayee<Payee>(r.e, vendors); if (g) m.set(r.e.id, g); }
    return m;
  }, [qb, cons]);
  const ready = cons.filter((r) => !r.line?.qbo_purchase_id && r.e.qbo_vendor_id && r.issues === 0 && r.total > 0 && (r.pay.rate != null || r.e.pay_type === "salary"));
  const made = cons.filter((r) => r.line?.qbo_purchase_id);
  const w2Open = w2.filter((r) => !r.line?.done_at);
  const advTotal = r2(rows.reduce((s, r) => s + r.advance, 0));
  const conTotal = r2(cons.reduce((s, r) => s + (r.line?.check_total ?? r.total), 0));
  const openAdv = (d?.advances || []).filter((a) => !a.closed_at);

  async function saveLine(r: PaydayRow, patch: { bonus?: number | null; advance_amount?: number | null; keyed?: Keyed | null }) {
    if (!d) return;
    const { error } = await createClient().from("payday_lines").upsert({ period_start: d.p.start, employee_id: r.e.id, bonus: r.line?.bonus ?? null, advance_amount: r.line?.advance_amount ?? null, keyed: r.line?.keyed ?? null, ...patch, updated_at: new Date().toISOString() }, { onConflict: "period_start,employee_id" });
    if (error) setErr(error.message); else load();
  }
  /** a person's check layout changed (a new rate per mile, Oct 30): kept on them for every payday */
  async function saveSetup(empId: string, setup: CheckSetup) {
    const { error } = await createClient().from("employees").update({ check_setup: setup }).eq("id", empId);
    if (error) setErr(error.message); else load();
  }
  async function setPayee(empId: string, p: Payee | null) {
    const { error } = await createClient().from("employees").update({ qbo_vendor_id: p?.id || null, qbo_vendor_name: p?.name || null, qbo_payee_type: p?.type || null }).eq("id", empId);
    if (error) setErr(error.message); else load();
  }
  /** a new contractor with no payee in QuickBooks yet (Oct 30, Nick: "Terena Nino is a new person"): add them as a 1099 vendor */
  async function newVendor(r: PaydayRow) {
    setBusy(`Adding ${fullName(r.e)} to QuickBooks…`); setErr(""); setMsg("");
    const res = await addVendor(r.e.id);
    setBusy("");
    if (!res.ok) { setErr(res.error); return; }
    setMsg(`${res.data?.name} added to QuickBooks as a vendor (1099) and set as ${r.e.first_name}'s payee.`);
    const p = await payrollQbo(); if (p.ok) setQb(p.data || null);
    load();
  }
  async function useGuesses() {
    setBusy("Saving payees…");
    for (const [id, p] of guesses) await createClient().from("employees").update({ qbo_vendor_id: p.id, qbo_vendor_name: p.name, qbo_payee_type: p.type }).eq("id", id);
    setBusy(""); load();
  }
  async function createChecks() {
    if (!d) return;
    setConfirm(""); setBusy(`Making ${ready.length} checks in QuickBooks…`); setErr(""); setMsg("");
    const r = await makeChecks(d.p.start, ready.map((x) => x.e.id));
    setBusy("");
    if (!r.ok) setErr(r.error);
    else setMsg(`${r.data?.made.length || 0} check${r.data?.made.length === 1 ? "" : "s"} made in QuickBooks (Print later)${r.data?.skipped.length ? `. Skipped: ${r.data.skipped.join("; ")}` : "."}`);
    load();
  }
  // Payroll finished (Oct 30, Nick: "something… that says payroll finished and we'll just close it out")
  const closed = d?.closed || null;
  const conOpen = cons.filter((r) => r.total > 0 && !r.line?.qbo_purchase_id);
  const canClose = !toFix.length && !conOpen.length;
  // the payday's totals (Oct 30, Nick: "contractor checks, the total for the W-2 employees plus the FBS taxes equals this…
  // and how much of it was overtime"): W-2 amounts as QuickBooks actually paid them, once read back
  const rec = d?.record || null;
  const hasW2 = rec?.w2_gross != null;
  const checksTotal = r2(made.reduce((s, r) => s + +(r.line?.check_total || 0), 0));
  const w2Cost = hasW2 ? r2(+(rec!.w2_gross || 0) + +(rec!.w2_employer_taxes || 0)) : 0;
  // overtime's extra cost (Oct 30, Nick: "I just want the cost extra for the overtime… that extra half of pay"): the half on
  // top of straight time, overtime hours × half the rate, everyone on this payday
  const otHalf = r2(rows.reduce((s, r) => s + (r.pay.rate != null ? r.pay.otHours * r.pay.rate * ((d?.settings.otRate || 1.5) - 1) : 0), 0));
  const otHours = r2(rows.reduce((s, r) => s + r.pay.otHours, 0));
  async function getActuals() {
    if (!d) return;
    setBusy("Reading the payroll from QuickBooks…"); setErr(""); setMsg("");
    const r = await pullActuals(d.p.start);
    setBusy("");
    if (!r.ok) setErr(r.error); else if (!r.data?.found) setMsg(`QuickBooks has no paychecks dated ${dayLabel(d.payDate)} yet. Submit the payroll there, then try again.`); else setMsg("The actual W-2 amounts came in from QuickBooks.");
    load();
  }
  async function closeOut(reopen = false) {
    if (!d) return;
    setConfirm(""); setBusy(reopen ? "Reopening…" : "Closing out this payday…"); setErr(""); setMsg("");
    const r = await closePayday(d.p.start, reopen);
    setBusy("");
    if (!r.ok) setErr(r.error); else { setMsg(reopen ? "Payday reopened." : ""); setDetailsOpen(false); }
    load();
  }
  async function entered() {
    if (!d) return;
    setConfirm(""); setBusy("Saving…");
    const r = await markEntered(d.p.start, w2Open.map((x) => x.e.id));
    setBusy("");
    if (!r.ok) setErr(r.error); else setMsg(r.data?.found ? "W-2 payroll entered. The actual amounts came in from QuickBooks (Step 4). Advance repayments are recorded." : `W-2 payroll marked as entered; advance repayments recorded. QuickBooks has no paychecks dated ${dayLabel(d.payDate)} yet: once it's submitted, press "Get totals from QuickBooks" in Step 4.`);
    load();
  }
  function copyList() {
    const lines = w2.map((r) => `${nm(r)}\t${r.e.pay_type === "salary" ? "Salary" : `Regular ${h2(r.pay.regHours)}\tOvertime ${h2(r.pay.otHours)}`}${r.pay.offHours ? `\tTime off ${h2(r.pay.offHours)}` : ""}${r.bonus ? `\tBonus ${$(r.bonus)}` : ""}${r.advance ? `\tAdvance ${$(r.advance)}` : ""}`);
    void navigator.clipboard?.writeText(lines.join("\n"));
    setMsg("Copied the W-2 list.");
  }

  const p = d?.p;
  // the payday as data, for the Run payroll skill (Claude fills QuickBooks Payroll from exactly these numbers, Oct 30, Nick:
  // "the whole point… is so that you enter it so I don't make mistakes"); read with document.getElementById("payroll-data")
  const feed = d && p ? JSON.stringify({
    period: { start: p.start, end: p.end }, payDate: d.payDate, checkDate: d.checkDate, clockProblems: toFix.map((r) => ({ name: nm(r), count: r.issues })),
    w2: w2.map((r) => ({ id: r.e.id, name: nm(r), quickbooksName: r.e.qbo_vendor_name || null, salary: r.e.pay_type === "salary", rate: r.pay.rate, regularHours: r.pay.regHours, overtimeHours: r.pay.otHours, timeOffHours: r.pay.offHours, bonus: r.bonus, advance: r.advance, entered: !!r.line?.done_at })),
    contractors: cons.map((r) => ({ id: r.e.id, name: nm(r), payee: r.e.qbo_vendor_name || null, lines: r.check, total: r.line?.check_total ?? r.total, checkMade: !!r.line?.qbo_purchase_id, ready: ready.includes(r) })),
  }).replace(/</g, "\\u003c") : "";
  return (
    <>
      {feed && <script type="application/json" id="payroll-data" dangerouslySetInnerHTML={{ __html: feed }} />}
      <div className="page-head">
        <div>
          <h1>Payroll Center</h1>
          <div className="eyebrow">{p ? <>Pay period {dayLabel(p.start)} – {dayLabel(p.end)} · pay date {dayLabel(d!.payDate)}{d!.early && <> · contractor checks {dayLabel(d!.checkDate)}</>} · overtime past {d!.settings.otWeekly} hrs a week{closed && <> · <span className="pc-ok">Payroll finished ✓</span></>}</> : "Loading…"}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn" disabled={!p} onClick={() => p && setStart(periodOf(d!.settings, addDays(p.start, -1)).start)} aria-label="Previous pay period" title="Previous pay period">←</button>
          <button type="button" className="btn" disabled={!p || addDays(p.end, 1) > today} onClick={() => p && setStart(addDays(p.end, 1))} aria-label="Next pay period" title="Next pay period">→</button>
          {p && !closed && (d!.early
            ? <button type="button" className="btn" disabled={!!busy} title={`Contractor checks back to the usual date, ${dayLabel(addDays(p.end, 1))}`} onClick={async () => { setBusy("Saving…"); const r = await payEarly(p.start, null); setBusy(""); if (!r.ok) setErr(r.error); else { setMsg(`Contractor checks dated ${dayLabel(r.data!.payDate)} again.`); load(); } }}>Checks on the usual date</button>
            : addDays(p.end, 1) > today && p.start <= today && <button type="button" className="btn" disabled={!!busy} title="Date the contractor checks today, for a holiday on payday; W-2 paychecks keep the usual pay date" onClick={async () => { setBusy("Saving…"); const r = await payEarly(p.start, today); setBusy(""); if (!r.ok) setErr(r.error); else { setMsg(`Contractor checks will be dated ${dayLabel(r.data!.payDate)}; W-2 paychecks stay ${dayLabel(addDays(p.end, 1))}. Hours count through ${dayLabel(p.end)}.`); load(); } }}>Contractor checks today</button>)}
          <PayButton />
          <button type="button" className="btn primary" onClick={() => { setTab("advances"); setNewAdv(true); }}>Issue paycheck advance</button>
        </div>
      </div>

      <PayCover what="Payroll figures">
      <div className="stats">
        <button type="button" className="stat" onClick={() => setTab("payday")}><span className={"v" + (toFix.length ? " alert" : "")}>{toFix.reduce((s, r) => s + r.issues, 0)}</span><span className="k">Clock problems</span></button>
        <button type="button" className="stat" onClick={() => setTab("payday")}><span className="v">{w2.length}</span><span className="k">W-2 payroll{w2.length ? ` · ${w2Open.length ? `${w2Open.length} to enter` : "entered"}` : ""}</span></button>
        <button type="button" className="stat" onClick={() => setTab("payday")}><span className="v">{$(conTotal)}</span><span className="k">{cons.length} contractor checks · {made.length} made</span></button>
        <button type="button" className="stat" onClick={() => setTab("advances")}><span className="v">{$(advTotal)}</span><span className="k">Advances repaid this payday</span></button>
      </div>

      <nav className="aa-nav ot-nav" aria-label="Payroll sections">
        {([["payday", "Payday", 0], ["advances", "Paycheck advances", openAdv.length], ["past", "Past paydays", 0]] as const).map(([k, l, n]) => (
          <button key={k} type="button" className={"aa-tab" + (tab === k ? " on" : "")} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}><span className="ot-l">{l}</span>{n > 0 && <span className="aa-n">{n}</span>}</button>
        ))}
      </nav>

      {err && <div className="pv-err" style={{ marginBottom: 12 }}>{err} <button type="button" className="linkbtn" onClick={() => setErr("")}>Dismiss</button></div>}
      {msg && <div className="pc-msg">{msg} <button type="button" className="linkbtn" onClick={() => setMsg("")}>Dismiss</button></div>}
      {busy && <div className="pc-msg">{busy}</div>}

      {!d ? <div className="empty">{err ? "" : "Loading…"}</div> : tab === "payday" && closed && !detailsOpen ? (
        <AllDone payDate={d.payDate} closed={closed} contractors={made.length} w2={rec?.w2_paychecks ?? w2.length} total={hasW2 ? r2(checksTotal + w2Cost) : null} checksTotal={checksTotal}
          otExtra={otHalf} otHours={otHours} adv={advTotal} advPeople={rows.filter((r) => r.advance > 0).length} next={payDateOf(periodOf(d.settings, addDays(d.p.end, 1)).end)} nextStart={addDays(d.p.end, 1)} nextEnd={periodOf(d.settings, addDays(d.p.end, 1)).end}
          onDetails={() => setDetailsOpen(true)} onReopen={role === "owner" ? () => closeOut(true) : undefined} busy={!!busy} />
      ) : tab === "payday" ? (
        <div className="stack">
          {closed && <div className="pc-msg">This payday is closed out. <button type="button" className="linkbtn" onClick={() => setDetailsOpen(false)}>Back to the summary</button></div>}
          {/* Step 1: the time clock problems, the same panel as steps 2 and 3 (Oct 30, Nick) */}
          <section className={"panel" + (toFix.length ? " pc-bad" : "")}>
            <div className="panel-h">
              <div><h2>Step 1 · Time clock problems</h2><span className="faint">{toFix.length ? "Their hours are short until they're fixed; their checks wait." : "None. Everyone's hours are complete."}</span></div>
              {toFix.length > 0 && <Link className="btn primary" href="/shop/time">Fix in Time Clock</Link>}
            </div>
            {toFix.length > 0 && <div className="panel-b pc-fix">{toFix.map((r) => <span key={r.e.id} className="pc-fix-p"><b>{nm(r)}</b> <span className="bad">{r.issues} problem{r.issues > 1 ? "s" : ""}</span></span>)}</div>}
          </section>

          <section className="panel">
            <div className="panel-h">
              <div><h2>Step 2 · W-2 payroll</h2><span className="faint">QuickBooks Payroll, in its list order. Salaries are filled by QuickBooks.</span></div>
              <div className="row" style={{ gap: 8 }}>
                {!rows.some((r) => r.bonus > 0) && <button type="button" className="linkbtn pc-bonus-t" onClick={() => setBonusOn(!bonusOn)}>{bonusOn ? "Hide bonus" : "+ Add bonus"}</button>}
                <button type="button" className="btn" onClick={copyList} disabled={!w2.length}>Copy as list</button>
                {w2Open.length > 0 && (confirm === "entered"
                  ? <><button type="button" className="btn primary" onClick={entered}>Yes, it&apos;s saved in QuickBooks</button><button type="button" className="btn" onClick={() => setConfirm("")}>Cancel</button></>
                  : <button type="button" className="btn primary" onClick={() => setConfirm("entered")} disabled={!!busy}>Mark entered in QuickBooks</button>)}
              </div>
            </div>
            <div className="tbl-wrap pc-tbl">
              <table className="tbl">
                <thead><tr><th>Employee</th><th className="r pc-c-rate">Rate</th><th className="r">Regular hrs</th><th className="r">Overtime hrs</th>{w2.some((r) => r.pay.offHours) && <th className="r">Time off hrs</th>}{showBonus && <th className="r">Bonus</th>}<th className="r">Advance</th><th>Status</th></tr></thead>
                <tbody>{w2.map((r) => (
                  <tr key={r.e.id} className={r.issues ? "flag" : ""}>
                    <td><b>{nm(r)}</b>{asQb(r) && <div className="sub">In QuickBooks as {r.e.qbo_vendor_name}</div>}{r.issues > 0 && <div className="sub bad">{r.issues} clock problem{r.issues > 1 ? "s" : ""}</div>}</td>
                    <td className="r pc-c-rate">{r.e.pay_type === "salary" ? <span className="faint">Salary</span> : r.pay.rate != null ? $(r.pay.rate) : r.line?.done_at ? <span className="bad">no rate</span> : <RateCell id={r.e.id} onSaved={load} />}</td>
                    {r.e.pay_type === "salary"
                      ? <td className="r faint" colSpan={2}>QuickBooks fills it</td>
                      : <><td className="r">{h2(r.pay.regHours)}</td><td className={"r" + (r.pay.otHours ? " pc-ot" : "")}>{h2(r.pay.otHours)}</td></>}
                    {w2.some((x) => x.pay.offHours) && <td className="r">{h2(r.pay.offHours)}</td>}
                    {showBonus && <td className="r"><Money value={r.line?.bonus ?? null} disabled={!!r.line?.done_at} onSave={(v) => saveLine(r, { bonus: v })} /></td>}
                    <td className="r"><AdvanceCell r={r} disabled={!!r.line?.done_at} onSave={(v) => saveLine(r, { advance_amount: v })} /></td>
                    <td>{r.line?.done_at ? <span className="pc-ok">Entered ✓</span> : <span className="faint">To enter</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="panel-b faint pc-note">In QuickBooks: Run payroll → each person&apos;s Regular pay hours and Overtime hours, the Bonus, and the advance under Action → Edit paycheck → Employee deductions. Save for later; you review and submit.</div>
          </section>

          <section className="panel">
            <div className="panel-h">
              <div><h2>Step 3 · Contractor checks</h2><span className="faint">Print later, from {qb?.accounts[0] || "Bank Of America"}, dated {dayLabel(d.checkDate)}</span></div>
              <div className="row" style={{ gap: 8 }}>
                {!rows.some((r) => r.bonus > 0) && <button type="button" className="linkbtn pc-bonus-t" onClick={() => setBonusOn(!bonusOn)}>{bonusOn ? "Hide bonus" : "+ Add bonus"}</button>}
                {guesses.size > 0 && <button type="button" className="btn" onClick={useGuesses} disabled={!!busy}>Use {guesses.size} suggested payee{guesses.size > 1 ? "s" : ""}</button>}
                {role === "owner" && ready.length > 0 && (confirm === "checks"
                  ? <><button type="button" className="btn primary" onClick={createChecks}>Yes, create {ready.length} checks · {$(r2(ready.reduce((s, r) => s + r.total, 0)))}</button><button type="button" className="btn" onClick={() => setConfirm("")}>Cancel</button></>
                  : <button type="button" className="btn primary" onClick={() => setConfirm("checks")} disabled={!!busy || !qb}>Create {ready.length} check{ready.length > 1 ? "s" : ""} in QuickBooks</button>)}
              </div>
            </div>
            {qbErr && <div className="pv-err" style={{ margin: "10px 16px" }}>{qbErr}</div>}
            <div className="tbl-wrap pc-tbl">
              <table className="tbl">
                <thead><tr><th>Employee</th><th className="pc-c-payee">QuickBooks payee</th><th className="r pc-c-rate">Rate</th><th className="r">Regular hrs</th><th className="r">Overtime hrs</th><th className="r pc-c-pay">Regular pay</th><th className="r pc-c-pay">Overtime pay</th>{showBonus && <th className="r">Bonus</th>}<th className="r">Advance</th><th className="r">Check</th><th>Status</th></tr></thead>
                <tbody>{cons.filter((r) => !r.keyed).map((r) => {
                  const pe = payeeOf(r), g = guesses.get(r.e.id), done = !!r.line?.qbo_purchase_id;
                  const reg = r.check.filter((l) => l.desc === "REGULAR PAY").reduce((s, l) => s + l.amount, 0), ot = r.check.filter((l) => l.desc === "OVERTIME").reduce((s, l) => s + l.amount, 0);
                  return (
                    <tr key={r.e.id} className={r.issues ? "flag" : ""}>
                      <td><b>{nm(r)}</b>{!r.e.active && <div className="sub">New from uAttend</div>}{r.issues > 0 && <div className="sub bad">{r.issues} clock problem{r.issues > 1 ? "s" : ""}</div>}</td>
                      <td className="pc-c-payee">{done || !qb ? (pe?.name || <span className="faint">—</span>) : (
                        <select className="pc-payee" value={pe ? `${pe.type}:${pe.id}` : ""} onChange={(e) => { const v = e.target.value; if (v === "new") return newVendor(r); const [t, id] = v.split(":"); setPayee(r.e.id, qb.payees.find((x) => x.id === id && x.type === t) || null); }}>
                          <option value="">{g ? `Suggested: ${g.name}` : "Pick payee…"}</option>
                          {!g && <option value="new">+ Add {fullName(r.e)} to QuickBooks as a new vendor</option>}
                          <optgroup label="Vendors">{qb.payees.filter((x) => x.type === "Vendor").map((x) => <option key={"v" + x.id} value={`Vendor:${x.id}`}>{x.name}</option>)}</optgroup>
                          <optgroup label="Employees">{qb.payees.filter((x) => x.type === "Employee").map((x) => <option key={"e" + x.id} value={`Employee:${x.id}`}>{x.name}</option>)}</optgroup>
                        </select>)}</td>
                      <td className="r pc-c-rate">{r.e.pay_type === "salary" ? <span className="faint">Salary</span> : r.pay.rate != null ? $(r.pay.rate) : done ? <span className="bad">no rate</span> : <RateCell id={r.e.id} onSaved={load} />}</td>
                      {r.e.pay_type === "salary"
                        ? <td className="r faint" colSpan={2}>Salary ÷ {d.settings.period === "biweekly" ? 26 : d.settings.period === "weekly" ? 52 : 24}</td>
                        : <><td className="r">{h2(r.pay.regHours)}</td><td className={"r" + (r.pay.otHours ? " pc-ot" : "")}>{h2(r.pay.otHours)}</td></>}
                      <td className="r pc-c-pay">{r.pay.rate == null && r.e.pay_type !== "salary" ? <span className="faint">—</span> : $(reg)}</td>
                      <td className={"r pc-c-pay" + (ot ? " pc-ot" : "")}>{ot ? $(ot) : <span className="faint">—</span>}</td>
                      {showBonus && <td className="r"><Money value={r.line?.bonus ?? null} disabled={done} onSave={(v) => saveLine(r, { bonus: v })} /></td>}
                      <td className="r"><AdvanceCell r={r} disabled={done} onSave={(v) => saveLine(r, { advance_amount: v })} neg /></td>
                      <td className="r"><b>{$(r.line?.check_total ?? r.total)}</b></td>
                      <td>{done ? <span className="pc-ok">Check made ✓</span> : r.issues ? <span className="bad">Fix clock first</span> : r.pay.rate == null && r.e.pay_type !== "salary" ? <span className="pc-wait">Needs rate</span> : !pe ? <span className="pc-wait">Needs payee</span> : r.total > 0 ? <span className="faint">Ready</span> : <span className="faint">Nothing to pay</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {/* their own check layout, last (Oct 30, Nick on Linda McCoy: "make her kind of stand out… the last one") */}
            {cons.filter((r) => r.keyed).map((r) => (
              <KeyedCheck key={r.e.id} r={r} bonusOn={showBonus} payee={payeeOf(r)?.name || ""} done={!!r.line?.qbo_purchase_id} onSave={(k) => saveLine(r, { keyed: k })} onBonus={(v) => saveLine(r, { bonus: v })} onSetup={saveSetup} />
            ))}
            <div className="panel-b faint pc-note">Each check: Subcontractors - COS · REGULAR PAY, Subcontractors - COS · OVERTIME (time and a half past 40 hours a week), BONUS, and Repayment:Check Advance as a minus line for an advance. A salaried contractor&apos;s check is the salary ÷ {d.settings.period === "biweekly" ? 26 : d.settings.period === "weekly" ? 52 : 24}. Made only when you press the button, once per person per payday.</div>
          </section>

          {/* Step 4: payroll finished, closed out (Oct 30, Nick) */}
          <section className={"panel" + (closed ? " pc-done" : "")}>
            <div className="panel-h">
              <div><h2>Step 4 · Finish payroll</h2><span className="faint">{closed ? `Closed out ${new Date(closed.closed_at!).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}${closed.closed_by ? ` by ${closed.closed_by}` : ""}.` : "When the W-2 payroll is submitted in QuickBooks and the checks are printed."}</span></div>
              <div className="row" style={{ gap: 8 }}>
                {closed ? (role === "owner" && <button type="button" className="btn" onClick={() => closeOut(true)} disabled={!!busy}>Reopen</button>)
                  : confirm === "close"
                    ? <><button type="button" className="btn primary" onClick={() => closeOut()}>Yes, payroll is finished</button><button type="button" className="btn" onClick={() => setConfirm("")}>Cancel</button></>
                    : <button type="button" className="btn primary" onClick={() => setConfirm("close")} disabled={!!busy || !canClose}>Payroll finished · close it out</button>}
              </div>
            </div>
            <div className="panel-b pc-close">
              <span className={toFix.length ? "bad" : "pc-ok"}>{toFix.length ? `${toFix.length} with clock problems` : "Time clock ✓"}</span>
              <span className={conOpen.length ? "pc-wait" : "pc-ok"}>{conOpen.length ? `${conOpen.length} contractor check${conOpen.length > 1 ? "s" : ""} to make` : `${made.length} contractor checks made ✓ · ${$(r2(made.reduce((s, r) => s + +(r.line?.check_total || 0), 0)))}`}</span>
              <span className={w2Open.length && !closed ? "faint" : "pc-ok"}>{closed || !w2Open.length ? `W-2 payroll entered ✓ · ${w2.length}` : `W-2 payroll: ${w2.length} to submit in QuickBooks (closing marks them entered)`}</span>
              {closed && closed.advances_total > 0 && <span className="pc-ok">Advances repaid {$(closed.advances_total)}</span>}
            </div>
            {/* the payday's total: contractor checks + W-2 gross + FBS taxes, and the overtime in it (Oct 30, Nick) */}
            <div className="tbl-wrap pc-tbl pc-tot">
              <table className="tbl">
                <tbody>
                  <tr><td><b>Contractor checks</b><div className="sub">{made.length} check{made.length === 1 ? "" : "s"} made{advTotal ? ` · after ${$(advTotal)} in advance repayments` : ""}</div></td><td className="r">{$(checksTotal)}</td></tr>
                  <tr><td><b>W-2 employees, gross pay</b><div className="sub">{hasW2 ? <>{rec!.w2_paychecks} paychecks from QuickBooks, not counting the people left out of the Payroll Center · net {$(+(rec!.w2_net || 0))} · employee taxes withheld {$(+(rec!.w2_employee_taxes || 0))}{+(rec!.w2_deductions || 0) > 0 ? ` · other deductions ${$(+(rec!.w2_deductions || 0))}` : ""}</> : "From QuickBooks once the payroll is submitted"}</div></td>
                    <td className="r">{hasW2 ? $(+(rec!.w2_gross || 0)) : <button type="button" className="btn sm" onClick={getActuals} disabled={!!busy}>Get totals from QuickBooks</button>}</td></tr>
                  <tr><td><b>FBS taxes</b><div className="sub">Social Security and Medicare match, federal and Texas unemployment</div></td><td className="r">{hasW2 ? $(+(rec!.w2_employer_taxes || 0)) : <span className="faint">—</span>}</td></tr>
                  <tr className="pc-tot-sum"><td><b>Total payroll</b>{hasW2 && <div className="sub">W-2 with FBS taxes {$(w2Cost)}{rec?.qbo_pulled_at ? <> · from QuickBooks {new Date(rec.qbo_pulled_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · <button type="button" className="linkbtn" onClick={getActuals} disabled={!!busy}>Read again</button></> : null}</div>}</td><td className="r"><b>{hasW2 ? $(r2(checksTotal + w2Cost)) : `${$(checksTotal)} + W-2`}</b></td></tr>
                  <tr className="pc-tot-ot"><td><b>Total overtime, extra paid</b><div className="sub">The extra half on {h2(otHours)} overtime hours: what overtime cost on top of straight time</div></td><td className="r pc-ot">{$(otHalf)}</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : tab === "advances" ? (
        <Advances d={d} role={role} open={newAdv} setOpen={setNewAdv} onDone={(m) => { setMsg(m); load(); }} />
      ) : (
        <PastPaydays onOpen={(st) => { setStart(st); setDetailsOpen(false); setTab("payday"); }} onReopen={role === "owner" ? async (st) => { setBusy("Reopening…"); const r = await closePayday(st, true); setBusy(""); if (!r.ok) setErr(r.error); else { setMsg("Payday reopened."); setStart(st); setTab("payday"); load(); } } : undefined} />
      )}
      </PayCover>
    </>
  );
}

/** a money box that saves when you leave it (empty = none) */
/**
 * A contractor with their own check layout (Oct 30, Nick on Linda McCoy): hours keyed in at their rate, each extra line
 * as miles (at its rate per mile) or as dollars, tolls in dollars, a bonus, and the check as it'll be written in
 * QuickBooks. Saved as it's typed (payday_lines.keyed); locked once the check is made.
 */
function KeyedCheck({ r, bonusOn, payee, done, onSave, onBonus, onSetup }: { r: PaydayRow; bonusOn: boolean; payee: string; done: boolean; onSave: (k: Keyed) => void; onBonus: (v: number | null) => void; onSetup: (id: string, s: CheckSetup) => void }) {
  const setup = r.e.check_setup || {};
  const k: Keyed = r.line?.keyed || {};
  const [hours, setHours] = useState(k.hours != null ? String(k.hours) : "");
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries((setup.extras || []).map((x) => { const v = k.extras?.[x.key]; return [x.key, v ? String((x.per != null && v.mode !== "dollars" ? v.miles : v.amount) ?? "") : ""]; })));
  const [bonus, setBonus] = useState(r.line?.bonus != null ? String(r.line.bonus) : "");
  // the check's lines, shown when asked (Oct 30, Nick: "hidden unless you click show details")
  const [details, setDetails] = useSticky("payroll.keyedDetails", false);
  const num = (t: string) => (t.trim() === "" || isNaN(+t) ? null : +t);
  const save = (patch: Partial<Keyed>) => onSave({ ...k, ...patch, extras: { ...(k.extras || {}), ...(patch.extras || {}) } });
  const setExtra = (key: string, v: { mode?: "miles" | "dollars"; miles?: number | null; amount?: number | null }) => save({ extras: { [key]: { ...(k.extras?.[key] || {}), ...v } } });
  const rate = r.pay.rate;
  // a mileage rate, changed for good with Edit (Oct 30, Nick: "by miles… put edit… a small plain text button")
  const [editing, setEditing] = useState<string | null>(null), [perText, setPerText] = useState("");
  const savePer = (key: string) => {
    const n = num(perText); setEditing(null);
    if (n == null || n <= 0) return;
    onSetup(r.e.id, { ...setup, extras: (setup.extras || []).map((x) => (x.key === key ? { ...x, per: Math.round(n * 1000) / 1000 } : x)) });
  };
  return (
    <div className="pc-keyed">
      <div className="pc-keyed-h">
        <div><b>{nm(r)}</b><span className="pc-keyed-tag">Hours &amp; mileage keyed in</span>
          <div className="faint">Paid to {payee || "—"} · {rate != null ? `${$(rate)}/hr` : "no rate"}{setup.payAccount ? ` · pay on ${setup.payAccount}` : ""}{(setup.extras || []).length ? `, ${[...new Set((setup.extras || []).map((x) => x.account))].join(", ")} for the rest` : ""}</div></div>
        <div className="pc-keyed-st"><b className="num">{$(r.line?.check_total ?? r.total)}</b>{done ? <span className="pc-ok">Check made ✓</span> : !payee ? <span className="pc-wait">Needs payee</span> : rate == null ? <span className="pc-wait">Needs rate</span> : r.total > 0 ? <span className="faint">Ready</span> : <span className="faint">Type the hours</span>}</div>
      </div>
      <div className="pc-keyed-f" style={{ ["--kc" as string]: 1 + (setup.extras || []).length + (bonusOn ? 1 : 0) }}>
        <div className="field"><span className="lbl"><span>Hours</span></span>
          <span className="pc-in"><input type="number" min="0" step="0.25" inputMode="decimal" aria-label="Hours" value={hours} disabled={done} placeholder="0" onChange={(e) => setHours(e.target.value)} onBlur={() => save({ hours: num(hours) })} /><small>× {rate != null ? $(rate) : "—"}</small></span>
          <span className="faint">Pay {$(r.pay.regPay ?? 0)}</span></div>
        {(setup.extras || []).map((x) => {
          const v = k.extras?.[x.key] || {}, dollars = x.per == null || v.mode === "dollars", line = extraLine(x, v);
          return (
            <div key={x.key} className="field"><span className="lbl"><span>{x.label.replace(/^Gas Reimbursement\s*/i, "") || x.label}</span>
              {x.per != null && <button type="button" className="linkbtn pc-edit" onClick={() => { setEditing(x.key); setPerText((x.per || 0).toFixed(2)); }} title={`Change the rate per mile for ${x.label}`}>Edit</button>}
              {x.per != null && <span className="pc-seg" role="radiogroup" aria-label={`${x.label}: miles or dollars`}>
                <button type="button" className={!dollars ? "on" : ""} aria-pressed={!dollars} disabled={done} onClick={() => { setVals((s) => ({ ...s, [x.key]: "" })); setExtra(x.key, { mode: "miles", amount: null, miles: null }); }}>Miles</button>
                <button type="button" className={dollars ? "on" : ""} aria-pressed={dollars} disabled={done} onClick={() => { setVals((s) => ({ ...s, [x.key]: "" })); setExtra(x.key, { mode: "dollars", miles: null, amount: null }); }}>$</button>
              </span>}</span>
              <span className="pc-in">{dollars && <i>$</i>}<input type="number" min="0" step={dollars ? "0.01" : "1"} inputMode="decimal" aria-label={dollars ? `${x.label} dollars` : `${x.label} miles`} value={vals[x.key] ?? ""} disabled={done} placeholder="0"
                onChange={(e) => setVals((s) => ({ ...s, [x.key]: e.target.value }))}
                onBlur={() => setExtra(x.key, dollars ? { mode: x.per != null ? "dollars" : undefined, amount: num(vals[x.key] || "") } : { mode: "miles", miles: num(vals[x.key] || "") })} />
                {(!dollars || editing === x.key) && (editing === x.key
                  ? <small className="pc-per">$<input type="number" min="0" step="0.01" inputMode="decimal" autoFocus aria-label={`${x.label}: rate per mile`} value={perText} onChange={(e) => setPerText(e.target.value)} onBlur={() => savePer(x.key)} onKeyDown={(e) => { if (e.key === "Enter") savePer(x.key); if (e.key === "Escape") setEditing(null); }} /> a mile</small>
                  : <small>miles @ ${(x.per || 0).toFixed(2)}</small>)}
                {dollars && x.per != null && editing !== x.key && <small>dollar amount</small>}</span>
              <span className="faint">{$(line.amount)}</span></div>
          );
        })}
        {bonusOn && <div className="field"><span className="lbl"><span>Bonus</span></span>
          <span className="pc-in"><i>$</i><input type="number" min="0" step="0.01" inputMode="decimal" aria-label="Bonus" value={bonus} disabled={done} placeholder="0.00" onChange={(e) => setBonus(e.target.value)} onBlur={() => onBonus(num(bonus))} /></span>
          <span className="faint">&nbsp;</span></div>}
      </div>
      {done && <div className="pc-keyed-lock faint">The check is made in QuickBooks, so this payday&apos;s boxes are locked. Edit changes the rate per mile from now on.</div>}
      <div className="pc-keyed-more"><button type="button" className="linkbtn" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Hide check details" : "Show check details"}</button></div>
      {details && <div className="tbl-wrap pc-keyed-p">
        <table className="tbl">
          <thead><tr><th>Check line (as in QuickBooks)</th><th>Category</th><th className="r">Amount</th></tr></thead>
          <tbody>{r.check.map((l, i) => (
            <tr key={i}><td>{l.desc || <span className="faint">—</span>}</td><td>{l.account === "named" ? l.acct : l.account === "advance" ? "Repayment:Check Advance" : "Subcontractors - COS"}</td><td className="r">{$(l.amount)}</td></tr>
          ))}
            <tr className="pc-tot-sum"><td><b>Check total</b></td><td></td><td className="r"><b>{$(r.line?.check_total ?? r.total)}</b></td></tr></tbody>
        </table>
      </div>}
    </div>
  );
}

function Money({ value, onSave, disabled, placeholder = "" }: { value: number | null; onSave: (v: number | null) => void; disabled?: boolean; placeholder?: string }) {
  const [v, setV] = useState(value == null ? "" : String(+value));
  useEffect(() => setV(value == null ? "" : String(+value)), [value]);
  return <input className="pc-money" inputMode="decimal" value={v} placeholder={placeholder} disabled={disabled} onChange={(e) => setV(e.target.value)}
    onBlur={() => { const n = v.trim() === "" ? null : r2(parseFloat(v.replace(/[$,]/g, ""))); if (n !== (value == null ? null : +value) && (n == null || Number.isFinite(n))) onSave(n); }} />;
}
/** an hourly rate for someone who has none yet (a new person from uAttend), saved to their pay like Time Clock → Employees */
function RateCell({ id, onSaved }: { id: string; onSaved: () => void }) {
  const [err, setErr] = useState("");
  return (
    <span className="pc-adv" title="Their hourly rate (saved on the employee)">
      <Money value={null} placeholder="Rate" onSave={async (v) => {
        if (v == null || !(v > 0)) return;
        const { error } = await createClient().from("employee_pay").upsert({ employee_id: id, rate: v, updated_at: new Date().toISOString() }, { onConflict: "employee_id" });
        if (error) setErr(error.message); else onSaved();
      }} />
      {err ? <small className="bad">{err}</small> : <small className="bad">needs a rate</small>}
    </span>
  );
}
/** this check's advance: the plan's amount, or what's typed in (0 to skip this payday) */
function AdvanceCell({ r, onSave, disabled, neg }: { r: PaydayRow; onSave: (v: number | null) => void; disabled?: boolean; neg?: boolean }) {
  if (!r.advances.length) return <span className="faint">—</span>;
  const left = r2(r.advances.reduce((s, a) => s + a.left, 0));
  // skip this payday (Oct 30, Nick: "sometimes employees tell me to skip… an advance payment"): nothing comes out this
  // time, the plan picks up again next payday
  const skipped = r.line?.advance_amount != null && +r.line.advance_amount === 0 && r.planned > 0;
  if (skipped) return (
    <span className="pc-adv"><span className="faint">Skipped</span>{!disabled && <button type="button" className="linkish" onClick={() => onSave(null)}>Undo</button>}<small className="faint">{$(left)} left</small></span>
  );
  // tight (Oct 30, Nick: "the advance takes up a lot of space"): the amount, and under it what's left and Skip
  return (
    <span className="pc-adv pc-adv-t" title={`${$(left)} left · ${r.advances.map((a) => planLabel(a.advance)).join(", ")}`}>
      <span className="pc-adv-in">{neg && <span className="bad">−</span>}<Money value={r.line?.advance_amount != null ? +r.line.advance_amount : r.planned} disabled={disabled} onSave={(v) => onSave(v == null || v === r.planned ? null : v)} /></span>
      <small className="faint">of {$(left).replace(/\.00$/, "")}{!disabled && r.planned > 0 && <> · <button type="button" className="linkish" title="Take nothing out this payday; the plan starts again next payday" onClick={() => onSave(0)}>Skip</button></>}</small>
    </span>
  );
}

function Advances({ d, role, open, setOpen, onDone }: { d: Data; role: string; open: boolean; setOpen: (b: boolean) => void; onDone: (m: string) => void }) {
  const [emp, setEmp] = useState(""), [amt, setAmt] = useState(""), [on, setOn] = useState(localDay(new Date()));
  const [plan, setPlan] = useState<"per" | "checks">("per"), [per, setPer] = useState(""), [n, setN] = useState("2"), [note, setNote] = useState("");
  const [write, setWrite] = useState(role === "owner"), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const people = d.employees.filter((e) => e.active && !e.payday_skip);
  const byId = new Map(d.employees.map((e) => [e.id, e]));
  const thisPay = (id: string) => d.rows.flatMap((r) => r.advances).find((x) => x.advance.id === id)?.take || 0;
  type Adv = Data["advances"][number];
  const figs = (a: Adv) => { const repaid = r2(d.payments.filter((p) => p.advance_id === a.id).reduce((s2, p) => s2 + +p.amount, 0)); return { amount: +a.amount, repaid, left: r2(+a.amount - repaid), now: thisPay(a.id) }; };
  // one group per person, oldest advance first inside it; people by their newest advance
  const groupsOf = (xs: Adv[]) => {
    const m = new Map<string, Adv[]>();
    for (const a of xs) m.set(a.employee_id, [...(m.get(a.employee_id) || []), a]);
    return [...m.entries()].map(([emp, list]) => ({ emp, list: list.sort((a, b) => a.given_on.localeCompare(b.given_on)) }))
      .sort((a, b) => b.list[b.list.length - 1].given_on.localeCompare(a.list[a.list.length - 1].given_on));
  };
  const active = groupsOf(d.advances.filter((a) => !a.closed_at)), closed = groupsOf(d.advances.filter((a) => !!a.closed_at));
  const [showClosed, setShowClosed] = useSticky("payroll.advClosed", true);
  async function save() {
    setErr("");
    const amount = parseFloat(amt.replace(/[$,]/g, ""));
    if (!emp) return setErr("Pick the person.");
    if (!(amount > 0)) return setErr("Enter the amount.");
    const perCheck = plan === "per" ? parseFloat(per.replace(/[$,]/g, "")) : null, checks = plan === "checks" ? parseInt(n, 10) : null;
    if (plan === "per" && !(perCheck! > 0)) return setErr("Enter how much comes out of each check.");
    if (plan === "checks" && !(checks! > 0)) return setErr("Enter how many checks.");
    setBusy(true);
    const r = await issueAdvance({ employeeId: emp, amount, givenOn: on, perCheck, checks, note, writeCheck: write });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    const e = byId.get(emp);
    setOpen(false); setEmp(""); setAmt(""); setPer(""); setNote("");
    onDone(`Advance of ${$(amount)} for ${e ? fullName(e) : "them"} saved${write ? ` and the check is in QuickBooks (Print later${r.data?.doc ? `, #${r.data.doc}` : ""})` : ""}. It comes out of their checks starting next payday.`);
  }
  return (
    <section className="panel">
      <div className="panel-h">
        <div><h2>Paycheck advances</h2><span className="faint">Taken out of each paycheck by its plan until it&apos;s paid off</span></div>
        {!open && <button type="button" className="btn primary" onClick={() => setOpen(true)}>Issue paycheck advance</button>}
      </div>
      {open && (
        <div className="panel-b pc-form">
          <div className="field"><label>Employee</label>
            <select value={emp} onChange={(e) => setEmp(e.target.value)}><option value="">Pick a person…</option>{people.map((e) => <option key={e.id} value={e.id}>{e.last_name}, {e.first_name}</option>)}</select></div>
          <div className="field pc-sm"><label>Amount</label><input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="500" /></div>
          <div className="field pc-sm"><label>Given on</label><input type="date" value={on} onChange={(e) => setOn(e.target.value)} /></div>
          <div className="field"><label>Pay back</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value as "per" | "checks")}><option value="per">A set amount each check</option><option value="checks">Spread over a number of checks</option></select></div>
          {plan === "per"
            ? <div className="field pc-sm"><label>Each check</label><input inputMode="decimal" value={per} onChange={(e) => setPer(e.target.value)} placeholder="250" /></div>
            : <div className="field pc-sm"><label>Checks</label><input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} /></div>}
          <div className="field pc-note-f"><label>Note</label><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Car repair" /></div>
          {role === "owner" && <label className="pc-check"><input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} /> Write the check in QuickBooks (Print later, Repayment:Check Advance)</label>}
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Issue advance"}</button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
          </div>
          {err && <div className="pv-err" style={{ flexBasis: "100%" }}>{err}</div>}
        </div>
      )}
      {/* Active, then Closed under it; one person's advances together (Nick, Dec 1 2026: "sometimes I have to put 2
          paychecks in together, so they have to be grouped… indicate 2 check advances on 2 separate days") */}
      {/* one table, so Active's and Closed's columns line up; each starts with a full-width band of its own color
          (Nick, Dec 1 2026: "hard to read between active and closed"); Closed folds away */}
      <div className="tbl-wrap pc-tbl pc-advtbl">
        <table className="tbl">
          <colgroup><col className="pc-ac-emp" /><col className="pc-ac-day" /><col className="pc-ac-n" /><col className="pc-ac-plan" /><col className="pc-ac-n" /><col className="pc-ac-n" /><col className="pc-ac-n" /><col className="pc-ac-st" /></colgroup>
          <thead><tr><th>Employee</th><th>Given</th><th className="r">Amount</th><th>Plan</th><th className="r">Repaid</th><th className="r">Left</th><th className="r">This payday</th><th>Status</th></tr></thead>
          {([["Active", "being taken out of their checks", active], ["Closed", "paid off", closed]] as const).map(([title, sub, groups]) => {
            const n = groups.reduce((s2, g) => s2 + g.list.length, 0), shut = title === "Closed" && !showClosed;
            const owed = r2(groups.reduce((s2, g) => s2 + g.list.reduce((s3, a) => s3 + Math.max(0, figs(a).left), 0), 0));
            return (
              <tbody key={title} className={"pc-advgrp " + (title === "Active" ? "on" : "off")}>
                <tr className="pc-advband"><td colSpan={8}>
                  <span className="pc-advband-t">{title}</span><span className="pc-advband-n">{n}</span>
                  <span className="pc-advband-s">{n === 1 ? "advance" : "advances"} · {sub}{title === "Active" && owed ? ` · ${$(owed)} still owed` : ""}</span>
                  {title === "Closed" && n > 0 && <button type="button" className="linkbtn pc-advband-x" onClick={() => setShowClosed(!showClosed)}>{showClosed ? "Hide" : "Show"}</button>}
                </td></tr>
                {shut ? null : groups.length === 0 ? <tr><td colSpan={8} className="faint">{title === "Active" ? "No advances being repaid. Issue one with the button above." : "Nothing paid off yet."}</td></tr> : groups.map((g) => {
                  const e = byId.get(g.emp), name = e ? `${e.last_name}, ${e.first_name}` : "—";
                  const one = (a: Adv, inGroup: boolean) => { const x = figs(a); return (
                    <tr key={a.id} className={inGroup ? "pc-adv-sub" : ""}>
                      <td>{inGroup ? <span className="pc-adv-n" title={a.note || ""}>{a.note || "Advance"}</span> : <><b>{name}</b>{a.note && <div className="sub pc-adv-note" title={a.note}>{a.note}</div>}</>}</td>
                      <td className="nw">{dayLabel(a.given_on)}</td>
                      <td className="r">{$(+a.amount)}</td>
                      <td>{planLabel(a)}</td>
                      <td className="r">{$(x.repaid)}</td>
                      <td className="r">{inGroup ? $(Math.max(0, x.left)) : <b>{$(Math.max(0, x.left))}</b>}</td>
                      <td className="r">{x.now ? $(x.now) : <span className="faint">—</span>}</td>
                      <td>{a.closed_at ? <span className="pc-ok">Paid off</span> : advanceLeft(a, d.payments, d.p.start) > 0 ? <span className="faint">Repaying</span> : <span className="faint">Last payment this payday</span>}</td>
                    </tr>
                  ); };
                  if (g.list.length === 1) return one(g.list[0], false);
                  const t = g.list.map(figs), sum = (f: (v: ReturnType<typeof figs>) => number) => r2(t.reduce((s2, v) => s2 + f(v), 0));
                  return (
                    <Fragment key={g.emp}>
                      <tr className="pc-adv-grp">
                        <td><b>{name}</b><div className="sub"><span className="pc-adv-tag">{g.list.length} check advances</span> on {g.list.length} separate days</div></td>
                        <td className="nw">{g.list.map((a) => dayLabel(a.given_on)).join(" · ")}</td>
                        <td className="r"><b>{$(sum((v) => v.amount))}</b></td>
                        <td className="faint">together</td>
                        <td className="r">{$(sum((v) => v.repaid))}</td>
                        <td className="r"><b>{$(Math.max(0, sum((v) => v.left)))}</b></td>
                        <td className="r">{sum((v) => v.now) ? $(sum((v) => v.now)) : <span className="faint">—</span>}</td>
                        <td>{title === "Closed" ? <span className="pc-ok">Paid off</span> : <span className="faint">Repaying</span>}</td>
                      </tr>
                      {g.list.map((a) => one(a, true))}
                    </Fragment>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </section>
  );
}

/** every payday the Payroll Center ran (Oct 30, Nick: "save it as payday and put it to past paydays… stats… total employees,
 *  total dollar amount… reopen"): closed ones with their summary, open ones with what's been made so far */
function PastPaydays({ onOpen, onReopen }: { onOpen: (start: string) => void; onReopen?: (start: string) => void }) {
  type Row = { period_start: string; pay_date: string; checks: number; total: number; w2: number; rec: Payday | null };
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    const sb = createClient();
    Promise.all([allRows((r0, r1) => sb.from("payday_lines").select("period_start, qbo_purchase_id, check_total, done_at").order("period_start", { ascending: false }).order("employee_id").range(r0, r1), 4000), sb.from("paydays").select("*")]).then(([{ data }, { data: pd }]) => {
      const recs = new Map(((pd || []) as Payday[]).map((x) => [x.period_start, x]));
      const m = new Map<string, Row>();
      for (const l of (data || []) as { period_start: string; qbo_purchase_id: string | null; check_total: number | null; done_at: string | null }[]) {
        const x = m.get(l.period_start) || { period_start: l.period_start, pay_date: recs.get(l.period_start)?.pay_date || "", checks: 0, total: 0, w2: 0, rec: recs.get(l.period_start) || null };
        if (l.qbo_purchase_id) { x.checks++; x.total = r2(x.total + +(l.check_total || 0)); }
        if (l.done_at) x.w2++;
        m.set(l.period_start, x);
      }
      setRows([...m.values()].filter((x) => x.checks || x.w2).sort((a, b) => b.period_start.localeCompare(a.period_start)));
    });
  }, []);
  return (
    <section className="panel">
      <div className="panel-h"><div><h2>Past paydays</h2><span className="faint">Each payday run here, with what it paid</span></div></div>
      <div className="tbl-wrap pc-tbl">
        <table className="tbl">
          <thead><tr><th>Pay date</th><th className="r">People</th><th className="r">Contractor checks</th><th className="r pc-c-pay">W-2 gross</th><th className="r pc-c-pay">FBS taxes</th><th className="r">Total payroll</th><th className="r pc-c-rate">Overtime, extra</th><th>Finished</th><th></th></tr></thead>
          <tbody>{!rows ? <tr><td colSpan={9} className="faint">Loading…</td></tr> : !rows.length ? <tr><td colSpan={9} className="faint">Nothing yet. This fills in as paydays are run here.</td></tr> : rows.map((r) => {
            const c = r.rec, gross = c?.w2_gross != null ? +c.w2_gross : null, tax = c?.w2_employer_taxes != null ? +c.w2_employer_taxes : null;
            return (
              <tr key={r.period_start} onClick={() => onOpen(r.period_start)}>
                <td><b>{r.pay_date ? dayLabel(r.pay_date) : dayLabel(addDays(r.period_start, 14))}</b><div className="sub">{dayLabel(r.period_start)} – {dayLabel(addDays(r.period_start, 13))}</div></td>
                <td className="r">{c?.people ?? r.checks + r.w2}</td>
                <td className="r">{$(r.total)}<div className="sub">{r.checks} check{r.checks === 1 ? "" : "s"}</div></td>
                <td className="r pc-c-pay">{gross != null ? <>{$(gross)}<div className="sub">{c?.w2_paychecks} paychecks</div></> : <span className="faint">—</span>}</td>
                <td className="r pc-c-pay">{tax != null ? $(tax) : <span className="faint">—</span>}</td>
                <td className="r"><b>{gross != null ? $(r2(r.total + gross + (tax || 0))) : $(r.total)}</b>{gross == null && <div className="sub">checks only</div>}</td>
                <td className="r pc-c-rate pc-ot">{c?.ot_extra != null ? $(+c.ot_extra) : <span className="faint">—</span>}</td>
                <td>{c?.closed_at ? <><span className="pc-ok">Closed</span><div className="sub">{new Date(c.closed_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}{c.closed_by ? ` · ${c.closed_by}` : ""}</div></> : <span className="faint">Open</span>}</td>
                <td className="r" onClick={(e) => e.stopPropagation()}><button type="button" className="linkbtn" onClick={() => onOpen(r.period_start)}>Open</button>{c?.closed_at && onReopen && <> · <button type="button" className="linkbtn" onClick={() => onReopen(r.period_start)}>Reopen</button></>}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

/** a closed payday (Oct 30, Nick: "collapse… you're all done, next payday… like a thumbs up"): its summary, the next payday,
 *  its details and Reopen */
function AllDone({ payDate, closed, contractors, w2, total, checksTotal, otExtra, otHours, adv, advPeople, next, nextStart, nextEnd, onDetails, onReopen, busy }: {
  payDate: string; closed: Payday; contractors: number; w2: number; total: number | null; checksTotal: number; otExtra: number; otHours: number; adv: number; advPeople: number;
  next: string; nextStart: string; nextEnd: string; onDetails: () => void; onReopen?: () => void; busy: boolean;
}) {
  return (
    <section className="panel pc-alldone">
      <div className="pc-thumb" aria-hidden>👍</div>
      <h2>You&apos;re all done</h2>
      <p>Payroll for {dayLabel(payDate)} is finished and saved to Past paydays. Closed {new Date(closed.closed_at!).toLocaleString("en-US", { hour: "numeric", minute: "2-digit" })}{closed.closed_by ? ` by ${closed.closed_by}` : ""}.</p>
      <div className="pc-sum">
        <div><span>People paid</span><b>{contractors + w2}</b><small>{contractors} contractors · {w2} W-2</small></div>
        <div><span>Total payroll</span><b>{total != null ? $(total) : $(checksTotal)}</b><small>{total != null ? "with FBS taxes" : "contractor checks (W-2 not read yet)"}</small></div>
        <div><span>Overtime, extra paid</span><b className="pc-ot">{$(otExtra)}</b><small>{otHours.toFixed(2)} OT hours</small></div>
        <div><span>Advances repaid</span><b>{$(adv)}</b><small>{advPeople} {advPeople === 1 ? "person" : "people"}</small></div>
      </div>
      <div className="pc-next" aria-hidden={false}><span aria-hidden>📅</span><span><b>Next payday: {dayLabel(next)}</b> <span className="faint">pay period {dayLabel(nextStart)} – {dayLabel(nextEnd)}</span></span></div>
      <div className="pc-done-links"><button type="button" className="linkbtn" onClick={onDetails}>See this payday&apos;s details</button>{onReopen && <> · <button type="button" className="linkbtn" onClick={onReopen} disabled={busy}>Reopen</button></>}</div>
    </section>
  );
}
