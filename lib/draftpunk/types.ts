/**
 * DraftPunk's recipe shapes (Nick, Nov 23 2026: a BeerSmith-like homebrew app for him and his club). Everything is kept
 * in US brewing units: gallons, pounds, ounces, °F, specific gravity. A recipe is stored whole in dp_recipes.data; its
 * computed numbers in dp_recipes.calc.
 */

export type FermType = "grain" | "extract" | "dry_extract" | "sugar" | "adjunct" | "fruit" | "honey" | "juice";
export type HopUse = "boil" | "first_wort" | "whirlpool" | "dry_hop" | "mash";
export type HopForm = "pellet" | "leaf" | "plug" | "extract";
export type YeastForm = "liquid" | "dry" | "slant" | "culture";
export type MiscUse = "boil" | "mash" | "primary" | "secondary" | "bottling";
export type IbuMethod = "tinseth" | "rager" | "garetz";

export type Fermentable = {
  name: string; type: FermType;
  /** potential as specific gravity of 1 lb in 1 gal (1.037 = 37 points per pound per gallon) */
  potential: number;
  /** color, °Lovibond */
  color: number;
  /** most a recipe should have, % of the grain bill */
  maxPct?: number;
  /** the mash pH this malt gives alone in distilled water (worked out from type and color when missing) */
  diPh?: number;
  /** acid malt: % lactic acid by weight */
  acidPct?: number;
  origin?: string; notes?: string;
  /** the maltster or maker (Weyermann, Briess, Ireks…): two makers' "Pilsner Malt" are two different malts */
  supplier?: string;
  /** diastatic power, °Lintner */
  diastaticPower?: number;
};
export type Hop = { name: string; alpha: number; beta?: number; form?: HopForm; origin?: string; use?: string; notes?: string; substitutes?: string };
export type Yeast = {
  name: string; lab?: string; code?: string; form: YeastForm; kind?: "ale" | "lager" | "wheat" | "wine" | "champagne" | "kveik" | "mixed";
  /** typical attenuation, % */
  attenuation: number; tempLow?: number; tempHigh?: number; flocculation?: "low" | "medium" | "high" | "very high";
  /** billions of cells in one pack (liquid) or per gram (dry) */
  cells?: number; notes?: string;
};
export type Misc = { name: string; type: "spice" | "fining" | "water_agent" | "herb" | "flavor" | "other"; use: MiscUse; notes?: string };
/** ppm */
export type WaterProfile = { name: string; ca: number; mg: number; na: number; so4: number; cl: number; hco3: number; ph?: number; notes?: string };

/** a line in a recipe: the ingredient plus how much and when */
/** pct: its share of the grain bill by weight, when the recipe is designed by percentages */
export type RFerm = Fermentable & { lid: string; lb: number; late?: boolean; /** a late addition's minutes left in the boil (Nick, Dec 6 2026: candi syrup "the last one minute"); blank = 15 */ lateMin?: number; pct?: number };
/** a hop addition; designAlpha is the alpha it was designed around when the brewer has adjusted it for the lot they
 *  bought (alpha is then the lot's; Nick, Nov 24 2026) */
export type RHop = Hop & { lid: string; oz: number; use: HopUse; min: number; tempF?: number; days?: number; designAlpha?: number; designOz?: number; designName?: string };
export type RYeast = Yeast & { lid: string; packs: number; starter?: boolean };
export type RMisc = Misc & { lid: string; amount: number; unit: string; min?: number };

/** grams for all the brewing water (split by volume between mash and sparge); acids in ml for the mash.
 *  smb: sodium metabisulfite, the oxygen scavenger for low-oxygen (LODO) brewing. */
export type Salts = { gypsum: number; cacl2: number; epsom: number; nacl: number; bakingSoda: number; chalk: number; smb?: number; lacticMl: number; phosphoricMl?: number };

export type MashStep = { name: string; kind: "infusion" | "temperature" | "decoction"; tempF: number; min: number; /** infusion: water added, qt (worked out when blank) */ addQt?: number; };
export type Mash = { name: string; grainTempF: number; /** qt water per lb for the first step */ ratio: number; steps: MashStep[]; spargeTempF: number; sparge: "batch" | "fly" | "none" };

