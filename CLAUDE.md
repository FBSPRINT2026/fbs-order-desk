# FBS Order Desk: house rules for changes

**Read `docs/SHOP-MEMORY.md` before anything else, every session** (Nick, Dec 4 2026): how Nick works, the people,
every customer's programs and pricing, the money routines, how orders come in and are made, what's open. It's shared:
Nick's and Amanda's sessions both read it and both add to it ("Amanda's Claude also needs to contribute to the
memory", Nick, Dec 4). When Nick or Amanda teaches or corrects something (a price, a customer's way of ordering, a
preference, a mistake), write it there the same day, say who and when ("Amanda, Dec 5"), replace what it outdates, and
ship it like any change. Start from the newest copy (`git pull`) so neither erases the other's.

**More than one person works on this site (Nick and Amanda). Read `docs/WORKING-ON-THE-SITE.md` first: start from the
newest code, ship small and often with `SHIP_BY=<Nick or Amanda> bash scripts/ship.sh "what changed"`, read `tail -30 docs/SHIP-LOG.md` to see what the other person changed, never force-push.**
**Only Nick changes these rules and the handbook. Anyone else's idea for a rule goes in `docs/SUGGESTIONS.md` for him to
decide; never re-suggest what's under its "Not doing" (Nick, Nov 11 2026).**

