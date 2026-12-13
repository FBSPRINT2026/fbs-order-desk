import { requireBrewer } from "@/lib/draftpunk/server";
import { nutritionCode, nutritionFor } from "@/lib/draftpunk/nutrition";
import { NUTRITION_BASE } from "@/lib/draftpunk/nutritionBase";
import Shell from "@/components/draftpunk/Shell";
import NutritionLink from "@/components/draftpunk/NutritionLink";

export const dynamic = "force-dynamic";

/** your nutrition link: copy it into your health chat once; a new link retires the old one (Nick, Dec 12 2026) */
export default async function Nutrition() {
  const { brewer, userId } = await requireBrewer();
  const [code, rows] = await Promise.all([nutritionCode(userId), nutritionFor(userId)]);
  return (
    <Shell name={brewer.name}>
      <h1 className="dp-h1">Nutrition</h1>
      <NutritionLink url={`${NUTRITION_BASE}/${code}`} count={rows.length} />
      <div className="dp-card">
        <table className="dp-tbl" style={{ width: "100%" }}>
          <thead><tr><th>Beer</th><th>12 oz</th><th>16 oz pint</th></tr></thead>
          <tbody>
            {rows.slice(0, 40).map((r) => (
              <tr key={r.name}>
                <td><b>{r.name}</b><br /><small>{r.status} · {r.abv.toFixed(1)}% · {r.measured ? "measured" : "planned"}{r.when ? ` · ${r.when}` : ""}</small></td>
                <td style={{ whiteSpace: "nowrap" }}>{r.cal12} cal · {r.carbs12} g</td>
                <td style={{ whiteSpace: "nowrap" }}>{r.cal16} cal · {r.carbs16} g</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 40 && <p><small>The link shows all {rows.length} beers.</small></p>}
      </div>
    </Shell>
  );
}