/**
 * A fermentation step. It moves on after `days`, or (Nick, Nov 24 2026: "monitor the tilts and implement diacetyl tests
 * or step fermentation automatically") when the Tilt shows: progress = % of the way from OG to the expected FG;
 * near_fg = within untilVal points of FG; stable = no change for untilVal hours. `days` is then only an estimate.
 */
export type FermStep = { name: string; days: number; tempF: number; until?: "days" | "progress" | "near_fg" | "stable"; untilVal?: number;
  /** pressure fermentation: the spunding valve's PSI during this step (Fermzilla; Nick, Nov 24 2026) */
  psi?: number;
  /** a warming step climbs to its temperature 1°F at a time, this many hours apart (default 3), following the beer
   *  up sooner if the yeast warms it faster: a guided free rise, never a jump (Nick, Dec 8 2026: "if we're 63… go a
   *  couple hours and set 64… a couple hours…"). 0 jumps straight there. */
  riseHrsPerF?: number };

/**
 * One batch size a system brews. Each size can be brewed on its own gear (Nick, Dec 1 2026: "each size is brewed on
 * different gear… the batches are 2.5 gallons, 5 gallons and 10 gallons": the 2.5 on a small cooler and a Speidel
 * 12 L): its gear's numbers replace the system's at that size, and a size without its own gear uses the system's,
 * with the kettle losses scaled to it.
 */
export type BatchSize = { label: string; batchGal: number; aidLb?: number; gear?: SizeGear };
export type SizeGear = {
  name: string;
  boilMin?: number; boilOffGal?: number; trubGal?: number; fermLossGal?: number; tunDeadGal?: number; mashEff?: number;
  shrinkPct?: number; hopUtilPct?: number; mashEvapGalPerHr?: number; kettleGal?: number; mashTunGal?: number;
  fermenterName?: string; fermenterGal?: number; fermenterMaxPsi?: number; valveMaxPsi?: number; notes?: string;
  /** how the grain is rinsed on this gear (Nick, Dec 1 2026: the small batch is batch sparged, no RIMS) */
  sparge?: "batch" | "fly" | "none";
  /** what heats the water and holds the mash ("Sous vide in the HLT", "RIMS tube") */
  heats?: string;
  /** mash thickness on this gear, qt per lb (a sparged cooler mash is thicker than a no-sparge one) */
  mashRatio?: number;
  /**
   * what the spent grain keeps, gal per lb: it goes by how the grain drains, not by the sparge (Nick, Dec 1 2026):
   * drained in a mash tun, batch, fly or no-sparge, about 0.125; a brew-in-a-bag squeezed, 0.06–0.08
   */
  absorbGalPerLb?: number;
  /**
   * brewed indoors (Nick, Dec 1 2026: the small batch "is to brew indoors to get out of the hot and cold… a pilot batch
   * system"): the outdoor weather never changes its boil-off or brew day
   */
  indoors?: boolean;
  /** low-oxygen brewing on this gear; a recipe brewed on it takes this (Nick: LODO is dialed in only on the 5 gal) */
  lodo?: boolean;
  transferGal?: number;
  heatPot?: string;
  deox?: "boil" | "yeast";
  /** this gear's own brew days' boil-off, newest first (it learns from its own brews, never the system's) */
  boilLog?: { date: string; galHr: number; weather?: Weather }[];
};
export const GEAR_KEYS = ["boilMin", "boilOffGal", "trubGal", "fermLossGal", "tunDeadGal", "mashEff", "shrinkPct", "hopUtilPct", "mashEvapGalPerHr", "kettleGal", "fermenterName", "fermenterGal", "fermenterMaxPsi", "valveMaxPsi", "sparge", "heats", "mashRatio", "absorbGalPerLb", "indoors", "lodo", "transferGal", "heatPot", "deox"] as const;

