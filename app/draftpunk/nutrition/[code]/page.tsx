import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { nutritionFor, ownerOfCode } from "@/lib/draftpunk/nutrition";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Homebrew nutrition", robots: { index: false, follow: false } };

/**
 * The private nutrition link (Nick, Dec 12 2026): no sign-in, so his health chat (or anyone he gives the link to) can
 * read the calories and carbs of every beer he's made. Plain text and one table, so a reader that only sees the page's
 * words gets every number. The code is the only key (dp_shares); a new code from DraftPunk → Nutrition retires this one.
 */
export default async function NutritionShare({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const owner = await ownerOfCode(code);
  if (!owner) notFound();
  const rows = await nutritionFor(owner);
  const today = new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" });
  return (
    <main style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px", lineHeight: 1.45 }}>
      <h1 className="dp-h1">Homebrew nutrition</h1>
      <p>
        Calories and carbohydrates for each homebrewed beer, per 12 oz and per 16 oz pint, as of {today}. One line per beer,
        its most recent batch; beers on tap are listed first. Numbers come from the beer&apos;s original and final gravity
        (the standard brewing formula). &quot;Measured&quot; means real gravity readings; &quot;planned&quot; means the
        recipe&apos;s targets, usually within about 5%. Fat is 0 g; protein is about 1–2 g per 12 oz.
      </p>
      <table className="dp-tbl" style={{ width: "100%" }}>
        <thead><tr><th>Beer</th><th>Status</th><th>ABV</th><th>12 oz</th><th>16 oz pint</th><th>OG / FG</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td><b>{r.name}</b>{r.when ? <><br /><small>brewed {r.when}</small></> : null}</td>
              <td>{r.status}</td>
              <td style={{ whiteSpace: "nowrap" }}>{r.abv.toFixed(1)}%</td>
              <td style={{ whiteSpace: "nowrap" }}>{r.cal12} cal · {r.carbs12} g carbs</td>
              <td style={{ whiteSpace: "nowrap" }}>{r.cal16} cal · {r.carbs16} g carbs</td>
              <td style={{ whiteSpace: "nowrap" }}>{r.og.toFixed(3)} / {r.fg.toFixed(3)} · {r.measured ? "measured" : "planned"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No beers yet.</p>}
    </main>
  );
}
