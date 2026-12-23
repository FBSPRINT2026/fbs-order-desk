import { readFileSync } from "fs";
import { calcOrder, mergeSettings } from "../lib/pricing";
const d = JSON.parse(readFileSync("/tmp/chk/data.json", "utf8"));
const s = mergeSettings(d.s);
for (const o of d.o) { const c = calcOrder(o, s); console.log(o.number, "saved", o.total, "calc", c.total, "setup", c.setup, "tax", c.tax); }