export type Equipment = {
  name: string;
  /**
   * the batch sizes this system brews (Nick, Nov 24 2026: "BrewBuilt No-Sparge RIMS, and then 3 gallon, 5 gallon,
   * 10 gallon"): each a label and its volume into the fermenter; losses left in the kettle scale with it
   */
  sizes?: BatchSize[];
  /** the gear this size is brewed on, when it isn't the system's own (shown with the size) */
  gear?: string;
  /** rice hulls (any process aid) used at this size, lb (Nick, Nov 24 2026: ½ lb small batch, 1 lb 5 gal, 1½ lb 10 gal) */
  aidLb?: number;
  /** volume into the fermenter, gal */
  batchGal: number;
  boilMin: number;
  /** gal per hour */
  boilOffGal: number;
  /** left in the kettle (trub and chiller), gal */
  trubGal: number;
  /** lost in the fermenter (yeast cake), gal */
  fermLossGal: number;
  /** under the false bottom, gal */
  tunDeadGal: number;
  /** grain absorbs, gal per lb */
  absorbGalPerLb: number;
  /**
   * mash efficiency, %: how much of the grain's sugar reaches the kettle before the boil (conversion and lautering
   * together). Nick, Nov 23 2026: no brewhouse efficiency going in: mash efficiency and the volumes (boil-off, losses)
   * are the two things a brewer controls; brewhouse efficiency is only shown as a result.
   */
  mashEff: number;
  hopUtilPct: number;
  /** water lost from the mash while it recirculates, gal per hour (small for a lidded LODO mash) */
  mashEvapGalPerHr?: number;
  /** cooling shrinkage, % */
  shrinkPct: number;
  /** feet above sea level (lowers the boiling point and hop utilization) */
  elevationFt: number;
  kettleGal?: number; fermenterGal?: number; notes?: string;
  /** the fermenter's pressure rating, PSI (a Fermzilla All Rounder is rated 35); spunding above it is flagged */
  fermenterMaxPsi?: number; fermenterName?: string;
  /** the most the spunding valve can be set to (Nick, Dec 8 2026: his Duotight goes to 15 PSI) */
  valveMaxPsi?: number;
  /** where this system brews (its brew-day weather comes from here, no phone location needed) */
  place?: { name: string; lat: number; lon: number };
  /** how the grain is rinsed on this system; a recipe brewed on it (or a size of it) takes this */
  sparge?: "batch" | "fly" | "none";
  /** what heats the water and holds the mash */
  heats?: string;
  /** mash thickness on this system, qt per lb */
  mashRatio?: number;
  /** brewed indoors: the weather doesn't change its boil-off */
  indoors?: boolean;
  /**
   * Volumes are what's in the vessel (Nick, Dec 2 2026: "whenever we talk about volume I am figuring the volume in the
   * pot… I transfer it and then I lose some in the hoses"): the strike water is measured in the pot it's heated in, and
   * this much of it stays behind on the way to the mash (pot below the valve, hoses, pump, RIMS tube)
   */
  transferGal?: number;
  /** the pot the water is heated in ("Blichmann kettle", "HLT") */
  heatPot?: string;
  /** how the strike water's oxygen is taken out for LODO: boiled, or scavenged by yeast */
  deox?: "boil" | "yeast";
  /** this brewer brews low oxygen: new recipes on this equipment start with LODO on */
  lodo?: boolean;
  /** each logged brew day's real boil-off with its weather, newest first (the calm-day boil-off is learned from these) */
  boilLog?: { date: string; galHr: number; weather?: Weather }[];
};

/**
 * Brew-day weather (Nick, Nov 23 2026: "we brew outside so boil off rate can be affected by cool dry weather or humid hot
 * temps"). The equipment's boil-off is for a calm 70°F, 50% humidity day; this moves it for the day's weather.
 */
export type Weather = { tempF: number; rh: number; windMph: number; /** barometer, inHg (kept with the brew; the boil-off reads temp, humidity and wind) */ pressureIn?: number; at?: string };

/**
 * keg: force carbonate; spund: cap the fermenter with a spunding valve near the end of fermentation (Nick and Jeff,
 * Nov 24 2026: closed transfers, spunding, force carb as needed); the rest prime bottles. tempF is the serving temp.
 */
