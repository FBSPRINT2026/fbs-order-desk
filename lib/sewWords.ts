/**
 * What a photo the customer approves is called: an embroidery sew-out, or a screen print press check (Nick, Dec 8 2026).
 * Both are sewouts rows (kind "sewout" | "press"), sent and answered the same way; every word the customer reads comes
 * from here.
 */
export function sewWords(kind?: string | null) {
  return kind === "press"
    ? { a: "press check", A: "Press check", made: "printed on our press the same way the whole run will print", photo: "A photo of the first shirt off our press", plural: "Press checks" }
    : { a: "sew-out", A: "Sew-out", made: "stitched the same way the whole run will sew", photo: "A photo of your logo stitched on our machine", plural: "Sew-outs" };
}