- **Permanent solutions, never patches (the first rule; Nick, Oct 28 2026: "this is a system we're gonna use for five
  years, maybe more… we want really good permanent solutions that fix the problems, not 'we found a way to do this one
  order right'… when you fix a problem, you've gotta be fixing it so that it figures out 10 other problems").**
  - **Fix the kind of problem, not the case.** Before changing anything, find the root cause and name the whole family of
    problems it belongs to: "it read a total row as an order line", not "McKenna's extras"; "it didn't see shirts drawn
    in a file", not "LYL 102326.ai". The fix has to handle every member of that family, including ones nobody has hit yet.
  - **No special-case rules.** Never key behavior on one customer, one file name, one form layout or one order (no "if the
    name says mockup", no "McKenna's third row"). Use general abilities instead:
    - look at the actual content the way a person would;
    - check the result against the source itself: every total on the paperwork is accounted for, sizes add up, and the
      art fits the shirt;
    - learn from what staff correct, so a saved before-and-after from a real job guides the next similar one.
  - **Systems that learn over special cases.** When the shop teaches something (a correction, a returned DST, a fixed
    order), it should be kept and used automatically next time, for everyone, without anyone ticking "remember".
  - **Leave it better than one fix.** When you meet a special-case rule from before, replace it with the general one in
    the same change.
  - **Prove it on more than the one case.** Before calling it fixed, try it on the order it was found on and on other
    real past jobs of the same kind (other customers, other files), and say what they showed.
  - **Say what it covers.** When you tell Nick it's fixed, name the family of problems the fix covers and what else it
    will now catch, not just the order it was found on.

- **Toggles remember their setting, for a while.** Every toggle, tab, view switch or filter a person sets must stay set after a
  refresh or when they come back soon (Nicholas, Sep 29 2026); a page not visited for 2 hours goes back to its defaults
  (All, every status) (Nick, Nov 3 2026: "if you haven't gone back to a page in a while, it should reset to all"). The
  left menu's own settings (`nav.*` keys) are kept. Use `useSticky("area.name", default)` from
  `lib/useSticky.ts` instead of `useState` for these. It saves to this browser's localStorage under `fbs:<key>`.
  Don't use it for data, drafts in progress, pop-ups being open, or search boxes.
  In the customer portal nothing is remembered: leave a screen and come back and its tabs and filters are the defaults
  again (Nick, Nov 2 2026: "it should just go back to all"); `useSticky` does this itself.
- **Printavo is gone** (closed Nov 14 2026; Nick, Nov 15: "remove all the Printavo sync features… only thing I wanna
  keep is a little P next to the invoice that signify it was made in that system"). Nothing talks to Printavo any more:
  no sync, no Send to Printavo, no import (their schedules are off, migration 315). What it had up to Nov 13 3:28 PM is
  ours for good: old jobs in `archived_orders` (the P mark, `components/PrintavoMark.tsx`), their files in our storage,
  read through `lib/printavoOld.ts`. A 40,000 job that was run from Printavo now takes our own statuses like any order.
- Secrets live in Vercel env vars, added by Nicholas. Never put keys or passwords in code, chat or the database.
- **Pay is hidden until a PIN** (Nick, Nov 16 2026: "leave our login open on an employee's computer… people get really
  weird if they see what other people make"). Every pay rate, paycheck, crew rate and labor cost goes through `payMoney`
  (lib/format.ts: "$•••" until shown) or sits in `<PayCover>`; Show pay (`PayButton`, components/PayLock.tsx) asks the
  person's own PIN (scrambled in `pay_pins`, set the first time), and it hides again after 10 minutes untouched
  (lib/payLock.ts). New pay figures go through these.
- **Spanish toggle.** Every shop page has "Translate to Spanish" at the top right (not the customer portal: removed Oct 15 2026, Nicholas) (`components/Translate.tsx`).
  It swaps the page's text in place and saves each phrase's Spanish in `ui_translations`. Put `data-notranslate` on
  anything that must stay exactly as written (codes, a signature, legal text). Inputs, selects and textareas are never touched.
- **Toolbars never scroll sideways** (Nicholas, Oct 15 2026). A row of tabs or buttons must fit: when it doesn't, the
  buttons show icons only, then the row wraps. `components/ToolbarFit.tsx` does this for `.aa-nav`, `.ot-nav`,
  `.ibx2-tabs`, `.mf-bar` and anything with `data-toolbar`; give new toolbars icons and one of those hooks.
- **Nothing scrolls sideways, tables included** (Nick, Oct 30 2026: "remove the horizontal scroll bars… by default, we
  don't want that anywhere on the site, so you would never build that"). A table fits its panel: text cells wrap (money,
  numbers, dates and statuses stay on one line), cells tighten on narrower screens (`table.tbl` has no min-width), and a
  column that's only sometimes needed is hidden behind a small button that adds it back (the Payroll Center's
  "+ Add bonus"), or two values share a cell on two lines. Never fix a too-wide table with a scroll bar.
- **Tables are fitted for you** (Nick, Oct 30 2026: "we've literally talked about this like 25 times… why can't you just
  write a rule so this doesn't happen again?"). `components/TableFit.tsx`, mounted for every page, measures every table:
  when it's wider than its box or a cell is narrower than a word in it (a side panel squeezing the page, a phone), the
  table becomes stacked rows with each column's name in front, and goes back when there's room. Don't build a
  table-only phone layout or a sideways scroll; put `data-nofit` only on a table that must never stack.
  Columns never run into each other (Nick, Nov 10 2026): don't give a column a fixed width its contents can outgrow
  ("Nov 11 · tomorrow" in a 96px Due column); TableFit also lays out by contents any `table-layout:fixed` table whose
  cell spills into the next column (`tbl-fitcols`).
- **A side panel squeezes the page like a narrower window** (Nick, Nov 3: "when you scale down the job center… it looks
  good but when you create an order in that panel comes up… it acts completely different"). `components/DockFit.tsx`,
  mounted for every page, moves every `(max-width/min-width)` rule by the open panel's width (`.dla-bg.dock`), so the
  page lays out for the room it really has. Keep writing width rules as usual; a layout that lives in a box of its own
  (a list in a panel) uses a container query (`container: name / inline-size`, as `.pjr-list` does), never the window.
- **Pop-ups never open off the page** (Nick, Nov 12: "if you're at the bottom of the browser and you right-click… it
  doesn't pop up off the page"). `components/PopFit.tsx`, mounted for every page like TableFit, moves anything that floats
  over the page (`position: fixed` placed by top/left: right-click menus, dropdowns, popovers) back inside the window, up
  from the bottom and in from the right, and one taller than the window scrolls inside. Place a menu at the pointer as
  usual; put `data-nopopfit` only on one that must stay exactly where it's put.
- **Dragging scrolls with you** (Nick, Nov 12: "as you're dragging it, use your scroll wheel… it's not working smooth").
  `components/DragScroll.tsx`, mounted for every page: while anything is dragged, the wheel scrolls the page (or the box
  under the pointer) smoothly, and holding near the top or bottom edge scrolls that way. Never build a drag-only scroll.
- **Every feature's class names are its own** (Oct 31: the Assistant's to-do cards were squeezed and stacked because
  the Inbox's after-send pop-up and the Artwork shelf also defined `.as-card` / `.as-t` in the global stylesheet). Give a
  new feature its own prefix, grep `app/globals.css` for a name before using it, and run `node scripts/css-clashes.mjs`
  after adding styles: it lists names two features both define.
- **Nothing gets squished** (Nick, Oct 30 2026: "same thing here… keeps writing that way. Can we not do that moving
  forward?", a name wrapping one word per line under a line item, an account # box squeezed to a sliver). Before
  shipping any new piece of a page, look at it in the narrowest place it shows (the order page's side panels, a phone):
  text never wraps a word per line, a row added under a grid line spans the full width (`grid-column:1/-1`), and fields
  keep a readable width (`minmax(…)` / wrap the row, never fixed pixel columns that crush the middle one). A short form
  (a few fields and a button) sits on one line when there's room.
  **It's also measured on every page** (Nick, Nov 1: "I've had to tell you this… 20 times, maybe 30… write it in the
  rules"): `components/SquishFit.tsx`, mounted for every page like TableFit, finds text narrower than its own longest
  word that runs 3+ lines and gives it its own full-width line in its row. It's a safety net, not the design: a row in a
  side panel (Create order, Create reorder, the AI order helper, a dock) is built stacked from the start (picture beside a
  column of name, then the field under it; never three columns side by side), and a switch of 3+ options in a panel is
  a one-line segmented bar with short words (`grid-template-columns:repeat(n,minmax(0,1fr))`), never chips that wrap.
- **Each AI tool is ONE tool, used in many places** (Nicholas, Oct 23 2026: "think of each of these as an individual
  tool that just gets applied multiple places in the site… the create order is in email, it's in the ClickUp thing, it's
  in the projects area… one uniform tool that works throughout the site"). Every AI tool is listed in `lib/aiTools.ts`
  (shown in AI Workbench → Tools) with the component that IS the tool and the places it opens from. A button for a tool
  anywhere opens that component (Create order = `components/tools/CreateOrderTool.tsx`); never copy or fork a tool's flow
  into a page. Fix or change it in the tool, and add a new place to its `places` list.
  **When a tool gets a new version, every way into the old one opens the new one in the same change** (Nick, Oct 27:
  Order goods from an invoice still opened the old page after the new right-side panel was built for email). Search for
  the old component, its page route and links to it (`/shop/order-goods?order=`, to-dos, alerts, Ask AI menus) and
  point them all at the one tool; an old page left for another use opens the tool when it's given a link's params.
- **Fix it everywhere, once** (Nick, Oct 28 2026: "I have to tell you everywhere when there's a problem that's
  universal… you just fix it in one spot at a time… what do I need to tell you so that you fix it everywhere?"). When
  something is wrong in one place, it's wrong everywhere the same thing is shown or worked out: search the whole app for
  every place that draws or computes it (grep the component, the field, the helper) and fix them all in the same
  change. If they don't already share one piece, make one and point every place at it, so it can't drift again:
  - a logo's small picture anywhere: `components/LogoThumb.tsx` (never a bare `<img>` of a logo's preview);
    an order print's logo: `PrintThumb` from the same file (its inks on its garment's color);
  - a garment's color anywhere (tiles, swatches, close-ups, printed pages): `lineColor(line)` from `lib/mockup.ts` (the
    color picked in the Mockup Creator, else the color the mockup drew it in (`shade`, saved with each mockup), else its name), passed to `guessHex` / `shirtBg` / LogoThumb (Nick, Oct 29: "the
    boxes… permanently fix this problem throughout the site");
  - an ink's screen color: `colorHex` from `lib/inkColors.ts` (the Ink Room's stocked inks are loaded for every shop page
    by the shop layout, `components/StockInkSeed.tsx`, and for the printed pages by `app/print/[id]/page.tsx`; and everywhere a price is worked out, the QuickBooks sync and server actions included, through `mergeSettings`: the database keeps `settings.data.stockInks` in step with the Ink Room, migration 309; Nick, Nov 12, #40481's Black Light Green read as a black on the server, no underbase);
  - what a group's mockup picture is, wherever it came from (ours, a placement picture, a visual mockup, the customer's
    own): `groupPictures` in `lib/mockupFresh.ts` (the work order, the phone's Proof, the schedule's job card; Nick, Nov 13,
    #40380's Proof was empty); on a phone a picture opens full screen to pinch and zoom (`components/job/PinchView.tsx`);
  - a group's saved mockup pictures: `lib/mockupFresh.ts` (`mockupHref` for every link into a group's mockup, so a logo
    mockup opens the logo builder; the save stamps `mockupArt`, and the order page redraws stale pictures by itself;
    anything that swaps a group's pictures for others clears `mockupArt`);
  - the thread on each needle of a stitch file (its picture, chips, sew sequence, work order, sew-out): `needleThreads` /
    `stopColors` in `lib/needleThreads.ts` (a worksheet that only names colors, "8 Dark Blue", is needle 8 in a color, not
    a thread or a PMS: the order's thread nearest that color goes on it);
  - where an embroidered print is in digitizing: `digitizeState` / `digitizeStamp` in `lib/digitizeStatus.ts` (the
    Digitizing page's tabs and the order's print stamps).
    An EMB alone is a digitized logo (`lib/embFile.ts` reads its size, stitches, stops, threads and TrueView picture;
    Nick, Nov 10 2026): the print says "DST needed" until embroidery adds the DST on the logo, which confirms that file.
  When you tell Nick it's fixed, say where else it was fixed.
- **Lists over 1,000 rows are read in pages** (Oct 31: the database answers at most 1,000 rows per request whatever
  `.limit()` says, so the Time page's pay period, a mail folder, the dashboard's Printavo jobs and SanMar's styles were
  quietly cut at 1,000). Any read that can pass 1,000 rows goes through `readAll` / `allRows` from `lib/readAll.ts`
  with a fixed order (end with `.order("id")`). Run `node scripts/big-reads.mjs` after adding a query: it lists any
  `.limit()` over 1,000 that isn't paged, and any growing table (orders, customers, logos, mockups, payments, messages…)
  read whole in one go (Nov 1: logos grow 100+ a week; the shop's order list, the order page's customer list and the
  Artwork page all read whole tables).
- **A customer's weekly run** (Nick, Nov 16 2026, All My Sons: "if they came in last Thursday… this week's… after Thursday…
  next Tuesday, with the due date at the end of the week"): an order training's default `run` (cutoff, run day, due day;
  Settings → Order training → Order defaults → Weekly run) sets a new order's production and in-hands dates from when the
  job came in (`runDates` in `lib/orderTrainings.ts`), unless the job names its own date.
- **POs read row by row** (Nov 16 2026, the AMS POs): a PDF's words are put back in line order for checking
  (`readingText`), a PO whose sizes are rows under each garment is read by code (`sizeRows`, fed to the reader and the
  order helper with the size grid), a size and its number pair only on the same line, and a supplier's confirmation is
  left out of the paperwork check whenever there's other paperwork.
- **Order reader rules.** When you change the email/PO order reader's rules (`lib/ai/emailOrder.ts`), raise `READER_REV`
  there, or Create order keeps reusing readings saved with the old rules (Oct 24 2026).
- **One PMS matching fee per PMS color per order** (Nick, Oct 24 2026: "if you have a same color on the front and the
  back, like the same PMS… you only have one PMS matching fee"). The same PMS (matched by its number: "PMS 230 C" = "230C")
  on several prints or groups of one order is charged once, on its first print. `calcGroup` / `calcOrder` in
  `lib/pricing.ts` do this through the shared `seen` set; any new pricing path must go through them.
- **The same print across groups** (Nick, Nov 9 2026, #40496: "as long as you have the same artwork across a job… quantity
  discounts can apply across different groups… if there's a different color, I just do a color change"). The same logo at
  the same spot and size (`printSizeKey`) in several groups of one order is one print: one set of screens (a group that
  needs more, an underbase on a dark shirt, pays only for those), its pieces counted together for the price break, and
  each ink printed differently charged as a color change without anyone ticking it (`calcOrder` in `lib/pricing.ts`; a
  color change set by hand, `Imprint.changeOf`, wins). Another size is its own print. Picking a logo already on the order
  in the Mockup Creator brings it in the way it's used there (`swapLogo`), and the print says "Same print as …" or warns
  about the size.
  Prints set as a color change of one another by hand (`changeOf`) are the same print too: one set of screens however many
  groups use them, and their pieces counted together for the price break.
- **A price set by hand is the price** (Nick, Nov 12 2026: "if it says $1, just leave it $1"): a garment line with its
  price typed in (`priceOverride`) gets no wholesale minimum on top (`minCharge` in `calcGroup`, `lib/pricing.ts`); the
  12-piece minimum only fills in when the price is the price list's own.
- **A program's screen price is for every screen** (Nick, Nov 10 2026: Tiger Blue "always pays $15 per screen new or
  remake"): `screenFeeOf` in `lib/pricing.ts`; a remake fee never overrides it.
  A program can also charge a print's youth screens but price youth and adult pieces together at the group's break
  (`RateCard.youthTogether`, Tiger Blue; Nick, Nov 10 2026: "he gets the qty discount… but pays for the screens").
- **A reseller's end clients are separate customers to the order reader** (Nick, Nov 10 2026: "anytime I use the order
  helper and it detects Nine18, it thinks everything is All My Sons"). Nine18 orders for All My Sons, Armstrong, New City
  Moving…: a job only gets the rules, worked examples, brand logos and program rate card of the end client it names
  (`trainingsForText`, `loadExamples`' same-client check, `logosOnFile(…, jobText)` / `namesBrand`, `cardForOrder`'s match
  words). A job for an end client with nothing on file is read from scratch, never as the customer's biggest client.
  **"No" to the rules question means from scratch** (Nick, Nov 10 2026: "it doesn't know who it is, it doesn't know
  what it is"): on the Create order card, while "This looks like a … order" is asked and after "No, use the card",
  everything the card makes is read as a new customer's job (`SCRATCH` / `isScratch` in `lib/emailOrderShared.ts`): no
  trainings, examples, memories, logos, past-job matching, learned styles or file guesses, standard or master mockups,
  training defaults, program pricing or confirmed specs. Only rules or a past job staff pick by hand still count. New
  customer knowledge in the reader or Create order goes behind `knowId` / `scratch` too.
- **Names on pieces are the line's personalization** (Nick, Nov 10 2026: the order helper "is not using the add
  personalization tool"). Anything that makes or changes an order puts names on `GLine.persList` (what "Add
  personalization" makes, charged per name) through `persFromNames` in `lib/persNames.ts`: the order reader and the AI
  order helper's line field `personalization`. Never in a print's notes or a line note. The helper's free edits are
  checked against `lib/orderShape.ts` (every key the order's types have, kept in step by the compiler): a made-up field
  is refused, never saved where nothing reads it. Add a new order field to the type and the compiler sends you there.
- **A customer's own separations** (Tiger Blue sends seps with every order; Nick, Nov 11 2026: "this is how we're going
  to put these orders in moving forward"). When a customer sends their own separations, the order is made the way the
  Create order card picks it: their mockup picture is the visual mockup (`customerMockups`, "Visual mockup · theirs,
  printed from their films"), their separation file (the .ai) goes on each print as Customer separations
  (`custSeps.films`), and the color count and inks come off their order form and mockup. A PSD or other extra file they
  send is reference only. Never build a Mockup Creator logo from their files or swap the card's pick for their art file
  (that read #50030's front as 1 white color and put the PSD on the back).
  Their work order (Nick, Nov 12, #40382): page 1 as always, then their mockup as big as the page goes with each print's
  inks as a line under it, and no press sheets (nothing to show but black boxes): `theirSeps` in `WorkOrderDoc`.
  Many products, a few pieces each (Nick, Nov 13, option B, #50021's 13 one-piece garments on 3 pages): a group with more
  than 8 garments averaging 3 pieces or fewer lists them in two columns, one line each ("XL 1", "S 2 · M 1", a box for
  the count), about 30 on the job page (`compactLines` / `CompactLine` in `app/print/[id]/Docs.tsx`).
  Their films print as one plate (Nick, Nov 12: only the crop marks came out): every spot color in a PDF/.ai film is put
  on every plate (`filmAsOnePlate` in `lib/filmFix.ts`, run by Print in Their separations), so the art prints solid black.
- **Underbase** (Nick, Nov 11 2026: "that's the rule"): every shirt gets a white underbase under the colors except a white
  or very pale one (cream, ivory, natural: `paleShirt` in `lib/separate.ts`), unless the print says no underbase (the
  order's underbase switch, `Imprint.underbase === false`, or a fashion hit). A coach lesson about "light shirts" means
  those pale ones only. Underbase and print order go by the ink's real color (`printShade`), not the color the art is
  drawn in; one-color art prints as the one ink its print names.
- **Print areas are fixed by hand, once per style** (Nick, Nov 12 2026, #50051: Amanda "needs to be able to do the most"): in the
  Mockup Creator, with Print areas ticked, drag a dashed box (front, back or a sleeve) to line it up on that shirt and its
  corner to size it (a hoodie's back with the hood up, a sleeve that sits wrong). Saved on the garment
  (`garments.mockup_fit`, "area:<side>" / "area:<side>:<location>") and used for that style on every order from then on;
  Reset this side clears it. Never tell staff the print areas can't be changed.
  That's for a style whose photo is unusual, never the fix for a print spot that's wrong on its own: a wrong automatic spot
  is a bug in the measuring (`measureGarment` in `lib/mockup.ts`), fixed there for every garment like it (Nick, Nov 16,
  #50051: a long sleeve's upper arm print went by the elbow on sweatshirts and off the shirt on the back; the upper arm is
  now read from the shoulders, a fifth of the way to the hem, for anything `isLongSleeve`).
- **Fluorescent inks are picked on purpose** (Nick, Dec 2 2026: "the electric colors… are fluorescent colors… they do not
  print like the visual representation… we need to not choose those by default… if it's a red, a stock red, it's usually
  scarlet"). Wilflex's Electric line, neons, fluorescents, day-glo and the Pantone neons (801–814) are specialty inks:
  `isFluorescent` in `lib/inkColors.ts`. Nothing matches a color to one by itself (`closestInk`, `closestPms`,
  `suggestInk`, `bestInk`, `snapInk`, the AI's ink lists): a red in the art is a Scarlet, a pink with no stock pink is a
  PMS. They come only from a person picking one or the paperwork naming one.
  The stock neons are Pantone 801–807 (`NEON_PMS`, Nick, Dec 2 2026), listed in the pickers right under the stock inks;
  Wilflex's Electric line is off every list (`RETIRED_HEX` keeps its colors only for older jobs that name one).
- **Spot color films are solid** (Nick, Nov 12, #50013's camo: "they should all be solid. No halftones and crisp lines"):
  in the Separation Studio's spot color every color prints as its nearest picked ink, solid, and no plate (underbase
  included) is halftoned; only an ink at an end of a fade picked in the art is (`spotMixer` / `tonalOf` in
  `lib/separate.ts`). Tones come from simulated process.
- **What a garment is, for timing** (Nick, Nov 12, #50036's sweatshirts timed as tees): `garmentKind` in `lib/production.ts`
  reads the line's words (plurals and "sweatshirt"/"crewneck" included), and when they say nothing, the style number's
  catalog name (our garments, then SanMar: `seedStyleTitles`, loaded by the schedule and Production settings).
- **Headwear spots** (Nick, Nov 10 2026): beanies sew on the Front (never the cuff); caps on the Full Front (All My Sons'
  logo at 4.21" wide). `BEANIE_LOCATIONS` / `HAT_LOCATIONS` in `lib/pricing.ts`.
- **A sent version isn't locked until the customer answers** (Nick, Nov 10 2026: "until it's approved or declined, it
  wouldn't really lock"). Changing a group's mockup while its version is out and unanswered updates that same version
  (`refreshUnseenProofs` in `app/shop/proof-actions.ts`), opened or not; a new version only starts once they've approved
  or asked for changes. Anything that swaps a group's mockup pictures calls it.
- **Samples** (Nick, Nov 11 2026: "two types of an order that has a pre-production sample… anything goes type of thing"):
  one Sample tool, `components/tools/SampleRunTool.tsx` (`lib/samples.ts`), from Create order's card (+ Sample), the
  order's Order type → New order with sample, Production ▾ → Sample run, and a sample group's Edit (Nick, Nov 11: like a
  mixed job busted out by kind, the sample is busted out of the same job: a "Sample · …" and a "Production run · …" card). Order + sample: the sample is its own group at
  the top (`Group.sample`, kind "pre": its pieces picked from the order's lines, `GLine.sampleOf`), its pieces off the top
  (the run prints that many fewer, never ordered or counted twice: `runParts` / `goodsGroups`), extra from the customer,
  or extra blanks; its own "Sample" card on the schedule (`production_slots.sample`), and the full run says "Waits for
  sample OK" and runs no earlier than the day after it. Order type Sample (Create order's Sample only) is only the type: its own
  pricing, a "Sample" tag for production, no sample groups; Production ▾ → Make the order
  starts the real order from it, linked both ways (`orders.from_sample` / `GroupSample.made`). Charges are rows of a name
  and an amount, never a rule; a charge ticked "Credit on the full run" comes off the real order (the same order for a
  pre-production sample, a Sample credit fee on the order made from a sample only one). Planned → Pulled → Printed → Approved.
- **Production holder** (Nick, Nov 10 2026; replaced Hold the spot): saving press time for a quote before its art is in
  is `components/tools/ProductionHolder.tsx`, opened from the order's Production ▾ menu; a held spot shows as a small
  dashed "Held · <day>" tag in the order's header (no big button). It reads the order (each garment's pieces, kind and
  darkness: `QuickJob.parts`) and guesses the spots and colors (the order's prints, else its art files' names, else the
  customer's recent orders); staff only fix what's off. Orders from the same email can be held together.
- **Money in is one tool: Receive a Payment** (Nick, Nov 11 2026; it was Take a Payment): `components/tools/ReceivePaymentTool.tsx`
  at `/shop/receive-payment` (the old `/shop/take-payment` address opens it). One search (customer, invoice # or PO),
  the customer's invoices grouped by how late when there are many, quick picks and "Pay an amount" (oldest first),
  then Run a card (cards they OK'd, a new card, fee, PIN) or a payment made elsewhere recorded straight on with nothing
  charged (`recordLumpPayment`): Card · already paid (a Stax link, Square), Check, ACH, Cash, Venmo / Zelle. Two panes
  (Nick, Nov 11): today's numbers and Received today by customer on the left; the customer card, invoices and how they
  paid on the right, or who's waiting on payment when nobody's picked (`waitingOnPayment`);
  old Printavo invoices can be paid by check here. Every "take / record a payment" button opens it.
- **Sending a bill is one tool** (Nick, Nov 16 2026: "send them a bill… individual bills or grouped… not everybody's
  going into the portal every day"): `components/tools/SendBillTool.tsx` (`lib/bills.ts`), a panel on the right, from the
  customer's header and Payments area (Send a bill, in place of Email statement) and an invoice's header (that invoice
  picked). Everything owed / Ready to pay / Pick invoices; one email with each invoice and one Pay button that opens their
  portal with exactly those picked (`?area=payments&pay=<ids>`); kept in `bills`, logged on each order, one reminder 7
  days later for what's still unpaid (`billReminders`, the daily cron). Every "send a bill / statement" button opens it.
  It sends a statement or each invoice in its own email (remembered on `customers.bill_as`), old Printavo invoices included
  (`pv:<id>`, `bills.old_ids`), and after sending to people other than the saved ones asks "Make these their billing
  contacts?" (`saveBillTo`: the customer's Invoices and statements email setting, new addresses as contacts without sign-in).
- **Receivables** (Nick, Dec 14 2026: "separated by Amanda and me… who's past due, just like QuickBooks… checks… your
  invoices are finalized"): Sales → Receivables (`app/shop/receivables`, `lib/receivables.ts`) is what every customer
  owes, new and old invoices together, aged Not due / 1–30 / 31–60 / 61–90 / 91+ from each invoice's pay date, by account
  owner (set on the customer, else their latest Printavo order's, as `lib/accountOwners.ts`). The portal's balance is the
  balance; QuickBooks' own total sits beside it (linked through `qbo_links`, else matched by name) and a difference is a
  finding. The check (`checkCustomers`) looks for jobs not finished or "not final", a label we paid for with no shipping
  charged (not one on the customer's own carrier account), shipping "to be decided", held back from or stuck on the way
  to QuickBooks, open support questions, lines with pieces at $0 next to priced lines (the "$0 line items" report kept
  live: `zeroNew` / `zeroOld`; "Any $0 lines?" lists them for the view), and no billing contact; "Fine as is" is kept in `ar_ok` and never asked again.
  It sends through Send a bill, never a send path of its own.
- **A customer's message says what it's about** (Nick, Nov 16 2026: "select like a reason for the message… if they just…
  add tracking… there's no task associated with that"). In the portal, a message about an order starts with "What's your
  message about?": A question, Change my order, Art or a proof, Payment, Sending tracking, Just letting you know
  (`REASONS` in `lib/messages.ts`, saved on `messages.reason`). Sending tracking is two boxes that add the shipment to the
  order's goods (`addTracking`). Add a file (the tile across the top) opens the file picker; every file a customer sends about an order also goes on the order's files (`art_files`, noted "From <name>'s message"; `portalSend`). Tracking and Just letting you know need no answer: never "waiting on us", no to-do, no
  unread badge (`needsReply` / `NEEDS_REPLY_FILTER`; anything that counts messages waiting on us goes through them); staff
  change a reason in the thread. No reason (older messages, email) counts as a question.
- **The AI reads every customer message** (Nick, Nov 16 2026: "would you like me to update the shipping address to
  this?… firm ship date, bag size… those are changes… it's not no reply needed"). Each portal message is read with its
  order as it comes in (and any not read yet when the Job Center opens): `readMessage` in `lib/ai/messageRead.ts`, kept
  on `messages.ai` / `ai_kind`. Whatever reason the customer picked, the read decides: a change to the order (a date, firm,
  high profile, a ship-to, a garment, a print) or a question is To do; a goods notice, "approved: YES" or something the
  order already says is filed. A change is worked out by the AI order helper (`orderFix` mode "propose") and made with
  one button (`applyChanges`, logged "From Peter's message, Nov 12"); a reply is written but never sent by itself. One
  card, `components/MsgAiCard.tsx`, under the message in the Job Center thread and the job's timeline; "Not this" is
  kept and shown to the next reads. Waiting on us is `needsReply` / `NEEDS_REPLY_FILTER` (the read first, then the
  reason; `handled_at` is done).
- **Where it came from** (Nick, Nov 16 2026, option A: "I can't see where he originally submitted the order"): every order
  has a "Where it came from" tab: what the customer sent, word for word, oldest first (their ClickUp job with its files
  and comments, portal order, emails and texts linked to the order, quoted replies left out: `orderOrigin` in
  `lib/orderOrigin.ts`), beside the Job Center's own job view (`JobPanel`, the same component, never a copy):
  `components/OrderOrigin.tsx`. A new way customers send orders in links its activity to the order so it shows here.
- **High priority** (Nick, Nov 16 2026: "this job needs a little more attention, take an extra set of eyes"): beside
  Rush and Firm, `orders.priority` (+ `priority_note`, why). Violet "Priority" on the order's header and Job details, the
  Orders list and board, the schedule (job line, card, right-click), the work order, the job ticket and the crew's
  phones; never to the customer. "High profile" in an email or a message sets it.
- **Sending to a customer is one Send** (Nick, Nov 10 2026): every Send button opens `components/tools/SendProofTool.tsx`
  with the proof (when there's a new version) and the quote both ticked; staff untick one to send the other alone. Never
  a quote-only or proof-only send path.
  It starts as a new email, never a reply picked for them (Nick, Nov 13: a quote went out on the last email to Peter,
  about something else); the email it most likely answers is offered under Reply to, one tap.
- **Order statuses** (Nick, Nov 11 2026): … Approved → In Production → Fulfillment (printed; finishing, counting, packing) →
  Ready → Completed. Ready is worded by the order's delivery method: Ready for Pickup / Ready to Ship / Ready to Deliver
  (`readyLabel` / `statusText` in `lib/pricing.ts`; `<Pill ship={o.delivery_method}>`). Any "open work" status list
  includes fulfillment (`IN_WORK_STATUSES`).
  Canceled (an invoice called off) is stored like a Closed Quote: status `completed` with `declined_at`, type invoice
  (`isCanceled` / `statusKey` → "canceled"), so every finished-job filter skips it; it never goes to QuickBooks live. Neither does a quote of any kind, a Closed
  Quote included (Nick, Nov 12): every QuickBooks "is this an invoice" check is `qboInvoiceable` in `lib/qbo/map.ts`.
  **The portal is the gold standard over QuickBooks** (Nick, Dec 4 2026: "our portal is the gold standard and should
  override quickbooks now that we have transitioned from printavo"): a linked customer gets every field we have sent
  over whatever QuickBooks has (`customer()` in `lib/qbo/push.ts`, only `qbo_owned_fields` excepted), and an older Printavo
  job (below #40000) made editable here goes to QuickBooks like a 40,000, payments too (migration 364).
  **The 40,000s in QuickBooks are ours** (Nick, Nov 12 2026): Printavo's QuickBooks invoice for #40000–#49999 is found by its
  number and brought to our order (lines, fees, shipping, total; its number and date kept), and one Printavo never sent
  is made like a new invoice (`adoptFind` in `lib/qbo/push.ts`). Printavo stopped sending to QuickBooks on Nov 4.
  One at the same total as our saved order stays as Printavo made it, only linked (our order's version noted); the first
  time the order changes here, the invoice is replaced with ours whole (Nick, Nov 12: "if it stays the same, it stays the same").
  One Printavo sent at a different total (shipping or a fee it never had, other prices) is replaced with ours whole (Nick,
  Nov 12, after #40193: "anytime you see a difference, you should write what's in our system").
- **A color change only for the garment colors on the group** (Nick, Nov 12, #50061: a Blue Spruce-only reorder kept
  the last job's "White → 7640 on Mauve", its $15 PMS match and a mauve sweatshirt on the mockup). A print's `inkBy` for a
  color no longer on its group stays saved but never shows, charges or prints: `liveInkBy` / `livePrint` in
  `lib/inkBy.ts` (used by `calcGroup`, the order page's inks and versions, `changeVersions`, the work order). A garment
  taken off a group that its mockup still shows is asked about: "Take it off the mockup?" (`mockupGone` in
  `lib/mockupFresh.ts`, from the stamp's garment list `mockupArt.gn`).
- **An order's saved total is what its lines work out to** (Nick, Nov 12 2026: Dear Heart's reorders showed $0 on the customer's orders). The lists, the portal and QuickBooks read `orders.total`; anything that makes or changes an order outside the order page saves `calcOrder(...).total` with it, and the order page saves a total that doesn't match once it's opened (not a completed job).
- **Goods & Receiving opens on its dashboard** (Nick, Nov 11 2026, option E; `app/shop/receiving/ReceivingDash.tsx`): the jobs
  to count in, by the day each runs on the press (Today / Tomorrow / Next day / Later, working days; not on the schedule
  yet is Later; a goods problem stays on Today), under a full-width All / Screen print / Embroidery / Heat press switch, Count in opens the Check-In counter; a counted job grays out under its day and is listed under ✓ Counted until
  the press starts it, then it drops off; a job the press started that was never counted stays on Today as "On the press ·
  not counted" (Nick, Nov 12, #50036). Issues to work under the list; S&S and SanMar trucks (today / next day) on the right.
  Its top: a Dashboard button (box icon) beside the Shipments tabs (Arriving & tracking, FBS orders, Customer supplied,
  Ignored); Settings in the header. Two blocks: Counting (a Schedule | Due date switch for the days; All/SP/EMB/HP with the
  search beside it; Today / Tomorrow / Next day / Later / ✓ Counted) and Receiving (trucks).
- **The Issue Center** (Nick, Nov 16 2026: "one of them needs to say issues… work the issues… SMS or email the customer"):
  Goods & Receiving's second button beside Dashboard (`components/IssueCenter.tsx`, `app/shop/issue-center-actions.ts`).
  Every goods issue: Needs us (nobody told yet) first, then by the day it runs; the picked one shows who's on it
  (`goods_issues.assignee`), Found → Told them → Fix on the way → Closed, what's wrong by style and size, a message to
  the customer already written (Portal + email through `staffMessage`, or a text opened in Messages and marked "I texted
  it"; nothing sends by itself), the supplier rep's email when it's our order, the ways it gets fixed, and its history
  (`goods_issues.log`). A job counted again updates its one open issue, never a second (`openFromCheckin`). Once a job is
  counted, Receiving shows what was counted ("Counted 676 of 690 · 14 short"), never the carrier's boxes delivered.
- **The crew's phones** (Nick, Nov 13 2026: "this is how most people at my company are going to get in the site… 30 of
  them are going to use only this view"). One way in: the QR on the wall or on any work order → `/crew` (the main menu)
  or `/j/<number>` (a job's menu, with Main menu at its top), employee # and PIN once, on any network (Wi-Fi or cellular;
  Nick, Nov 16 2026: "everybody's not gonna be on the Wi-Fi"; only the shop computers need the shop's network). What a phone
  shows is the person's phone view (`lib/crewView.ts`: Receiving, Press operator, Assistant, Catcher, Fulfillment,
  Shipping, Office; set on Employees → Phone Logins, else their place on a press crew): the main menu's dark card is what
  they're on now (`lib/crewHome.ts`), and a scanned job opens on their view's first tool (`OPENS_ON`: receiving → count
  in, operator → press timer, catcher → post count with where it goes, shipping → Ship) with its tiles in their order
  (`TILES`). The look is "A + B" (light page, one dark card on top, the list with times, tiles, clock buttons). Their
  time card fixes wait for a manager on the Time Clock (`time_fix_requests`, `timeFixDecide`). **Payday check** (Nick, Nov 13 2026: uAttend's
  printed sheets, now on the phone): the pay period that just ended is first on their menu on payday (the day after it
  ends; Nick, Nov 16 2026) until they answer; "My hours are right" approves it, "Something's wrong" opens a time card fix on the day they
  tap (`hours` in `lib/crewHome.ts`, `time_card_checks`; the Time Clock's Their check column shows Approved / Fix asked
  / Not yet). Approving the period on the Payroll Report takes the card off everyone's phone; My time cards lists
  the period now running and the six before it (`periodHours`, `/api/crew/cards`). Paper time cards to sign: Payroll
  Report → Print time cards (`/print/timecards`, one page each; everyone, or only who hasn't checked on the phone), by Screen
  Printing, Embroidery, Fulfillment, then the rest, each by first name). A day's punches say what they are by their order,
  not the button pressed: any four punches are in, lunch out, lunch in, out; three pressed in, out, in are back from lunch
  (`withLunch` in `lib/timeclock.ts`; Nick, Nov 13). **Clocking in on the phone** (Nick, Nov 16 2026: "if Miguel didn't
  clock in… it should ask them… Jose will have to approve any clock ins done by the phone"): the main menu's clock
  buttons sit right under the hello, and not clocked in today it asks first ("You haven't clocked in today"); the press
  timer asks the same before Start setup. A phone punch counts at once and waits for a manager's OK on the Time Clock
  (`time_punches.needs_ok`, Punches from phones: OK / No, which voids it; `phonePunchDecide`). **View as** (Nick, Nov 13): the owner, on his own portal login, picks
  anyone at the bottom of his /crew menu and sees their phone exactly (`VIEWAS_COOKIE` in `lib/jobAccess.ts`, `/api/viewas`);
  no shared PIN; look only (middleware refuses the phone tools' changes), a bar on top with Stop, ends after 2 hours. New crew tools go
  through these, never a page of their own; every word has its Spanish in `components/job/lang.tsx`.
  Counting goods in on a phone is one tool, `components/job/PhoneCheckin.tsx` (the shop's phone receiving dashboard opens it
  too, `/j/<number>?v=checkin`): every style on the job listed at the top, the picked one's sizes typed in, and a green
  button held 3 seconds to count everything in, then Check In first on the review (Nick, Nov 13). Leaving a count halfway, on the phone or the desk's
  `CheckinModal`, always asks: save what's counted to finish later (anyone picks it up: `/api/jobs/checkin/draft`) or
  reset to uncounted. Receiving lists every open order of ours whatever its due date (#40382, due last week, was missing).
- **Scanners work on every page** (Nick, Nov 16 2026: "you shouldn't have to be on a page… you scan it and it automatically
  will do something"). `components/ScanWatch.tsx` (shop pages, the crew menu, a job's phone menu) catches a scanner's
  fast burst + Enter anywhere (never a person typing, never inside a box) and reads the job (`jobCode` in `lib/scan.ts`):
  receiving (FBS-REC, or anyone on Goods & Receiving) gets the Count in pop-up; shipping (FBS-SHIP) gets Outbound's Print
  box label / Start shipping; the crew menu and job menus (FBS-PRESS) go straight to the job; everyone else opens the
  order. A page with its own scan action listens with `onScan` and returns true. Never a scan box of its own.
- **Shop computers** (Nick, Nov 13 2026: "FBS-REC, FBS-SHIP, FBS-PO and FBS-PRESS… a simple PIN"): four logins in
  `lib/stations.ts`, each a real staff login of its own (`<key>@station.fbsprint.com`, the role's permissions, no money),
  signed in on the sign-in page's "Shop computer" with its name and one PIN (`/api/station/login`; the owner sets the PIN
  on Settings → People → Shop computers, kept scrambled in `settings.data.stations`, never in the code), on the shop's
  network only (the shop layout and `jobGate` turn one away elsewhere). Each opens on its own page: Receiving, the crew
  menu for the presses (`/crew`, then a job's phone menu), Shipping, and Work Orders (`/shop/work-orders`: the schedule's
  jobs by day, ticked and printed together, marked printed). Being real logins they keep the portal's search and Orders
  list; change what one sees on User access like any person. Each starts with every permission off but its own
  pages (`STATION_PERMS` in `lib/roles.ts`, through `accessOf`; Nick, Nov 13: FBS-SHIP showed Employees, the Time Clock
  and pay): REC receiving, SHIP shipping, PRESS the schedule and Ink Room, PO the schedule (Work Orders).
  Shop computers are widescreen monitors (Nick, Nov 13: "you don't need to make a phone version… they're actual
  widescreen computers"): build their screens for a wide monitor; no phone layout for them.
  **Outbound is FBS-SHIP's home, the computer by the door** (Nick, Nov 13). Left: a "Who's picking up?" search (a
  customer, job #, PO or an end client's name: `outboundLookup` in `app/shop/outbound/actions.ts`) lists their open jobs
  and where each is, read off the status (Ready by delivery method → On the pickup shelf / Ready to ship / to deliver,
  Fulfillment → Being packed, In Production → Still printing), with Label, Picked up (`markPickedUp`: Ready → Completed,
  logged) and Ship; then the tabs Ship (the Shipping Center, `components/shipping/ShippingCenter.tsx`, the one
  `/shop/shipping` shows too), Pickup shelf, Delivery. Right: the box label tool, always open (`LabelPanel`). A label or
  work order scanned anywhere on the page (or its link / # typed in the search and Enter) pops up "Print box label /
  Start shipping" for that job (`ScanChoice`); nothing has to be clicked first.
  **Each computer has its own Zebra** (Nick, Nov 16 2026): every computer with a label printer runs its own print relay
  (Shipping Center → Settings → Label printer → "+ This computer's printer", done on that computer, which picks it for
  that browser), finding its USB Zebra by itself (`print_relays.usb_name` only to name one). A label goes only to the
  relay the browser picked (`myPrinter` in `lib/labelPrinter.ts`, sent as `printer` to `/api/print`, `print_jobs.relay_target`);
  "Prints on" (`LabelPrinterPick`) sits beside every label Print button once there's more than one.
  **Box labels** (Nick, Nov 13 2026): the job #, SHIP / PICKUP / DELIVERY and the box count on top; then the customer, the
  whole job name and the PO, with the QR (the scanner reads it; no barcode); then the fill-in grid (each size: the ordered number, a small box to tick when all of it is in this box, and a line marked OR # to write a partial count; Nick, Nov 16 2026, option A). No ship-to, dates or
  ship method: the QR opens all of that. Labels print BOX ___ OF ___ to write in unless "I know my box count" is ticked
  (`known` on `/api/print`). Printed text is plain letters (`plain` in `lib/zpl.ts`). One layout draws both the ZPL and
  the preview picture (`drawBoxLabel` → `boxLabelZpl` / `boxLabelSvg`).
- **The backup drive at home** (Nick, Nov 14 2026: "keep it plugged in… set this up automatically… back up the whole
  Dropbox"): Settings → Dropbox → Backup drive makes `fbs-backup.ps1` (`lib/backupDriveScript.ts`), which installs itself
  as a nightly Windows task on the computer with the FBS Backup drive. Each run switches the drive on, copies what's new
  or changed in the whole Dropbox through `/api/backup/drive` (Dropbox's sign-in never leaves the server: lists and
  4-hour links only), keeps the old copy of a changed file under `_older\<date>` (nothing is ever deleted from the drive),
  reports, and switches the drive off. More than 2,000 existing files changing in one run pauses it until the owner
  says OK. A missed run, a pause or a nearly full drive puts a to-do on the owner's My Day (`driveCheck`, daily cron).
- **Version number.** `lib/version.ts` `APP_VERSION` (1.1.001, 1.1.002, …) shows small under the logo. Raise it by one
  with every change that goes live (Nicholas, Oct 20 2026), so he can tell after a refresh that the update is there.
- **One look for every shop page** (Nicholas, Oct 21 2026: "every time you rebuild something… you rethink the style…
  we need a common theme… I meant the top of this page [an order]… I liked these toolbars"). The top of the order page
  is the template; never invent a new look:
  - Header: `.page-head` with the `h1` (the color bar comes with it), a one-line `.eyebrow` under it, the page's
    buttons on the right (`.btn`, one `.btn.primary` at most).
  - Numbers: one summary card like the order page's (`.ot-sum` look: the color fade on top, colored labels over each
    number). Build it as `.stats` with `button.stat` cells (`.v` the number, `.k` the label; `.v.alert` for bad news);
    the shop CSS draws it as the summary card. No separate number cards.
  - Tabs and filters: the order page's tab bar (white bar, the picked tab tinted blue with a blue underline, counts in
    little pills). Two kinds, each always the same: the page's sections (full width, like the order page's Order / Art
    & production / Messages…), and a secondary toolbar under them for filters and views inside a section (All / Quotes
    / Completed, Portal messages / Texts…). Build the secondary one as a `.toolbar` with `.chips` of `button.chip`
    (`.on` when picked), with the search and any select on the same row. Never a one-off switch or pill row.
  - Lists: `.tbl-wrap > table.tbl` (small uppercase gray headers, `.ordno` for numbers, `.sub` for a second line only
    when it's needed, `<Pill>` from components/bits for statuses, `.bal` / `.bal.paid` for balances).
  - Panels: `.panel` with `.panel-h` (h2 + a `.faint` note) and `.panel-b`.
  - Type and color: two fonts only. The title font (`--display`, Archivo) for the page `h1` and panel `h2`; the body
    font (`--body`, Public Sans) for everything else, numbers included (no `--mono` except real code). Standard text
    14px `--ink`; sub text (second lines, notes, labels, `.sub` / `.faint` / `small`) 12–12.5px `--ink-3`; bold is
    `--ink` at weight 700; links, the picked tab and counts on it `--accent` / `--fbs-blue`. Money, numbers, dates and
    statuses never wrap onto a second line (`white-space:nowrap`).
  - **Fields (Nick, Oct 22: "lock in the style guidelines")**: every input, picker and dropdown in a form row is the
    kit's field: 36px tall, 6px corners, 1px `--line` border, 14px body font in `--ink`, label above in the small gray
    uppercase label style (only the label, never the value). A picked value (a customer, a style) stays inside the box as
    plain text; never swap the box for a chip, a badge or a different font. Chips that sit in a field row (a garment's
    colors) match the fields: 36px tall, 6px corners. Fields in one row line up at the top and share the same height.
    Pick a customer with `components/CustomerPick.tsx` (type to find), never a `<select>` of customers.
    A price box is `components/MoneyField.tsx` (two decimals, 2.40 not 2.4, when not being typed in; Nick, Nov 10 2026),
    never a bare `<input type="number" step="0.01">`.
  - No new colors, radii, font sizes or shadows: use the CSS variables (`--ink*`, `--line*`, `--surface*`, `--accent*`,
    `--fbs-*`, `--warn`, `--danger`, `--ok`, `--r`). When a page needs something the kit doesn't have, add it to the kit
    in `app/globals.css` (the "One look across the shop" block) and use it everywhere.
- **The schedule's look** (Nick, Nov 11 2026: "too busy… a key at the top"): every job on a press is a white card, one color
  all round (no colored edge; Nick, Nov 11: "let the dots and stuff do the talking"); only late (bold red number, no tag; Nick, Nov 11) and holds (dashed, "Hold" tag) look different. Overtime
  is a soft amber band behind the hours, warm-up and lunch plain gray; no shade over the past: the whole day shows from the first crew in, live clock on or off, and how it's going is on the jobs (Nick, Nov 12, option C): one dark header card per press (name, crew, clock-in, the press, then a bar: "2 of 4 done · on pace" / "35m behind" / "20m ahead", `dayScore`: only from what's been marked, the last job marked done against its planned finish or a printing job's updated pieces; a start that went by counts only with the live clock on; nothing marked, no pace is claimed), done jobs soft blue like Printavo, the number in blue (never crossed out) and a blue "Done 12:02p" pill (Nick, Nov 12, option B), the printing job a green border with how far, a job whose start went by "Not started" in red (`dayState`). A phone gets the read-only day view (Done / Running / Next / Waiting / Late start per press); the key sits under the schedule's search on the
  right (Goods / Printing / On the board; Hide folds it to one line, remembered: `.mky`, Nick Nov 12). Time lost to someone not clocked in yet (`Down` flagged "clock" in
  `withClock`) keeps work off but draws no Down box. Holds are jobs like any other: they wait in Ready To Schedule (its
  tabs: All / Late / Holds / Goods here / Not here, with the search and Job Filters at the right of that line; Nick, Nov 13) and move in a re-plan; a hold's booking carries `hold_id` (`ownerCols`).
  An order On hold (art, receiving, the customer, QC; a payment hold keeps it off the schedule entirely) still shows in
  Ready To Schedule and on the press with an "On hold · <reason>" tag, isn't counted as tight or late, and Make The
  Schedule never books it; drag it onto a press to book it anyway (Nick, Nov 12, #50013).
  Jobs back to back show as one group only when they're one run: the same artwork and the same in-hands date (`oneRun`;
  Nick, Nov 11: same customer alone is never a group).
  An order's production date is the day it runs (Nine18's weekly AMS run; Nick, Nov 11): Re-plan and Ready To Schedule
  put it on that day or later, never earlier (`Job.prod`).
  Sending a crew home at 40 hours (Re-plan, Cut unused overtime) never makes their day shorter than the morning: the
  earliest they go home is lunch (Nick, Nov 11). A job that won't finish today never starts with under an hour left in the day
  (`DAY_TAIL`): it starts the next morning. A hold (Production holder) runs no earlier than 3 working days before its
  in-hands date; it saves press time near its date, it never jumps the line (Nick, Nov 11).
  **Left click is information, right click is doing** (Nick, Nov 12). Left click opens the job card (`CardPanel`):
  status, due, goods, lock; mockup pictures; run time (press, planned, started, so far); each print with its inks; the
  garments by style number and color ("1717 Sage") and who counted them; every mockup on the order in a grid of four;
  inks without "PMS"; Open job, Separations, Mockup, Work order, and Split (pick the print spots that run separately and
  the press for them: `splitByLocation`) or, on a split job, Unite (`uniteJob`: back into one run on the first run's
  press); More details (in-hands date, run times, labor, the log). Nothing on it starts, finishes or moves a job. Right click (option B): the run as three steps
  (Started → Printing → Done, each with its time); one row of the time box, Pause (or Resume) and Complete; under it
  "When it's done, the order goes to" Fulfillment / Ready (picked to start with) / Completed; Pause asks why (Lunch, Break,
  Ink, End of day, Other) and what's done so far, spot by spot (Done / Part with pieces / Not yet), which sets how much is
  left (`pauseDone`, each spot weighed by its print time); then Goods tiles (Count in, All here, Missing), Schedule tiles (Run next, Move, Lock), Rush / Firm, and Take off the
  schedule (asks once).
  Right-click a job does by hand what the press timer and time clock do (Nick, Nov 12: "he should be able to do with a right
  click what the live clock will do"), each with a time box (now, changeable): Mark started, pieces done so far, Pause
  (Lunch / Break / Ink / screen / Other), Resume, Mark complete (then the order goes to Fulfillment / Ready / Completed
  once it's its last job on the schedule), Not started after all, Not done yet. All through `logAction`, the same booking
  fields and job log the press timer writes. Lock… opens a side panel with the four locks (`rcDo`, `lockSide`).
  A printing job shows it against the time it was figured to take (Nick, Nov 12, option A; `runState`): a strip across
  the bottom, green "Printing" while on time (no finish time), yellow "Printing · 12m over" up to 30 minutes over, red past that, with time used / figured
  (lunch it ran through doesn't count); a job too short for a strip gets just "Printing" at the end of its line.
  Rush and Firm are small words at the right end of a job's first line, never emoji or a second-line tag (Nick, Nov 12);
  no dot after a printing job's number.
  A job marked complete sits where it really ran, from its start to its finish, and later work stays after it; it
  stays on the schedule (blue), even after its order moves to Fulfillment, Ready or Completed (Nick,
  Nov 12: "it doesn't go away… we still want to see it there"); only bookings not yet done leave when the order moves on. Finished work shows on the day it was really done, whatever day it was booked for; one marked complete with no real start (none, or started and done in the same few minutes) ends at its finish, as long as it was figured to
  take (never drawn at the top of the day over the warm-up); one paused after it ran sits where it ran, start to pause,
  lunch inside it (Nick, Nov 12, #40493 / #40478).
  A started job runs until it's marked complete: past its planned finish it stretches to now and the jobs after it move
  down, live clock on or off (Nick, Nov 12). The tiny shirt before a job's number is its goods (`GoodsTee`, the digits' exact height on their baseline; green
  counted, amber here not counted, red a problem or not counted and runs within a day, orange not here yet; in the key too), from the latest count first, then the
  order's goods status.
  Its Goods section (Nick, Nov 12) shows the job's count (Not counted / ✓ Counted / Problem) with Count in, All here
  (every size saved as received) and Missing… (the counter), saved the same as Goods & Receiving's counts.
  Right-click a job: Run next (first on its press after what's running), or lock it to its spot (fixed), its person (any
  press they run), its press, or its day; Re-plan moves a job only within its lock (Nick, Nov 11). A job locked to its spot
  never moves: the other jobs flow around it, finishing before it or starting after it. Nothing new is booked into time
  that's already past today, whatever the Live clock: Make The Schedule, a booking, Re-plan and a hold put on today start
  from now at the earliest (`notBefore`; Nick, Nov 13). Start over asks first: Keep my locks or Release all locks too. Downtime is a solid gray block (no stripes); lunch and warm-up are a lightly tinted band with the word centered
  ("Lunch 30 min"; the warm-up after lunch is part of its band, no times); a lunch that falls inside a job is counted in
  the job and drawn as the same tinted band across its card (Nick, Nov 11). Shift held before or after grabbing a job
  pins it. Shift + drag pins a job to the exact quarter hour it's dropped at (locked to its spot);
  everything else grays out while it's dragged.
  Two finished runs on one press never overlap: one marked complete late (Complete pressed at the end of the day) ends
  where the next finished run on that press began; a run left printing or paused when its order moved on (finished in
  Printavo, a status changed by hand) shows finished where it last stood (Nov 12 debug, #40496 / #40313, #40365). The
  Day and Week views use the same card look as the main view.
  **Lunch comes from the time clock** (Nick, Nov 12: "if the press operator clocks out… that marks their lunch"): when a
  press's operator clocks out and back in, that time is off the press (`Machine.away`, from `withClock`), live clock on or
  off: it pauses whatever was printing (the job grows by it) and shows as a striped band inside the job ("Lunch · Miguel
  out 11:30–12:04 · 34m", under 15 minutes "Break"); still out, it runs to now. Once they've taken a lunch that way, the
  planned lunch for that day is dropped (`breaksOn`). Only the operator's own punches count.
  **Live clock** (Nick, Nov 11 2026; `ProductionSettings.liveClock`, the switch in the schedule's Press & crew tools): off
  (the default while the floor learns to clock in), the schedule is a plan made by hand like Printavo's: no time lost to
  someone not clocked in, nothing not started is pushed up to now, unfinished days don't roll to today, punching onto a
  job doesn't start it. On, all of that follows the time clock and press timers. Either way, each press line shows when its crew clocked in at
  its right end ("In 6:12a", "In 7:21a · late", "Not in yet"; display only), and the press under its name ("Gauntlet III ·
  12 color", `pressSpec` from its name and colors). Anything new that reacts to punches
  goes behind it.
- **The schedule's layout** (Nick, Nov 16 2026, Schedule C): Ready to schedule on top, one row a job (Job #, Job, In-hands,
  Goods, Recommended, + Add), folding up with Hide (remembered); its top line keeps the one search (Ready to schedule and the
  presses) beside Start over, folded or not; the presses top to bottom under it; on the right, from the top of the page:
  the shop assistant (a tip, then the ask box with one idea at a time under it, taking turns, never chips), the tools by
  group (Planning, Press & crew with the Live clock switch on its heading, Sales; tinted icons), folding to its headings with each
  group's tools as a row of icons under them (names on hover; remembered), the key and Coming up. **The Job Center's layout** (Job Center D): FBS Messages down the left (Needs a reply,
  then No reply needed); the steps in one bar under Incoming / Quotes / Pre-production / In production
  (centered, no group counts; Declined is a link under the bar); a job opens on the right with where it is (five dots),
  its pieces, one timeline of history and messages and a reply; FBS Messages stays open beside it (Nick, Nov 16: it
  disappearing was "very strange"), its ✕ folds it away and the FBS Messages button brings it back.
- **Issue on a run** (Nick, Nov 12 2026: "missing goods or rejects. Or reprint"): the right-click's red **Issue** button
  (printing, paused or done, after the fact too) asks why (Missing / Reject / Reprint) and marks it in one click; how many still to print by size is optional
  ("+ How many"; Nick, Nov 12, #40478: "I need to be able to mark it just missing right now"), and with no count the job
  is booked as the rest of the run, "count to come" (`production_issues`, pcs 0). The run so far is finished where it stopped; the pieces become their own job, the same order
  number with the reason as a tag and only those pieces (`partNeed` in `lib/production.ts`; `production_slots.issue_id`,
  job key `i:<id>`). Missing waits under Ready To Schedule's Not here until a count is saved for the order after
  the issue (or "Here now"); Reject and Reprint are ready at once. An open issue holds the order In Production; its tag
  shows beside the status on the Orders list and the order's header (`IssueTag`), never in the customer's portal.
- **A mixed job's parts show under its status** (Nick, Nov 12, option B): an order printing on more than one kind of
  machine shows SP / EMB / HP blocks (green done, blue printing, gray booked, amber dashed not on the schedule; hover
  for when and where) on the Orders list, the order's header and the schedule's job card: `MixStrip` / `useMixParts`
  (`components/MixStrip.tsx`, `lib/mixParts.ts`). The order moves past In Production only when every part is done, and a
  part not booked yet holds it there; the phone's Job done finishes only its own kind of machine's bookings.