export type Carb = { vols: number; method: "corn_sugar" | "table_sugar" | "dme" | "honey" | "keg" | "spund"; tempF: number; /** spund: cap this many gravity points above FG */ spundPts?: number;
  /** harvest fermentation CO2 to purge kegs for closed transfers (Nick, Nov 24 2026) */ harvest?: boolean };

export type RecipeType = "all_grain" | "extract" | "partial_mash" | "biab" | "mead" | "cider" | "wine";

export type Recipe = {
  version: 1;
  name: string; brewer?: string; type: RecipeType; styleId?: string; notes?: string; tasteNotes?: string;
  equipment: Equipment;
  ferms: RFerm[]; hops: RHop[]; yeasts: RYeast[]; miscs: RMisc[];
  /**
   * Designing by grain percentages (Nick, Nov 24 2026: "we design around grain percentages"): each fermentable's share
   * of the bill and a target OG; the pounds are worked out (fromPercents) for this equipment and mash efficiency.
   */
  byPercent?: { on: boolean; targetOg: number };
  /** the equipment it came with from BeerSmith (or another app): offered as "As imported" beside the brewer's own */
  imported?: Equipment;
  ibuMethod: IbuMethod;
  mash: Mash;
  water: { source: WaterProfile; target?: WaterProfile; salts: Salts; spargeSalts?: boolean; spargeAcidMl?: number;
    /** low-oxygen brewing (Nick and Jeff, Nov 23 2026): sodium metabisulfite in the brewing water, mg per liter */
    lodo?: { on: boolean; smbMgL: number };
    /** Bru'n Water (Dec 6 2026): the profile picked by name; blank = the app picks one for the beer */ profile?: string;
    /** salts and acid worked out to the profile and target pH (the default), or typed by hand (false) */ auto?: boolean;
    /** the mash pH to aim for; blank = the app picks one for the beer */ targetPh?: number;
    acid?: "lactic" | "phosphoric"; /** % strength */ acidStrength?: number; cacl2Form?: "dihydrate" | "anhydrous" };
  ferment: FermStep[];
  carb: Carb;
  /** the weather expected on brew day (moves the boil-off and the water amounts) */
  weather?: Weather;
  /** what the brewer chose for the yeast starter tool */
  starter?: { liters: number; stir: boolean; packDate?: string };
};

export type Calc = {
  og: number; fg: number; abv: number; ibu: number; srm: number; buGu: number; calories: number;
  preBoilGal: number; preBoilGravity: number; postBoilGal: number;
  totalGrainLb: number; mashWaterGal: number; spargeWaterGal: number; strikeTempF: number;
  mashPh: number; water: WaterProfile; color: string;
  hopIbus: Record<string, number>;
  fermPct: Record<string, number>;
  attenuation: number;
  /** what the brewhouse efficiency comes out to, % (a result, never an input) */
  brewhouseEff: number;
  /** the boil-off used today, after the weather, gal per hour */
  boilOffGal: number;
  /** wort into the fermenter and beer packaged, gal */
  intoFermGal: number; packagedGal: number; postBoilColdGal: number;
  /** warnings a brewer should see (grain over its max %, kettle too small…) */
  notes: string[];
  /** the brewing water, Bru'n Water's way: profile, target pH, salts, acid and what the mash comes out to */
  waterPlan: WaterPlan;
};
export type WaterPlan = {
  auto: boolean; profile: WaterProfile; /** the app picked the profile (none picked by hand) */ pickedProfile: boolean;
  targetPh: number; pickedPh: boolean; ph: number;
  /** grams for all the water */ salts: { gypsum: number; cacl2: number; epsom: number; bakingSoda: number };
  acid: "lactic" | "phosphoric"; acidStrength: number; /** ml, into the mash */ acidMl: number;
  smbG: number; smbPpm: number; cacl2Form: "dihydrate" | "anhydrous";
  waterGal: number; mashGal: number; source: WaterProfile; flags: string[];
  /** the style's consensus water (ranges and dead center, lib/draftpunk/waterStyles.ts) and the style it's for */
  family: import("./waterStyles").WaterFamily; familyFor: string;
};
