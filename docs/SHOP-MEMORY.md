# Shop memory: what Claude should know about FBS, Nick and the portal

Kept by Claude for Nick and Amanda (started Dec 4 2026). **Read this before working on anything.** The site's own
rules are CLAUDE.md; this is the rest: the business, the people, the programs and pricing, how the portal is used day
to day, and how Nick wants to work. **Shared:** Nick's and Amanda's Claude sessions both read it and both add to it.
Every time either of them teaches or corrects something, it goes in here the same day with who and when ("Amanda,
Dec 5"); newest facts win, and old ones are replaced, not left beside them. `git pull` before editing, ship after. Built from the long "Nick's Portal Build" chat (Sep–Dec 2026,
~15,000 turns, read through its summaries), the project docs, the ship log and the portal's own data.

---

## 1. How Nick wants to work (the most important part)

- **Be the assistant who remembers.** Nick counts on Claude to know the programs, pricing and how the site is built
  the way he does. Before quoting, invoicing or building: look it up (this file, the customer's Programs page, their
  order training, past invoices). "Have you lost your memory?" means Claude skipped this step.
- **Read and write this file constantly** (Amanda, Dec 8 2026: "you need to be reading and writing the memory file
  constantly"). Before each task: `git pull` and read the parts that touch it (the customer, the tool, the computer), not
  just at the start of a session; the other person's Claude may have added something an hour ago. After each correction,
  setup or new fact: write it here right then and ship it, before moving on.
- **Use the site like a human first.** When asked to make an order, invoice, payment or change, do it in the portal
  the way staff would (Chrome, the built-in tools, the right order type). Don't build new features to do a one-off
  ("you have access to the computer… just make the order like a human, don't need to build it into the site", Dec 4).
- **Tell Nick when something's broken, don't wait to be told** ("you should have told me the DST checker wasn't
  working, not the other way around… we're working on this together", Dec 4). Check background jobs; say so first.
- **Permanent fixes, never patches** (CLAUDE.md's first rule). Name the family of problems; fix it everywhere; prove it
  on other real jobs; say what else it now covers. But **ask before a big build** and accept "not now".
- **Be honest about mistakes and uncertainty.** Don't defend a wrong explanation (the Outlook signature episode,
  Dec 4: Nick said "That's incorrect" twice). Own it, fix it.
- **Show, don't describe.** Nick likes to see options (A / B / C mockups) before a build, a screenshot after, and
  the real thing open in his Chrome. "Show me" = put it in front of him.
- **Short, plain answers.** No jargon, no tool names, no recaps. Lead with what happened.
- **Copy-and-paste values go in their own code block** (one value per block, labelled) — URLs, env names, SQL,
  addresses (Oct 10).
- **Secrets:** Nick adds them himself in Vercel. Never ask for passwords or keys in chat.
- **Emails:** draft them (message card), never send without his OK. When he revises tone, rewrite the whole draft his
  way; he writes casually and directly ("we'd love to do more work…", "sorry for the mistakes").
- **Money actions** (payments, refunds, voids, write-offs, QuickBooks changes): do exactly what he says; ask before
  anything he didn't name. Never void, delete or change statuses in QuickBooks without his OK.
- **Don't spawn helpers / over-engineer**; don't run long loops of guesses. If stuck after 2–3 tries, ask.

## 2. The business

- **FBS Print** (fbsprint.com), Dallas area. Screen printing, embroidery, heat press / DTF, plus outsourced paper
  printing, signage and promo products. Lots of **wholesale / contract** work for other print shops and promo
  distributors (customer supplies the garments) and **retail** work (we supply the garments).
- Ran on **Printavo** until **Nov 14 2026**; now runs on our own portal (portal.fbsprint.com, repo `fbs-order-desk`,
  Next.js on Vercel, Supabase database). Old Printavo jobs are numbers **below 40000** (archived; a small "P" mark);
  **40000–49999** were made in Printavo's last weeks / adopted; **50000+** are ours.
- **QuickBooks Online** is the books. **The portal is the gold standard over QuickBooks** (Dec 4): portal changes
  overwrite QuickBooks.
- Card payments: **Stax** (deposits land in Bank of America; match them to Undeposited Funds in QuickBooks). Also
  checks, ACH, Zelle/Venmo, Square.

## 3. People

**Staff (portal logins)**
- **Nick (Nicholas McCoy)** — owner, nicholas@fbsprint.com. Works at the shop on the laptop **NICK-YOGA2**; this
  chat is linked to **fbs-home-pc** (home computer, Illustrator 2026 + 2027, Chrome). Signs in to the portal in Chrome.
- **Amanda McCoy** — admin, amanda@fbsprint.com. Builds a lot of orders; also ships changes to the site.
- **Claudia Garcia** — admin, claudia@fbsprint.com (salaried contractor). Her inbox gets many customer emails
  (Illusive's work orders land there).
- **Jose Moreno** — production lead (salaried W-2). Approves phone clock-ins; makes films.
- **Maria Guzman** — embroidery (embroidery@fbsprint.com).
- **Linda McCoy** — contractor, own check layout ($15/hr + mileage car $0.50 / truck $0.70 + tolls).
- Shop computers: FBS-REC (receiving), FBS-SHIP (outbound/shipping by the door), FBS-PRESS, FBS-PO (work orders).
- **Claude's own workstations (from Dec 5 2026):** two computers on Nick's desk, one working for Nick and one for
  Amanda, each with the Claude desktop app and computer use on. Nick and Amanda talk to it remotely through the chat;
  Claude works on that computer like a person: Chrome (portal, QuickBooks, Printavo links), Illustrator, Outlook,
  Dropbox. **Default to doing the work on that computer the way staff would**, not by changing the site's code or
  writing to the database directly. Nick and Amanda sign in to everything themselves.
  **Nick's is nm-ai-pc** (set up Dec 5 2026 evening, Nick: "ok this is your computer for my stuff"): Windows,
  Chrome (Nick's profile, Claude extension, portal signed in), Outlook classic (nicholas@fbsprint.com), Illustrator
  2027, Photoshop 2027, Excel, Dropbox. fbs-home-pc is Nick's home computer (used before Dec 5).
  **Two Chromes are connected to the Claude extension; always use nm-ai-pc's** ("Browser 2", deviceId
  b42b5cb2-0c23-4f0e-bb5a-a5d191eca745: select_browser it), never the one on the computer Nick is sitting at (Nick, Dec 7:
  "why are you opening the browser here… wouldn't you be using NMAIPC"; its name can show as Browser 1 or 2, go by the
  deviceId). **If nm-ai-pc's Chrome isn't connected, it's just closed: open Chrome there yourself with computer use and
  keep going; it's already signed in to everything. Never ask Nick to sign in or open it** (Nick, Dec 7: "all you had to
  do was open chrome… remember you have full computer access there"). Amazon is blocked for the browser tools. On it: never use "open app" on Outlook when
  it's already running (each call opens another Outlook window); click the one on the taskbar. Clipboard write is
  granted (long text pastes through it). DTF Dallas checkout is Amanda's Shop Pay, local pickup.
  **Amanda's is am-ai-pc ("AMAIPC")** (set up Dec 8 2026 evening: "this is your AI workshop… you have full control here
  to be Amanda's assistant… this never sleeps… you can do things like make proofs or mockups"): Windows, an ultrawide
  screen, Chrome (Claude extension, portal signed in; on Dec 8 it was the only Chrome connected, "Browser 1", deviceId
  688d9ace-832a-45bc-a530-a1db558739b2), Outlook classic (amanda@fbsprint.com), Illustrator 2027, Photoshop 2027,
  Acrobat, Creative Cloud, Word, Excel, Dropbox. **Amanda's sessions work on am-ai-pc, Nick's on nm-ai-pc**; go by the
  deviceId, never the other person's computer. Dropbox is signed in (it was still doing its first sync on Dec 8 evening, so
  files may not all be there yet; check its folder before saying a file is missing). Its Dropbox is `C:\Users\amand\Dropbox` (connected to Claude's file tools Dec 8, so files can be read, copied in and saved there directly; Downloads too) and holds: Amanda Backup Folder, FBS
  Embroidery Folder, FBS Film Folder, FILM DIRECT TO PRINT, FILM PRINTED ARCHIVE, Nick Backup Folder, Portal backups,
  Portal Quick Drop. Some folders are online-only (cloud icon): opening a file downloads it first.
  What Claude has on am-ai-pc (granted Dec 8; app grants lapse after a while, so ask again with one request for all):
  full control of Illustrator, Photoshop, Acrobat (+ Distiller), Creative Cloud, Outlook, Word, Excel, PowerPoint,
  OneNote, Dropbox, Notepad, Paint, Snipping Tool, Calculator, clipboard read/write; Chrome through the Claude extension
  (the screen view of Chrome is look-only); File Explorer and Registry Editor click-only (no typing). Folders for the
  file tools: Dropbox, Documents, OneDrive (its Desktop/Pictures), Downloads, Outlook's Signatures folder.
  am-ai-pc stays signed in (Amanda, Dec 9: "set windows to never log out"): screen off, sleep and hibernate Never
  (plugged in); Sign-in options → "If you've been away… sign in again?" Never (Windows asks for her PIN to change it;
  she types it); Dynamic lock off. A dummy monitor (HDMI) dongle was ordered Dec 9, arriving that night, so the desktop keeps
  one fixed size when nobody's monitor is on it (Amanda: "so you won't have an issue with resizing the desktop"). Check which computer the chat is linked to first: on Dec 9 it was briefly
  linked to Amanda's laptop **amanda-yoga16** instead; never change her laptop's settings for am-ai-pc's.
  **Outlook asks "Sign in" over and over** (Microsoft box: "This username may be incorrect", Dec 8 on am-ai-pc): our mail
  is Intermedia hosted Exchange, not Microsoft 365, so that box can never work; mail stays connected. Fix: two
  HKCU registry DWORDs = 1, `Software\Microsoft\Office\16.0\Outlook\AutoDiscover\ExcludeExplicitO365Endpoint` and
  `Software\Microsoft\Office\16.0\Common\Identity\DisableAADWAM`, then restart Outlook (the regular Intermedia
  password if asked). The file `Outlook-Intermedia-sign-in-fix.reg` (in am-ai-pc's Downloads) sets both on a double-click;
  Claude can't type in Registry Editor, so a person runs it.
  **Amanda's Outlook signature is "FBS Portal"** (set Dec 8, default for new and replies; the old one is "amanda"). Her
  Outlook keeps signature files in `%APPDATA%\Microsoft\Signatures` as "FBS Portal (amanda@fbsprint.com).htm" plus a
  `_files` folder with the logo and banner; writing those files works on am-ai-pc (unlike Nick's cloud signatures).
  Copying from Chrome doesn't reach the Windows clipboard, and pasting into Outlook's signature editor drops the pictures.

**Outside people who come up**
- **Jake Istnick — Ice Bro Promos LLC** (QuickBooks vendor 22309): gets **commission on Arcis heat-press
  orders** — see §6.
- **Vincent** — On Your Left's flyering person; we courier flyers to him ($30).
- **Tal Francisco / Andrew Rodriguez — ILSV / Illusive Apparel** (tal@ilsv.net, andrew@ilsv.net).
- **Sharon & Eric Lindberg — On Your Left! Marketing & Events** (race events: Form Follows Fitness 5K, Velvet Hammer,
  Rahr Ofest, Dallas Marathon timing).
- **Linda Garland — Arcis Golf** (lgarland@arcisgolf.com).
- **Peter Sleiman — Cedar Promos**; **Mike Howard — Nine18 Printing Solutions**; **Jorge Alfie — Tiger Blue**;
  **Nichole Kirk — Dear Heart Designs**; **Kenna Davidson — theMcKennagroup**; **Tiffany Burris — Logotology**;
  **Mari Kawamura — The--Bar**; **Tera Murphy — Aubrey ISD**; **Jordan Hertzog — 33 iNK**.

- **Email signatures: the one right version, don't rebuild them** (Nick, Dec 8 2026: "Amanda's portal can't seem to get it
  right"). The finished signatures are files in the repo; copy them, never redraw one from memory or from an old email:
  `public/brand/email/signature-nick.html`, `signature-amanda.html`, `signature-claudia.html`, `signature-shipping.html`
  (live at portal.fbsprint.com/brand/email/signature-<name>.html). Each is: the 52px FBS logo
  (`/brand/email/fbs-logo-sig.png`, fixed size), three lines, then the one-picture banner "Check out our new FBS Customer
  Portal · Log in" (`/brand/email/fbs-portal-banner.png`, 480×48) linking to portal.fbsprint.com/login?next=/portal.
  - Nick McCoy, Owner, FBS Print · 972-487-7858 *101 | Mobile 817-657-6266 · nicholas@fbsprint.com | fbsprint.com
  - Amanda McCoy, FBS Print (**no title**: Nick's call) · 972-487-7858 *102 | Mobile 817-657-4216 · amanda@fbsprint.com | fbsprint.com
  - Claudia Garcia, Client Services, FBS Print · 972-487-7858 *104 | Mobile 945-264-4730 · claudia@fbsprint.com | fbsprint.com
  - FBS Print Shipping, Shipping & Receiving · 972-487-7858 · shipping@fbsprint.com | fbsprint.com · 811 Alpha Dr., Suite 343, Richardson, TX 75081
  **The size problem (Nick, Nov 11; 1.3.376): the logo and banner showed huge** in replies and forwards, because
  Outlook and Gmail drop the width/height tags when an email is replied to and the pictures then show at their real
  pixel size. Fix: the pictures ARE the size they show: `fbs-logo-sig.png` is exactly 52px tall and
  `fbs-portal-banner.png` exactly 480×48, so nothing can blow them up. **Never use the `-2x` files**
  (`fbs-logo-sig-2x.png`, `fbs-portal-banner-2x.png`) in a signature, and never swap in a bigger or "sharper" logo:
  that brings the huge pictures back. If a signature looks blown up, check its img src first.
  **What the portal sends with:** `mail_accounts.signature_html` for each mailbox, set from those files (Dec 1–2), with
  `signature_at` set so the automatic "read the signature from Sent Items" pass (lib/mail/signature.ts, `detectSignature`,
  only when `signature_at` is empty) never replaces it. To fix one: copy the file's table into `signature_html` and set
  `signature_at`; never clear `signature_at` (that lets an old Outlook signature come back from Sent Items).
  **In Outlook** it's different per computer. Nick's (classic, Microsoft 365 cloud signatures): open his page, Ctrl+A,
  Ctrl+C, paste into File → Options → Mail → Signatures; files dropped in %APPDATA%\Microsoft\Signatures are ignored.
  Amanda's (am-ai-pc) is the opposite: its signature is the file "FBS Portal (amanda@fbsprint.com).htm" in that folder
  with its `_files` pictures (her note under People, Dec 8); pasting drops the pictures there. Outlook rules, or it breaks:
  one table with no tables inside it, a font-family on every span and link, paragraphs margin:0in 0in .0001pt (not
  margin:0), an exact height on the top row, the banner a picture (not table cells, which Outlook stretches). The Gmail
  iPhone app shows a gap above the banner from Outlook's own code: Nick chose to keep it (Nov 6).

## 4. Biggest customers (Jun 2025 – Dec 2026, invoices)

Brandegroup (AU, retail, ~$829k, 35 jobs) · Cedar Promos (wholesale, 1,462 jobs) · Dear Heart Designs (wholesale) ·
Nine18 (wholesale, 1,595 jobs) · On Your Left! (retail) · Creative Apparel · Gateway Church · theMcKennagroup ·
eLeadPromo · The--Bar · Tiger Blue · Incentive Brands · Logotology · Cowboy Cool · City of Richardson · TCA Team ·
Aubrey ISD · TEAMIZZY · Plano Balloon Festival · States Made · ILLUSIVE · Southern Made Ink · A Premier Brand ·
Bullseye Ventures · ARCIS · Peticolas.

## 5. Programs & pricing (where each lives, and the numbers)

**Always check the customer's Programs page and order training first.** Standard pricing otherwise:
- **Retail** = garment cost × markup + retail print price + finishing (ooShirts-style). **Wholesale** = the FBS
  Contract Pricing List 2024v1r1 (print only; customer's garments). Screens $20/color new, $15 remake; PMS match $15
  per matched ink, **once per PMS per order**; color change $10; 12-piece minimum (wholesale); digitizing $40
  (complex $80+); sew-out $15; embroidery breaks 6–11 $8 … 500+ $3; 6,000 stitches included, +$0.25/1,000;
  specialty ink $0.50/location; fold/bag $0.20 each; personalization (emb) $6, vinyl name $3.50, number $2.50/digit.
- A **price typed by hand is the price** (no minimum on top); per-piece prices keep up to 4 decimals (Dec 4).

**Phenomenal (Meena Harris, Phenomenal LLC) — their own price list** (Nick, Dec 9 2026: "Phenomenal gets their own
pricing"; their sheet "FBS Contract Pricing Sheet – Phenomenal v1.3"). Saved as their own price list (customer page →
Pricing; `settings.data.customerLists`), used for every order of theirs instead of the contract list. Screen print
24/48/72/144/288/500/750/1000/2500/5000 × 1–6 colors (1 color at 144 = $1.00, 2 = $1.35; 7+ custom quote); under 24
charged as 24; screens $20 new / $15 repeat, **free on 1,000+ pieces with 4 or fewer colors**; PMS $15, color change
$10, special location $0.15; tag screen $30 and halftone/CMYK $25 set on the job. Embroidery 36/72/144/288/500+ $3.50 /
$3.25 / $2.95 / $2.75 / $2.50 under 5K stitches, +$0.30 per 1K; digitizing & sew-out $50 basic / $75 complex. Finishing:
fold & poly bag $0.35, large poly bag $0.10, anti-suffocation $0.10, barcode $0.15, label removal cut $0.15 / tear
$0.10, hang tag $0.20, pallet prep $15 per pallet. Drop-shipping single pieces: $2.50 a package in the past (#31198,
#27719), not on the sheet. Their films are in Dropbox → FBS Film Folder/Phenomenal (2026 on only).

**On Your Left! — 3-up flyers** (Programs → "3-up flyers"; order training "3-up flyers"; Dec 4 2026)
- 8.5" × 3.67" 3-up, 100# Gloss Text, **set quantities** (not breaks):

  | Qty | Front only | Double sided |
  |---|---|---|
  | 500 | $77 | $129 |
  | 1,000 | $86 | $134 |
  | 2,500 | $156 | $163 |
  | 5,000 | $208 | $225 |
  | 10,000 | $340 | $425 |
  | 15,000 | $487 | $620 |

- These are the Sept 2022 prices **+4% then rounded up to the dollar**; the 4% covers card fees. **Never tell the
  customer why.**
- **Sort into stacks** (rubber banded, e.g. "by 1,000") **$15** per design; **Courier to Vincent $30**.
- Make it as a **Paper printing** invoice (order type, not apparel): size, stock, ink 4/0 or 4/4, details; qty ×
  (set price ÷ qty). Taxed 8.25% (as the Rahr 3-up invoice was). Example: **#50302** FFF5K 3ups, 10,000 front only
  $340 + $15 + $30 + tax = $416.76. Velvet Hammer 10,000 to follow when Sharon sends art.

**On Your Left! — signage** (Eric; from their invoices 2024–2026, Nick Dec 4): banners **$2.99/sq ft**, mesh or 13 oz
vinyl (5'x10' mesh scaffolding $149.50, 7'x10' $209.30, 10'x3' vinyl $89.70); coroplast 2'x3' **$24**, 2'x1.5' **$15**;
step & repeat 8'x8' with tube frame $375. Saved on their Programs page (Signage items). Full price by default; Nick
sometimes takes a little off when they order lots of the same thing (e.g. 10+ of one coroplast sign) — his call. Make it as a **Signage** order (More → Order type). Quote #50314 (FFF5K 2027
AD Exchange rebrand signage, $2,220.26 + tax).

**Cedar Promos — store carts** (every web store: MEI, BMWC, Midway, Perkins, Arning, JC&A, NewBridge, A&A, GBA, ABA)
- Embroidery $8 (1–11) / $5 (12–24) / $4 (25–49) / $3.50 (50+); hats/beanies/bags $9 / $6 / $5 / $4.75 (counted
  separately); flag-patch hat $11.50 / $8.50 / $7.50 / $7.25; heat transfer $1.50 (Cedar supplies transfers).
  No setups/digitizing/2XL charges; shipping at cost. ClickUp list "Cart Orders", "<Store> <Person> Cart #<8 digits>".
- **The cart PDF comes with every portal cart (Nick, Dec 29 2026).** Peter/Helen upload it as the group's mockup; it's on the
  order's files as "Sent by the customer in the portal." (filed by the database the moment the order is sent, migration
  396, so rewriting the groups can't lose it). Enter every cart from that PDF, never "from the cart notes" alone: the PDF
  is the truth. 18 carts (Dec 8–21) lost theirs when they were entered from the notes; Cedar noticed. Two carts can share
  a cart number (Midway #50423 / #50452): match the PDF by the person's name too.
- Keslow Camera (bulk): screen tees ~$1.30 at volume; jackets emb $6–$8; caps $7–$9.25.

**Nine18 Printing Solutions** (customer supplies goods; jobs for their end clients — each end client is separate)
- **All My Sons (AMS)** rate card: helper tees / long sleeves / ladies tees $1.35; hoodies & sweatshirts $1.50 (1 color,
  up to 2 prints); driver polos, jackets/fleece, dress shirts, other embroidery $3.75; hats & beanies $4.00; shorts $3.25;
  embroidery personalization $5. Weekly run: orders in by Thursday cutoff run Tuesday, due end of week.
- **Armstrong Relocation**: screen print standard logo $2.00; embroidery $3.75 in the program (Printavo billed polos/
  jackets/shorts $3.25 and headwear $3.75 — **Nick's call, still open**).
- **AOC (Angels of Care)**: embroidery AOC logo $2.50; AOC PHH logo $8; IPEA/EAD tees 2/2 at 250+ $2.30; heat press
  decals $5–$6. The ClickUp task often states the approved price.
- **New City Moving (NCM)**: separate POs for the same art (e.g. #50146 hoodies + #50176 tees, Chicago) are combined:
  linked with Run together, every piece priced at the combined break, screens paid once on the first order (the other
  order's screens waived as a setup adjustment). **No underbase charge**: price the colors only, not the extra
  underbase color (4 colors front and back at 800 pcs = $2.70, not $3.10) (Amanda, Dec 7).

**Tiger Blue** (cheer teams; Jorge): supplies **their own separations and visual mockups** (Dropbox); **$15 per screen,
new or remake**; youth screens charged but youth + adult priced together at the group's break. Their work order shows
their mockup big with each print's inks.
Their production form (PO PDF, "2867_…_TigerBlue_Order.pdf") is the sizes and the job; **our program price is right,
not his PO's** (Nick, Dec 20 2026): his POs leave out the PMS matching fee (one per PMS, e.g. PMS 199 C = +$15), and
his per-piece price can run under ours. Don't flag those differences; just enter the order. Orders come in as portal
simple orders, a few at a time; when Nick says so they're marked Approved with no confirmation sent.

**Peticolas Brewing**: Next Level 6210, 50-piece minimum, garment included; 1/0 $10, 1/1 $11.50 … grid to 6/6 $14.50;
other shirts = blank-cost difference × 1.2 (Bella 3001CVC +$0.50); 2XL $2.25, 3XL $3, 4XL $5, 5XL $6; no setup ever;
private label and roll & rubber band included; free delivery.
Brewery Club merch (yearly, Michael + Kayla's size sheet; Nick's Oct 22/26 2026 quote, #50354): mockups on their file
"PBC Club Shirts v2" (M-1030, Oct 23): PBC left chest 3.5" + Club logo full back 10.5", both White; 6210 tee $11.50,
Bella 3945 sweatshirt $26, 3719 pullover $28, 3739 zip $29.50; 2XL/3XL +$2.50, 4XL +$5 (tee 4XL +$4). Colors are the
v2 mockups' (their "Green" = Military Green, "Burgundy" = Heather Maroon/Maroon, "Charcoal" = Dark Grey Heather on
fleece, Navy = Heather Navy on hoodies). Use the saved mockup, not a guess. 2024's club (#27694) was K806 + DM130 (Dec 10 2026).
2026: Bella fleece has no 3XL in some colors (3945 Maroon / Dark Grey Heather, 3739 Maroon / Military Green); Michael OK'd
Independent swaps at the same price (SS3000, IND4000Z, SS4500Z Army, SS4500 Army) and doesn't name brands to members.
Check S&S AND SanMar (sanmar.com, signed in on nm-ai-pc) for stock before suggesting swaps (Nick, Dec 10).
2026 club goods (Dec 11): bought by hand, S&S Fort Worth + SanMar Dallas first; burgundy 3XLs = District DT6104 crew / DT6102 zip in Plum (Michael OK'd; SS3000 Maroon looked off, IND4000Z Maroon sold out). S&S 108 pcs $1,059.66 + SanMar 39 pcs $647.18, checked out by Nick.
**Supply vendors (Nick, Dec 29 2026):** Nazdar and Grimco = screen printing supplies; Madeira = embroidery (thread);
Uline = shipping (boxes, tape, poly bags, labels). All on the Capital One card, Supplies & Materials - COGS. Most Nazdar
charges have no vendor set in QuickBooks, so a by-vendor report undercounts it: search the charge text. 2026 spend:
Nazdar $107.5k, Grimco $28.2k, Madeira $17.9k, Uline $21.0k (about $9k / $2.3k / $1.5k / $1.75k a month).

**Buying blanks: local first** (Nick, Dec 11): S&S Fort Worth and SanMar Dallas before any other warehouse; only what neither has ships in. S&S's two-letter warehouse codes are real warehouses (FO = Orlando, CN = Fresno CA), not mill drop-ships; a mill/factory drop-ship shows no warehouse. The Order goods panel can't do local-first or leave a line out yet; until it can, fill the S&S and SanMar carts by hand in Chrome and Nick checks out. District V.I.T. Fleece (DT6104 crew, DT6102 zip) is the close match for Bella sponge fleece when a Bella color/size is out.
A style S&S and SanMar don't carry (Cotton Heritage M2580, etc.): check One Stop (onestopinc.com; prices need a login). One Stop stocks the M2580 in Black, Navy Blazer, White and more (Nick, Dec 10).

**Furry Feline Creatives**: supplies all garments; no screens/setup ever; flat price per piece by design (Mewjira $6.25
/ $6.00 at 150 / $5.50 at 200, etc.; 21 designs on their program); relabel $1.

**The--Bar** (Mari): Hanes F260 crewnecks, "THE BAR" arch; bulk print $4.50 (2 color) / $3.50 (1 color), **plus**
Size Tag $0.65 and Fulfillment $0.75 per piece as separate finishing.

**Arcis Golf**: heat-press golf-club retail orders + storage fees ($870/month) + pick/pack/ship. See §6 for Jake's
commission.

**Illusive / ILSV Apparel** (wholesale): sends **Printavo work-order links** only (see §7).

**eLead Promo** (Tina Knight, tina@eleadpromo.com; portal customer "eLeadPromo"): promo distributor; sends a commonsku
PO (PDF) + art per job, goods shipped to us (usually SanMar, she sends tracking), ships to her end client. **Bill what
the PO says** (the price on her PO is the agreed price): #50309 / PO 70478 Signify Health K528 polos, left chest
embroidery $7.50/pc + digitizing $60 = $262.50 (Nick, Dec 4). She wants an order confirmation (PO received, art
received, proof timing) before the proof.

**33 iNK** (Jordan): one invoice in 2026 (#34146, QOTSA tour shirts, $23,631.97, paid).

**AS Colour** (ascolour.com, Dec 10 2026; Nick signed in on nm-ai-pc): in our garment catalog as supplier `ascolour`
("AS Colour"), 395 styles read off their site with our signed-in price (5001 Staple Tee $5.65, +$2 4XL/5XL), sizes
(their XSM/SML/MED/LRG/XLG = XS/S/M/L/XL) and each color's flat front and back photo from their store's own pictures
(the same shots as the "Product Images" Box folder; models skipped). "Heather" colors are named "Marle" in their photos
(Athletic Heather = Grey Marle). No API: to refresh, sign in on ascolour.com in nm-ai-pc Chrome, read the products
sitemap (/xmlsitemap.php) page by page and POST the styles to `/api/garments/import` { supplier: "ascolour", rows }.
Their stock is on each product page by warehouse (Carson, CA and Charlotte, NC).

**Buying blanks and transfers for an approved order (Nick, Dec 4 2026, #50316 David Phillips):** blanks through the
portal's Order goods panel (S&S, PO = customer initials + job #, e.g. "DP 50316"; Check With S&S, then Place order).
**DTF Dallas: always be logged in as Amanda** before adding to the cart or checking out (Nick, Dec 11 2026); the site shows "Login" when signed out, so sign in as Amanda first (she or Nick types the password). Check the cart for leftover sheets from earlier jobs before checkout (Dec 11: an old #50227 22x200 was still in it). DTF transfers: Gang Sheet Builder from the order (`/shop/gang-sheet/builder?order=<id>`) → Download PDF (it files the
PDF on the order) → dtfdallas.com gang sheets, pick the size the builder says, upload the PDF, "FBS #<job>" in notes →
checkout is Amanda's Shop Pay; **always Local Pickup** (Richardson, 801 Alpha Dr Ste 112, next door), never shipping.
"DTF Express" = DTF Dallas.
Youth transfers (Nick, Dec 8 2026): the heat press's **youth plate is 11" wide**. A real YXS tee measures about 12" across
the chest and 13.75" from the collar to the hem, so a tall adult front (16.5") can't go on it. For a tall design, the
youth size is set by its height, not the plate; never size youth transfers the same as the adults. **Youth fronts max out at 9" × 12"** (9" wide or 12" tall, whichever it hits first; Nick, Dec 8, #50227 YXS/YS), printed 1.5" below the collar on a YXS.

**Quick embroidered-garment quotes (retail, we supply the goods):** our SanMar cost × 1.2 + $10 per piece (the $10 covers
the embroidery); quote 2XL+ at their own cost. The portal's SanMar lookup (/api/ss/lookup?supplier=sanmar) gives our
account's prices, the same as being logged in. For schools, budget picks only (no Brooks Brothers / Mercer+Mettle)
(Nick, Dec 4). Popular quarter zips: ST357/LST357, 18810, PC78Q, PC850Q, K880/LK880.

**Aubrey ISD** (Tera Murphy) · also **Tricia Noyes** (tnoyes@aubreyisd.net), McNabb Middle School secretary: gift blankets (#27286, Nov 2024) with a 2" × 3.5" holiday sticker — files in Dropbox
`/Nick Backup Folder/Working Files/Aubrey Sticker 2x3.5*.pdf`.
  Aubrey ISD Admin Store (Dec 2026, Nick, Dec 16): a gift store, prices hidden, 1 item each, opened Wed Dec 16 afternoon, closes Fri Dec 18
  11:59 PM, delivered Jan 5. Checkout asks only name, department, email and phone, then Place order (no payment). Aubrey A
  embroidered left chest. Added the L807 cardigan (Charcoal Heather, Estate Blue Heather) and L545 (Grey Smoke, Black).

**Sachse Mustang Theatre Booster Club** (merch store orders, e.g. #34735, #34739, add-on #50145): two designs, SMT and JOTS,
  all Navy. Tees are Gildan **64000**, hoodies are Gildan **18500** (Amanda, Dec 29; Printavo listed the hoodies as 64000 too).

## 6. Money routines

- **Arcis commission to Jake Istnick (Ice Bro Promos LLC):** **$3.25 per piece** on Arcis **heat-press** invoices
  with **more than 15 pieces** (15 or fewer don't count; storage fees, shipping charges and pick/pack/ship don't count;
  closed quotes don't count). Q1–Q3 2025 paid Nov 20 2025 ($5,869.50). **Q4 2025 – Dec 4 2026: 449 pcs = $1,459.25,
  paid by Zelle Dec 4 2026** — QuickBooks bill 101207 (Commissions & fees) + bill payment 101208 ("Zelle", Bank of
  America). Next report starts Dec 5 2026. Watch: #50237 Nov pick/pack/ship (5,923 pcs) was left out (not heat press).
- **FedEx rebills for Creative Apparel (monthly; Nick, Dec 4 2026):** we ship Creative Apparel's Walmart orders **FedEx
  Collect** on our account 680091978; returns, resends, refusals and some Collect packages get charged back to us. Each
  month: Nick signs in to FedEx Billing Online → pull the invoices since the last batch → keep the Creative Apparel /
  Walmart rows (shipper "CREATIVE APPAREL", Ground "Collect, Domestic") → export with FedEx's full column set → add
  **Walmart PO #** and **Walmart Store #** as the first two columns (Shelley needs both to rebill Walmart) → email
  **Shelley Hansen** (shelley@creativeapparelconcepts.com, cc Lyn Taylor) on the "Overprint on PO#29048" thread.
  Where to find PO/store: the store is in Recipient Company ("WALMART #1224"; when blank, match the address); the PO is
  in Ref#3/PO when set, else in the tracking lists we/they emailed (tracking → store → their order # → Walmart PO, e.g.
  "TENNESSEE TRACKING" Oct 21, the June 22 Florida list). Their order # (e.g. 378445) is the FedEx customer reference.
  Nov 13 batch: 131 shipments $2,194.54 (POs 1884986648 ×110, 1884984052 ×9, 1884982937 ×6, 1884982142 ×4,
  1884983031 ×2); resent with PO + store Dec 4. Dec 4 batch (invoices Nov 13–Dec 4): 32 shipments $501.80, all PO
  1884986648, sent as a reply-all on that thread with "Fedex Rebills 12-4.xlsx". Dec 16 batch (invoices Dec 5–16): 18 shipments
  $286.25 (PO 1884986648 ×17, 1884982937 ×1), "Fedex Rebills 12-16.xlsx" (two Nashville rows had no store: matched by
  address, 4040 Nolensville Pike = #3717, 2421 Powell Ave = #5616). Next time start after Dec 16; drop any tracking # already
  on an earlier sheet. Filter on
  Ground "Collect" (many rows have no shipper or recipient name, so don't filter on names); pick 4–6 weeks of invoices
  because rebills show up weeks after the ship date. In the FedEx download pick Excel + All columns. History: Florida overprint on PO 29053 → credit memo $3,786.29 →
  placeholder PO #29104 (1,702 pcs @ $1.30), shipped to stores as Walmart orders came in.
- **Bills come from the account owner's own email (Nick, Dec 16 2026: "they should come from my email because they're my
  clients… I like the replies").** Send a bill defaults to the signed-in person's mailbox, picks who from the account's
  people (or anyone typed/pasted), and offers to reply on the customer's last email about that job (never picked for you).
  Each invoice in a bill has its own no-sign-in Pay link and a PDF link, because many contacts (Dawn Dooley at Aubrey ISD)
  have no portal login; Open Portal only goes to people who can sign in (Nick, Dec 16: warn, offer "Give portal access").
  Receivables: Select a customer → their invoices, bills sent, payments, See statement, and Actions (Send a bill, Follow
  up, Send a statement, Easy pay link = one no-login link that pays several invoices together, /pay/<id>, 30 days).
- **Bank feed, every day (Nick, Dec 7 2026: "start logging the bank transactions every day… learn kind of what they
  are"):** feeds on Capital One (Nick) card 99, Bank of America 137, BofA card, AMEX NEW. QuickBooks' suggested category
  comes from past logs and is right almost always (Nick: "everything in there looks right, except… Amazon"): post those
  as suggested. The tricks:
  - **Amazon:** never take the suggestion; log each charge to the account the items really went to (need the order's
    items: Amazon is blocked for the browser tools; ask Nick). Past Amazon went to Office Supplies, Supplies &
    Materials - COGS, and FBS Portal Hosting / Subscriptions.
  - **NM Payments** = Nick's personal (Walmart, eBay, golf, Home Depot sometimes). A suggestion of NM Payments on a
    business-sounding vendor (L2 Blank Wholesale, Dec 4) gets asked about.
  - **Stax deposits** into BofA are a day's card payments batched (Dec 4 $3,683.71 = Cedar Promos' 23 card payments of
    Dec 3); match them to those payments in Undeposited Funds, never categorize to one customer as QuickBooks guesses.
  - Checks to the crew match the Payroll Center's contractor checks; Stax fees out = Credit Card Processing.
  - **Small A/R leftovers get a journal entry** (Nick, Dec 23 2026: "just do a journal entry to get rid of the reed
    creative credit and balance for oak highlands… also the $1.25 for brandegroup"): a few dollars that only QuickBooks
    shows (an overpayment, a waived surcharge still open, a rounding cent) is cleared with a journal entry between A/R
    (with the customer) and Sales, memo saying why, and then applied so nothing shows on the aging (Nick, Dec 23: "you have to fix the ones you just
    wrote off so they don't show on the report"): a credit is applied to the JE on the payment that has it unapplied, a
    balance is closed with a $0 payment pairing the invoice and the JE. JE 101860 (Reed +$7.00, applied on payments
    101610/101609; Oak Highlands −$15.36, $0 payment 101862), JE 101861 (Brandegroup −$1.25, $0 payment 101863 on #33589).
  - **Pay charges what was billed** (Dec 23 2026, Reed Creative #50089/#50138: billed $300 + $110, the portal's Pay charged
    $305 + $112 because the lines were priced at $0.061 / $0.194 and the four-decimal rule of Dec 4 came after the invoices
    were saved). Everything that charges or says what's owed uses the saved total (`billedCalc` / `billedTotal` in
    lib/pricing.ts); an invoice whose lines now come to something else is a Receivables finding ("billed at … lines now
    come to …") for staff to settle, never charged on its own.
  - **A bank line with many payments** (Nick, Dec 23: "you're wrong about the depositing 20 items thing"): QuickBooks'
    Find other records takes any number; only the connector's match tool stops at 20. Over 20, match it in QuickBooks
    in Chrome (record type Receive payments, tick them, difference $0.00, Match).
  - **Receivables check, every morning** (Nick, Dec 21 2026: "add this to the daily morning bank recap, figure out every
    day if they match up… need to be accurate vs what was received"): the 7:00 recap compares what each customer owes in
    the portal (the gold standard) with QuickBooks' Customer Balance, finds the cause of every difference (an invoice
    stuck on its way to QuickBooks, voided there, a payment in only one), checks whether the money was really received,
    and fixes the safe ones (a customer to link when QuickBooks already has them; an order total to resave). Dec 21 it
    found $9,070: 6 invoices held because Got Her Back, States Made and JJB Brands already existed in QuickBooks (linked),
    Cedar #50232 voided in QuickBooks Dec 4 (asked Nick), Tiger Blue #50436 saved $50 high by the order page (resaved).
    Every QuickBooks payment comes from the portal; the Daily Transactions page only matches deposits to them.
  - **Amazon has two accounts:** nicholas@fbsprint.com (mail the portal reads) and **nick@fbsprint.com** (Amazon
    Business; Nick is setting it to forward to nicholas@). Card charges match the "Shipped:" emails' totals; one charge
    can be two shipments together (Dec 5 $938.58 = mini PCs $881.60 + KVM switch $56.98).
  - **Nick picks categories in the "Daily Transactions" page** (titled that Dec 9, rows under a heading per day; was "Bank Feed Picks") (claude.ai/artifact/A29W8VLQDpHoEQK6iT9b9m, Nick Dec 7:
    "give me a little tool to drop down and select the category"): put each charge needing a pick in its `charges`
    collection (doc id = the feed row id; date, card, amount, vendor, what, hint, status "need"); he picks and saves
    (status "picked", category_id); read them with ArtifactData, post with bank_feed_categorize, set status "posted".
    Its `config/categories` holds the category list (QuickBooks account ids).
  - Nick's Amazon picks (Dec 7): shipping labels, markers, lighters and other shop consumables → Supplies & Materials -
    COGS; computers and computer gear → Office Expenses; phone cases / screen protectors → Office Supplies.
  First day posted Dec 7: 16 rows on Capital One.
  **Hit Update first** (Nick, Dec 7: "hitting that update button brings in the transactions for the day"):
  bank_feed_sync for all four banks, wait until done, then review. **Wait until each bank has really updated** (Nick, Dec 8:
  "you'll see the account spinning and it won't stop spinning until it's updated… you did it too quick"): "done" or 0
  rows isn't proof. A bank is updated only when its feeds' last_updated moves past the time Update was pressed; if not,
  wait a few minutes and press Update for that bank again (up to 30 min). Dec 8: BofA said "done, 0 rows" at 7:00 with
  last_updated still 3:57 AM; pressed again it brought 11 rows, a mobile check deposit among them.
  **Two passes** (Nick, Dec 8: "wake up at 6:30 and refresh, and then come back at like 7 and see has everything
  changed… if you haven't seen any changes to especially the Bank of America account and the Capital One, you should
  investigate"): weekdays, the scheduled task "Bank feed early update (6:30)" presses Update and writes what each feed showed to
  the recap page's `config/feedcheck`; the 7:00 recap compares, presses again, and investigates (needs_attention,
  reconnect link, when the feed last brought anything) any BofA or Capital One feed that hasn't changed.
  A **mobile check deposit** matches the check payment recorded in the portal (Dec 7 $660.70 = ALL IN DESIGNS #40478).
  **A Zelle from a customer** that pays an open invoice gets recorded in the portal first (Receive a Payment's Venmo /
  Zelle, method "Zelle", on that order), then the deposit is matched to that payment in Undeposited Funds, never matched
  straight to the QuickBooks invoice (Nick, Dec 9: Angie Keen $340.44 #40473, Robert Quesada $404.90 #50046).
  **A Zelle to Jose Moreno** with no note is a check advance against Friday's paycheck → Repayment:Check Advance (140),
  payee Jose R. Moreno (Nick, Dec 9: $2,326.50).
  **A payday Zelle to a W-2 employee is their paycheck** (Nick, Dec 14: Johana Rodriguez $574.28, "that's her check"):
  look up their QuickBooks Payroll payslip (qbo_payroll_get_payslips) and match the Zelle to it. When the Zelle doesn't
  equal the net (Johana got her $574.28 gross, net $530.36), match to the paycheck and write off the difference to
  Subcontractors - COS (36) (Nick: "when I make a mistake like that I write off the difference to subcontractors cost
  of goods sold").
  **A Zelle to Karla Galeano** is subcontractor pay → Subcontractors - COS (36) (Nick, Dec 14: $128.80 on payday; she's
  not on the employee list and has no vendor record in QuickBooks).
  **Beacon Funding Corp is bank fees → Bank Charges (9)** (Nick, Dec 21 2026: $970 on Capital One, "Beacon funding is
  bank fees"; QuickBooks guessed Supplies & Materials).
  **DTF transfers from any supplier, on any card, are Other Costs - COS (34)** (Nick, Dec 14: SP IRIS DTF $210.27 on
  card 1285, "DTF is other cogs"; DTF Dallas the same), whatever QuickBooks guesses.
  **Stax deposits mix ACH and card, customers and days** (Dec 7 $25,187.39 = Dear Heart's 15 ACH of Dec 2 + ILLUSIVE 3
  ACH + Purple Stitch; $6,560.75 = Cowboy Cool + Tiger Blue cards of Dec 4). The **BofA card autopay** shows on both
  feeds (card +, checking −, a day or two apart): record it once as a card payment, match the other side.
  **Morning bank recap, 7:00 Central, Monday to Friday** (Nick, Dec 8: "this is a Monday through Friday thing"; Monday picks up the weekend) (scheduled task "Morning bank recap"; Nick, Dec 7: "here's the morning
  recap from QuickBooks… the ones you know, so if I have to edit them I can… all in one motion"): presses Update, then
  puts EVERY pending row on the recap page (same page, claude.ai/artifact/A29W8VLQDpHoEQK6iT9b9m): status "known"
  (with its category, editable) or "need" (no history), Stax batches as kind "stax_batch" with payment_ids; posts
  nothing; messages Nick the list. Nick changes what's wrong and presses Approve all (status "approved"); then the
  approved rows get posted (status "posted") and his changes (changed_by_nick) become rules here. Approve all posts
  them itself through Nick's QuickBooks Labs connector. **One press posts everything** (Nick, Dec 14: "shouldn't it
  just run when I click the approve button… why do we need a scheduled task?"): categories, card payments, matches to
  records already in QuickBooks (paychecks, Payroll Center checks, transfers, the card side of the autopay; `match_txn_ids`
  names the record) and deposit batches up to 20 payments, plus anything approved earlier that never posted. There is no
  posting task. What it can't post (a batch over 20 payments, a match with a difference to write off) stays "approved,
  not posted yet" with the reason on the row, and Claude finishes it.
  **A/R report to Amanda and Claudia, workdays 9:30 Central** (Nick, Dec 7: "send Amanda and Claudia the AR report
  every day after we sync"): the portal's own job (`lib/arReport.ts`, `/api/cron/ar-report`, pg_cron `ar-report-tick`,
  migration 371): QuickBooks A/R Aging Summary as of today, as a PDF attached to a short note ("Please see the attached A/R report as of this morning… Have a nice day"), laid out like QuickBooks' own (`arPdf`; QuickBooks' connection gives only numbers, never its report PDFs), from nicholas@. Recipients/sender/off
  in `settings.data.arReport` ({to, from, on}); `?preview=1` shows it without sending, `?force=1` resends today.
- **Texas sales tax, monthly (Nick, Dec 18 2026):** DFW Renewable Energy, Inc. (FBS is the DBA), taxpayer ID
  32015227583, Webfile (Nick signs in; Claude never submits). Due the 20th (next business day), 0.5% timely discount,
  one location 00006 at 6.25% state + 2% local (8.25%). Nick keeps the filed numbers in Dropbox "/Nick Backup Folder/
  Working Files/FBS Sales Tax Report 2026.xlsx" (Period, Sales, Taxable, Tax Due, Discount, Paid). **Brandegroup's
  tax is left out** of what's filed (Nick: "ignore brande group for tax due"; $40,342.55 of tax on its May–Jul invoices
  sits in State Comptroller Payable 85), but its sales are in total Texas sales.
  How to work out a month: **Total Texas sales** = QuickBooks P&L income for the month. **Taxable sales** = the month's
  change in State Comptroller Payable (85) minus any Brandegroup tax, ÷ 0.0825 (85 only takes invoice tax; payments go to
  Sales Tax Payable 92; the TaxDetail report counts each sale 3 times, and TaxSummary doesn't run on US books).
  Filed 2026 (sales / taxable / tax): Jan 119,404 / 3,405 / 280.91 · Feb 161,989 / 47,284 / 3,900.93 · Mar 141,394 /
  14,804 / 1,221.33 · Apr 165,189 / 15,807 / 1,304.08 · May 165,562 / 25,136 / 2,073.72 · Jun 140,722 / 4,133 / 340.97 ·
  Jul 145,321 / 7,504 / 619.08 · Aug 1,317,237 / 55,009 / 4,538.24 (Brandegroup's sales went here; the sheet had it typed
  131,723) · Sep 216,109 / 32,538 / 2,684.39 · Oct 216,097 / 1,841 / 151.88 · **Nov 156,885 / 16,800 / 1,386.00** (paid
  1,379.07 after the discount). November carried the year's catch-up so Jan–Nov matches QuickBooks: +$12,156 sales
  (QuickBooks $2,945,909 YTD) and +$5,319 taxable / $438.81 tax (July under-filed $3,931, August over $3,446, April
  over $84). From December on, file each month straight from QuickBooks; nothing is owed from earlier.
- **Payroll:** every other Friday (from Oct 30). Skill "run-payroll": Payroll Center → QuickBooks Run payroll, **Save for
  later only**; untick no-hours people and **Luis Vera**; Ana Guzman = "Miguel Rodriguez" in QuickBooks Payroll;
  contractor checks only with Nick's OK.
- **QuickBooks ids:** A/R 53, Undeposited Funds 4, Bank Charges 9, Bank of America 137, Accounts Payable 56,
  Commissions & fees 10. Sync runs every few minutes from the portal; Settings → QuickBooks shows the queue.
- **Small balances:** Nick has written tiny leftovers off to Bank Charges (Brandegroup −$1.25, Dec 4). ILLUSIVE has a
  −$337.50 credit Nick applies himself.
- **Customer credits** applied in the portal sync to QuickBooks (applied from the customer's unapplied payment);
  refunds sync as a journal entry out of Undeposited Funds.

## 7. How orders come in, and how to make them

- **Create order** (one tool, from any email / ClickUp job / file) reads the job and makes it; it follows each
  customer's **order training** (Customer → Programs). It can only make **apparel** orders — for **paper printing,
  signage, promo or a generic invoice** switch the order's **Order type** (Order page → More → Order type) and fill
  the item lines, like a person would.
- **Order types:** Apparel · Signage (by sq ft) · Promotional products (PO to the vendor) · **Paper printing** (business
  cards, flyers, 3-ups) · Generic invoice (item, description, qty, amount).
- **Illusive / ILSV work orders:** Tal's email has only a link to `ilsv.printavo.com/work_orders/…`. The portal's server
  can't open it (403); Chrome can. Do: open it in Chrome, read garments/sizes/files; POST from a portal tab to
  `/api/inbox/link-art` `{ activity, printavo: { url, order: { title, text, files:[{url,name}] } } }` so the files land
  on the email; then Create order. Their art PDF has **front and back side by side**: open it in Illustrator
  (fbs-home-pc), copy each piece → Mockup Creator → Helper → **Paste From Illustrator** → Full Front / Full Back.
  **Match their mockups' size and placement visually**, set the inks to the PMS on their sheet (pasting picks a stock
  ink — change it). Goods usually come from S&S/SanMar already delivered; count them.
- **S&S manifests (Nick, Dec 9 2026):** S&S emails the "Contract Network Decorator Manifest" each morning for the day
  before's shipments (to receiving@, nicholas@ and our S&S rep; shipping@ gets it and the hourly import reads it).
  To see **every client's S&S order inbound to us, shipped or not**, log in to ssactivewear.com on nm-ai-pc Chrome
  (saved login) → My Account → **Contract Decorator Network Summary** (`/myaccount/freightadvantage`): customer, S&S
  order, warehouse, PO, ship date, status, tracking, and a **Resend Manifest Email** button. Use it before saying a
  manifest is wrong (Dec 9: the 12/7 and 12/8 files were short because S&S shipped little, not a fault). It also shows
  a client's orders they didn't email us about (Dear Heart's Great Day, Count and Shep Blue tees on Dec 9).
- **Not our shipments:** **Betelgeuse Global LLC** is our neighbor at 811 Alpha; S&S lists their goods on our manifest.
  They're on the "not ours" list (`app_keys.manifest_not_ours`), so the import sets them aside as ignored. Add any
  other neighbor the same way (POST `/api/goods/manifest` `{ notOurs: { name, account? } }`), never by hand per line.
- **Files from Dropbox / filepicker** to Nick's computer: the **Portal Quick Drop** Dropbox folder syncs; the cloud
  workspace can't download from Dropbox or filepicker directly.
- **Website quote requests (Nick, Dec 14 2026):** Job Center → Incoming → Leads shows each one as filled-in facts
  (`components/LeadCard.tsx`): one line of what they want (or why it looks like junk), what needs a careful look, Who /
  What / When, their message, the questions they asked. A later note that only adds to it (a CC, a correction) folds
  inside it (#50389 into #50388). **Start the quote** opens Create order with all of it; Reply / Archive / Ignore and
  block as before. The reading is `lib/leadRead.ts`, kept on `site_requests.detail.read`.
- **A weekly run is just one job (Nick, Dec 14 2026: "it's just an easy way for us to group all the orders for All My
  Sons together… it becomes a block that becomes a normal job like a continuation with the subjobs in it… we're
  overthinking it"):** on the schedule the run's jobs go back to back as one block and carry into the next day like any
  job's continuation; nothing special beyond that. Dragging a weekly-run job by hand takes it out of the run for good
  (`not_in_run` flag).
- **Emails:** the portal mirrors mailboxes (`mail_cache`); an email's activity id opens Create order at
  `/shop/email-order/<activity id>`.

## 8. How the portal is built (map)

- Repo `/home/claude/fbs-order-desk`; ship with `SHIP_BY=Nick bash scripts/ship.sh "what changed"`; every change is in
  `docs/SHIP-LOG.md`; version under the logo. Supabase project `tmkpbdcqguyzbddrsspr`; Vercel project
  `prj_D2SLUJwYJHPyxhDjSgbdtUfnKI5O`, team `team_PNjZDIvDiaLZesJ2hB8OcBoJ`.
- Pricing engine `lib/pricing.ts` (`calcGroup` / `calcOrder`); programs `lib/programs.ts` (tables `programs`,
  `program_items`); order trainings table `order_trainings`; simple (non-apparel) orders `lib/simpleOrders.ts`.
- **Background jobs** (Dec 4): every scheduled job reports in (`job_runs`, `job_health`); Settings → Background jobs;
  a stuck job puts a to-do on Nick's My Day. On since Dec 4 (migration 365); the health check runs every 15 minutes.
- Big areas: Orders, Job Center, Email, Artwork / Mockup Creator / Separations / Films, Digitizing / Embroidery Hub /
  DST Finder, Schedule, Receiving / Issue Center, Fulfillment, Outbound / Shipping Center, Payroll Center, Time Clock,
  crew phones (/crew, /j/<n>), customer portal.

- **Inbound labels** (Nick, Dec 7 2026; "inbound", never "box labels"): Receiving → Shipments pane on the right → "Inbound labels" on a truck's heading (S&S, SanMar, Customer shipments) lists that truck's jobs, or "Print inbound labels" at the top for any job. 3" × 1.5": QR, customer on top (2 lines), job name, job # large at the bottom; printed pure black and white. **No box numbers and nothing tracked** (Nick: "I don't like how it adds a box each time"): type how many, Print; printing again just prints more of the same label (`lib/inboundBoxes.ts`, `components/InboundLabels.tsx`). Printing (Nick, Dec 8): the receiving computer has **Zebra Browser Print** (Zebra's free program; Nick picked it over paid PrintNode), so its labels go straight to its Zebra with no print window (`lib/zebraBrowserPrint.ts`); work orders print the normal way to that computer's default printer. A computer without Browser Print gets the print window.
- **Label print quality** (Nick, Dec 8 2026: "our label quality went way down" since Printavo): through the print window
  the Zebra driver's Dithering must be **None** (speckled gray edges otherwise); still a little rough. Zebra Browser Print
  (free; receiving has it: Default Device set, `https://localhost:9101/ssl_support` opened once, Allow) sends every
  label straight to the Zebra, crisp (`printLabelPages` → `lib/zebraBrowserPrint.ts`). Test page `/shop/label-test`:
  A sharp text, B dots, C Bahnschrift Condensed; Nick picked **B** (Dec 8), which is how every label already prints through the print window: keep it.
- **FBS-REC resets to its home page after 5 minutes left alone** (`Station.idleHome`, StationShell; Nick, Dec 8).

- **Find a job** (Nick, Dec 8 2026): Goods & Receiving's third tab (after Counting and Issue Center). Every open job whose goods
  aren't counted, with where they most likely are (Probably here / On the way / Under another job / No trace) and what to look
  for, read by the AI from Nick's, Amanda's and Claudia's mail, S&S and SanMar shipping lists, S&S live order status,
  tracking, the customer portal, texts, ClickUp and the goods note (`lib/findJob.ts`). Buttons: Count in, Found it here,
  Not here · tell Amanda (a to-do for her). Re-read hourly.
- **Uploading files to a website from Chrome** (Dec 8): Claude's upload tool takes files up to 10 MB that are in this
  session (stage from nm-ai-pc's Downloads first). Gang sheet PDFs now keep art at its own pixels, so they're far smaller
  (#50227's 22×200 went from 30 MB to 7 MB). DTF Dallas's upload box is a picker (Filestack): its hidden file field is
  made on click; catch it and upload into it. DTF Dallas: **always Local Pickup, Richardson** (801 Alpha Dr Ste 112, our business park) and pay with the **5488 card** in Shop Pay (Nick, Dec 8: "no reason you couldn't order it… I just hit pay"). On Nick's devices Shop Pay is already signed in; nm-ai-pc's Chrome wasn't (it asked for a sign-in code), so #50227 was paid by Nick from the checkout link.

- **Scheduling catch-up (Amanda, Dec 10):** what's already on the press schedule is firm; never move, re-plan or
  take off booked jobs when she asks for a catch-up plan. Fit the waiting jobs into the free time around them
  (embroidery has 4 machines: e1 single, e4, e6, e12, 11 hours a day each). Counted goods go first; batch cart
  orders that share a logo and thread on one machine back to back. Propose the plan, book only when she says so.

- **Read every page of the customer's mockup, not just the PO (Amanda, Dec 14, #50308):** Cedar's PO listed only
  Navy/Black/Grey, but the customer's mockup pages also ordered 28 Neon Yellow and 13 Neon Orange, quantities written on
  the pages, with their own inks (neon: black sleeve; orange chest "2-color, no red"). Add every garment the pages ask
  for. A shirt color with different inks goes on the same group's print as a color change (inkBy); a print that drops an
  ink (no red) gets its own group with the same logo, priced together as one print.
- **"Down the sleeve" prints (Amanda, Dec 14, #50308):** a word running the length of a long sleeve ("VIRTUAL
  DESIGN") is the **Left/Right Down Sleeve** spot, not Upper Arm (Upper Arm is a 3.5" area by the shoulder). Size it by
  its length ("15\" tall"); check it against the customer's mockup picture before sending.
- **A garment we have no photo of, on an order (Amanda, Dec 14, #50356 Lululemon backpack):** Mockup Creator → the
  bar above the picture → **Upload a photo** (the brand's own product photo, front, plain background). It stays on
  the order's line. The shell can't download from brand sites; give Amanda the image link to save.
- **Splitting a group by size of logo (Amanda, Dec 14, #50336):** men's and women's that get different logo sizes are
  two groups ("Men's", "Women's"); move the lines, keep each line's sizes.
- **Before sending a proof, check it against the customer's mockup picture, not just the PO** (Amanda, Dec 14): the
  #50308 proof went out with the sleeve sideways at the shoulder; she caught it a minute later.

- **Brand garments we don't carry (Amanda, Dec 14, #50336 Rhone):** pull the brand's own **flat product shot** (not
  the on-model photos) for each color from their site and put it on each order line with Mockup Creator → Upload a
  photo, then Update order only. Rhone's flats are on cdn.shopify.com (names end _a / _p / _008; Chrome on the portal can
  fetch them straight into the upload). Rhone is the brand (not "Roan").
- **Moving garments to their own group carries their print (Amanda, Dec 14, #50057):** the pants took the Pocket
  (Maidenhead) print with them; the tops kept the Left Chest. A garment moved to heat press (the L123 all-weather
  jacket) gets the same logo with method heat press (dtf) in its own group. Splitting can change the total (a print
  charged on garments it was never on comes off); say so.

- **A note production and the customer must both see (Amanda, Dec 14, #50336 thread to match the zipper):** put it in
  the print's own Notes (`Imprint.notes`): it shows on the order's print row, the Mockup Creator's PDF and the proof's
  print page; add `confirm.ink` so the work order says CONFIRM INK BEFORE PRINTING.
- **A reorder from the old system (Amanda, Dec 14, #50350 = Printavo #34516):** the old job's mockup and art are in
  `archived_orders` (files under printavo/<id>/). Rebuild it in the Mockup Creator: logos on file (BMWC D-10436 on cap
  fronts), text by Add text, the garment's photo from the maker (Otto: s3-us-west-2.amazonaws.com/ottocap/media/products/
  otto/<style>/<style>-<color code>-F.jpg / -B.jpg; White is 016).

- **An art file can be an instruction sheet (Amanda, Dec 14, #50368 Victor Vale):** "SCHWAB_sleeve-sigil.ai" was a red
  "Sigil on Sleeve Dimensions: 1.5\"" label and ruler with the V-and-crown sigil under it; only the sigil prints, at the
  size the sheet names. Cut the art out (dark pixels below the red ruler) and use it; never put the instructions on the
  shirt. Ink colors drawn in the art (black on a dark shirt) aren't the inks: with no PMS given, stock inks (White, Red).
- **Cart orders keep coming all afternoon (Amanda, Dec 14):** "put in the cart orders" means every Cedar cart waiting
  when it's done, so check again for new ones (`order_lane = 'Cart'`, status request) before saying they're all in.

- **States Made / Victor Vale (V.E. Schwab) orders (Amanda, Dec 14, #50364–#50368):** a "Customized tag" is the order's
  **Tag Print** (inside the neck) at **$0.75**, its tag art attached (never a $2 third print with screens); fulfillment is a
  fee, **"Fulfillment: polybag and barcode, N pcs × $0.50"**. The sleeve is the V-and-crown sigil only (D-11062, 1.5"),
  never their "Sigil on Sleeve Dimensions" sheet. Threads/inks are standard: on Black, White + red (Tomato Red thread,
  stock Red ink); on Bone/cream, Black + red; the sleeve White on Black, Black on Bone. Garments with the same
  decoration and color share a group (crop hoodie + hoodie in Black). Their POs list their own prices per spot.

## 9. Open items (as of Dec 4 2026)

- Arcis: #50237 pick/pack/ship — does Jake get commission on it? (left out; Nick's call)
- Armstrong embroidery $3.25 vs $3.75 (Nick's call).
- Velvet Hammer flyers (10,000) — waiting on Sharon's art.
- #50300 (Illusive CRUSH): only 7 of 13 Comfort Colors 3023CL arrived — count before printing.
- Mockup sizing on boxy/women's/long-body styles (prints too small and high) — "not now".
- Create order making non-apparel orders by itself — Nick said do it by hand instead.

## 10. Lessons (mistakes not to repeat)
- **The--Bar: a formal PO after samples has no setup** (Amanda, Dec 29 2026, #50482: "we don't charge additional setup
  fees on orders because we've already done samples… I'm only referring to a formal PO. Do not make any changes to
  samples"). Their sample orders (#50477 Valentines Samples) keep their setup. Change only the order she names; there is
  no customer-wide switch (she said so). On #50482 all $110 came off: `orders.waive_setup` + `waive_extras` (with
  waive_extras, PMS matching and color changes are waived too; `waive_setup` alone keeps them, #50399 keeps its $15).
- **A comma in a name is part of the name** (Amanda, Dec 29 2026: "Lauren Lin, PA-C" printed "LAUREN LIN" in Names &
  numbers). Typed lists keep everything that isn't a number or a size in the name, commas included (credentials, "Jr.",
  "Last, First"); a spreadsheet's First | Last columns both make the name (`textTable` / `parseRoster`, lib/rosterArt.ts).
- **Underbase choke = Separo's** (Nick, Dec 10 2026: "do what separo does"). Measured on Separo's St Thomas, DFD Chief,
  Travelers and Biggest Loser files: the base is pulled in ~1.5 px (300 dpi, about 0.35 pt) wherever ink meets the bare
  shirt, under White exactly the same as under colors; never under black. Our default choke is 0.35 pt (`CHOKE_PT`,
  SeparationStudio) and white is choked like any color. (Briefly shipped "no choke under white" the same morning, 1.3.1349;
  reverted after checking Separo.)
- **The approval chain (Nick, Dec 8 2026: "from there out the proof is the bible").** (1) Send: before a proof goes, a
  separate AI read compares the mockups with what the customer sent (email, PO, art) and checks spelling, the year (2026
  typed in early 2027), names, inks, sizes, spots and quantities; a mistake stops it until fixed or sent anyway with a
  reason (lib/proofCheck.ts). (2) First shirt: compared to the approved proof, else the last passed shirt of the same logo,
  else the customer's own files (lib/approvedArt.ts). (3) Press check: tick Press check in Job details and the passed first
  shirt goes to the customer like a sew-out (sewouts.kind "press"); the press waits for their Approve.
  Approvers: Nick (817-657-6266) and Amanda (817-657-4216); Jose (972-872-0845) is off the list while on vacation until
  Dec 17 (First Shirts page → Texts when one waits). A shirt waiting 2 minutes is texted from the Mac mini's Messages.
  The crew's walkthrough is in Spanish (Ana, Miguel, Juan, Kelsey speak Spanish only).
- **First-shirt check before every screen print run** (Nick, Dec 8 2026, after #50280: "this is real dollars and cents…
  can it just check for us?"). On the press timer, every screen print spot needs a photo of its first shirt before Start
  printing (the server refuses a run without one). The AI compares it to the approved art and mockup: everything there,
  nothing cut off, colors about right, size about right. Registration targets, test shirts and glare are told, not failed.
  Can't make out something small: it asks for close-ups (a button each). Not sure: it goes to Jose, Nick and Amanda (a
  to-do, a phone notice, Production → First Shirts) and the press waits. The operator can talk to it on the phone. What
  people decide against it is shown to the next check. lib/firstShirt.ts, components/job/FirstShirt.tsx.
  Lesson from #50227: the Studio's film records and pictures aren't proof of what went on press (ROULETTES and VIVA
  printed right with films the records didn't match). Judge a finished job by the shirt.
- **Films never cut art; print sizes are never held at a spot's max** (Nick, Dec 8 2026: "we should never do things like
  cut off film… we have to remove that whole logic"). #50280's films lost the bottom ½" and #50227 ROULETTES' films lost
  the bottom of the CA (13" × 10.88" instead of 12.4" × 16.5"): the Separation Studio measured the ink on the old picture
  of the art and laid it on the new frame. Fixed (1.3.1300): it only measures in the frame its picture shows, and before
  any film it separates the whole art again and refuses films that would leave any of it off. In the Mockup Creator a
  spot's max is only "suggested"; the press's largest is about 13.25" × 18.5" (less on small and youth sizes): past it
  warns, never shrinks.
- **Dec 8 (Amanda, #50307, said several times): threads and colorways come from the customer's production document
  (cart / PO / mockup), not from past orders.** Look at each garment's logo on it; when garment colors differ, set the
  print's threads for one and a thread/color change for the other so every thumbnail shows what's sewn. Arning stacked
  (D-10429): Butterscotch + Black on white/light garments, Butterscotch + Super White on black/dark ones.
  How to set it so every picture is right: the print's threads = the first garment's version, an explicit art-color →
  thread map (orange → Butterscotch, black → that garment's word color), and a thread change on the other garment that
  swaps only the word's thread. Then look at the order page: each garment's thumbnail must match the cart.
- **Dec 7 (Amanda, #50050 Got Her Back): customer supplies their own goods = decoration only.** No garment price and
  no 2XL+ materials charge on any line, even on a retail order (the retail list prices a blank garment at ~$4 when no
  cost is entered). Digitizing goes on as its own line item ("Digitizing: <logo>", $45), not inside setup.
- **Dec 7 (Amanda, #50319): look at the customer's document first.** The cart picture shows each garment's logo
  colors; use what it shows over any light/dark rule. #50319: Maroon / Black only on the White dress shirt and Saddle
  jacket; Gusty Grey, Graphite Gray, navy and black were Maroon / Off White (the heat transfers were already right). When the picture
  can't be seen (browser down), say so and ask instead of guessing.
- **Dec 7 (Nick): never mark an order Approved yourself.** Entering an order means a Quote; it goes to Approved only
  when the customer approves it (their proof/quote answer) or Nick or Amanda says so for that order. "Enter the orders" is
  never "approve them". An order with no usable art (a missing or 0-byte file) can't be approved at all. (I approved
  McKenna's #50295 and #50296 on Dec 7, unsent and with their .ai art empty; Nick: "you can't do that.") Tiger Blue's
  were approved only because Nick said "marked ready to go".
- **Dec 7 (Amanda): every All My Sons / AMS order is program pricing, embroidery included — never contract
  pricing.** AMS logo jacket = $3.75, not the wholesale list's $8 + stitches + specialty ($10.50); personalization $5 a
  name, not the list's $6; no screens or setup. 16 AMS invoices from Nov 12–Dec 1 had list prices and were repriced
  Dec 7 (#40421 … #50192). Before calling an AMS order done, open its invoice and check each line is the rate-card
  price and Setup is $0.
- **Dec 7 (Amanda): "process the cart orders and AMS helper orders" means finish every one, start to end, no
  quote approval and no mockup step:** check each against its PO / cart PDF (sizes add up; no line doubled from the
  supplier's confirmation, e.g. ST350LS "Forest" + "Forest Green"; PO notes like "use 24 XL from PO 43244 stock" go
  in), AMS at the rate card on each line (helper tees/LS $1.35, hoodies $1.50, jackets/polos/other emb $3.75,
  hats/beanies $4, shorts $3.25; setup included, pricing "All My Sons"), carts at the cart prices with the store's
  logos on file linked (digitized, no digitizing charge; Cedar's transfers supplied at $1.50), then set **Approved**.
  One order per PO / cart number: never make a second copy. The 6 AM "morning run" (Dec 4) left them as $0 quotes
  with no logos and made 4 duplicates; don't rely on it until it's fixed.
- **Dec 7 (Amanda, #50311): MEI logos keep their colorways.** Maroon / Off White (Madeira 1981 Carmine + Isacord 0670
  Cream) on dark garments (red, black, navy, brown), Maroon / Black on light ones (white, light gray); the MEI Icon is
  Maroon, 1 color. Set the print's colorway (and a colorway change for the other garment colors), never one thread
  like Super White: the thumbnail and threads then match the cart mockup.
- **Dec 7 (Amanda, #40415): read every page of a PO** (page 3 had 5 more garments) and check the piece total against
  the supplier's confirmation.
- **Dec 9 (Amanda: "plug in the AMS helper T orders and the cart orders"):** AMS #50341 Ft Lauderdale (ST350, $1.35)
  and #50347 Baton Rouge (JST56 driver jackets, $3.75); carts #50339, #50342, #50349 (MEI) and #50344 (JC&A) at $8.
  Cart notes name the logo version per garment ("Stacked Logo Full Color", "Stacked Logo All White", "Primary Logo
  (Horizontal) Full Color"): a different logo version is its own group; Full Color = Maroon / Off White on dark goods,
  Maroon / Black on light ones (Brite Lime included, a colorway split in the group). **A helper (screen print) group
  shows its prints only when they're marked as the brand's logos** (`fromBrand: "All My Sons"`) or it has a mockup;
  without it the order page shows "No mockup yet" and hides them (fixed on #50329, #50332, #50341). Midway's logo is
  one color, Super White: a white garment on a Midway cart (#50343 DG20 White) needs the cart picture or Amanda's word
  before it's approved.
- **Dec 12 (Amanda: "input all of the AMS helper T orders, then the Cedar promo cart orders"):** AMS #50367, #50369,
  #50370, #50372, #50373, #50375 and carts #50357, #50360–#50363, #50376–#50381, #50385, all approved. What came up:
  **Peter's cart lines are often wrong; the cart PDF is the truth.** Seen this time: a size off (XL typed as 3XL, 2XL as
  XL), a second page's garment missing from his notes (#50363's ANSI softshell), a cap entered as size XL, a print spot
  (Full Front on a polo), and two logo versions merged into one line (#50379 Navy: 2 stacked + 1 primary). Read every
  page; one group per logo version and spot. Cart price breaks count the whole order (15 embroidered pieces = $5 each);
  hats/beanies are their own count ($9 under 12); heat transfers $1.50. Beanies sew on the Front, caps Full Front.
  AMS beanies (CP90, STC21) go in their own "AMS Beanies" group on the Front with D-10303. Personalization on an AMS PO
  ("Amy Lancaster / Memphis TN" under a jacket) goes on that line's personalization at $5. The order page can show list
  prices for a few seconds while the program loads ("$5.00 each", "$685"); wait, it settles, and the saved total stays.
  If this chat is linked to Amanda's laptop, the portal isn't signed in there: use AM-AI-PC's Chrome (Browser 1).

- **Clearing "Filed, nothing to do"** (Amanda, Dec 14 again): since Job Center D a message opens the job panel, which has
  no Archive button. Read the filed list off the page (order # and whether it's the goods conversation), archive exactly
  those keys in `chat_archive` (`o:<order id>:` or `o:<order id>:goods`, archived_at now, archived_by her email: what the
  old Archive button wrote), reload and check the group is gone and To do is unchanged. Never "Mark declined".

- **A job missing from Ready To Schedule** (Amanda, Dec 14, #40492 HP Seniors: approved, goods counted, not in the
  queue): its status was the retired "blanks" (shown everywhere as Approved), and the queue only takes approved and
  production. The schedule now reads a retired status as the one it became (`statusKey`), and the 4 orders left on
  "blanks" (#40492, #50154, #50215, #50272) were set to approved. If a job is missing again, check its stored status
  first (`art` still waits for art and stays out on purpose).

- **A reorder of a past job** (Amanda, Dec 14, #50383 Barsella hats via Cedar, from #40408): read the request's mockup
  PDF first (it named the martini front + BARSELLA left side panel, red thread, 96 Natural/Cardinal), then copy the past
  job's prints with their stitch files (digitized: no digitizing fee again; drop thread changes for colorways no longer on
  the order), keep its price per piece ($6.75 a hat, both spots, customer's goods), Order type Reorder, and leave it a
  Quote for Amanda to check and send. Peter's portal estimate ($496) came from the list, not our past price.

- **A proof from an old mockup** (Amanda, Dec 14, #40492 HP Seniors: "take the artwork off of it… front left chest and a
  full back"): Mockup Creator → Helper → upload the old mockup PDF ("Remove art from a t-shirt"), pick a page; it finds
  every print on the drawn shirts with its spot and size (3" Left Chest, 12" Full Back, read right) and guesses PMS inks.
  Check the inks against the sheet (it read the front's "gold" as orange 2025 C; the sheet said Navy + Gold, so both prints
  got 2766 C + 1365 C), Put On The Mockup, Save Mockups To Order, then Documents → Proof PDF. Uploads over 10 MB fail from
  Chrome: an Illustrator PDF is mostly its private editing data, so strip `PieceInfo` (pymupdf) and save; 11.6 MB → 4.2 MB.
  **Inks: our stock colors, not PMS, unless the paperwork names a PMS** (Amanda, Dec 14: "we don't need to do PMS match… our
  standard navy and… athletic gold"). The helper guesses PMS numbers; a sheet that says NAVY / GOLD means stock Navy and
  Athletic Gold (the Ink Room has no "Athletic Gold" entry, its stocked one is "Gold"; the picker takes Athletic Gold as
  typed). PMS picks add a $15 PMS match fee each.
  **Saving prints to an order prices them:** a $0 reprint picked up $110 of screens and PMS matching. **A reprint of our
  own error is no charge at all** (Amanda, Dec 14): stock inks (no PMS fee) and setup waived on the order
  (`orders.waive_setup`; the order page has no switch for it), total $0.

- **A location change shows on every printed page** (Amanda, Dec 9, #50121: the Perth Essential Quarter-Zip sews the
  logo on the Left Sleeve, everything else Left Chest): set it on the order as a location change on the print (one
  logo, one file), never a second print. The quote says each garment's own spot, the proof "Left Chest + Left Sleeve"
  with which garments go where, the work order an amber LOCATION CHANGE flag and both spots in its headings (1.3.1346).
- **Separations: art drawn in one color but printed in another** (Amanda, Dec 10, #50148: the screen was all black):
  the "Amazing" logo is drawn black and prints White on black 5009s. The studio judged "is this the shirt?" by the
  drawn black, so the White was left to the shirt; the separation had also been saved with the shirt as White. It now
  judges by the ink a color prints as (`printedHex` in lib/separate.ts). If a proof is blank, check the Shirt picker
  matches the order's garment first.
- **A mixed job's unbooked part holds the order in production** (Amanda, Dec 10, #50213: screen print marked printed
  on the schedule, the order went to Ready, and its Nike polo and STC22 cap embroidery never showed up to schedule).
  The schedule's "mark printed" now reads the order's own kinds and bookings, not the Ready To Schedule list on screen.
  If it happens again: set the order back to In Production and its other part shows in Ready To Schedule.
- **Job Center "Filed, nothing to do"** (Amanda, Dec 10: "clear out the messages that are filed"): those conversations
  go to Done (the Done button, `chat_archive`); they come back by themselves when the customer writes again. Never
  touch the To do list when clearing.
- **Separate POs with the same logo = Run together** (Amanda, Dec 9, theMcKennagroup GISD Fine Arts #50312 / #50313 /
  #50315, 120126A/B/C): on one order's Job details tick "Run together with other orders", tick the others (the list marks
  "same print"), Run Together. Every piece then prices at the combined break (5 + 8 + 37 = 50 pcs: embroidery $12.25 →
  $8.00 each), each keeps its own invoice and PO, and the schedule books them as one run. Open each linked order once so
  its saved total updates. Done in the portal, not the database.
- **Personalization with a title** (Amanda, Dec 9, #50312): added on the order page with Add personalization, one per
  piece. The text reads top line first: the line she gives first goes in Name, the second in Title ("DIRECTOR OF FINE
  ARTS / Joseph Figarelli": title in caps on top, name in upper and lower case under it, exactly as she typed). Where it
  goes and its thread go in Location ("Left Chest, under the logo · White thread (Madeira 1801 Super White)"); the
  personalization has no thread field. Thread: white on dark garments, black on a white one. $6.00 a name wholesale.
- **Barcode sheets → 3" × 1" Zebra labels** (Amanda, Dec 9: "something that I have to do constantly"). She uploads a
  letter-size PDF of barcodes (e.g. "Highest Neck Barcodes FBS": 3 across × 4 down, each cell 2.83" × 1" with the item,
  the SKU and a Code 128 number). Make one 3" × 1" PDF per barcode named by its SKU, plus one PDF with all of them, by
  cutting each cell out of the PDF at full size (vector, never redrawn or scaled, so the bars stay exact), and check
  every label by reading its barcode at the Zebra's 203 dpi against the number printed under it. A portal tool for it
  was offered (drop the PDF in, print the labels on the shop Zebra), not built yet.
- Dec 8 (Amanda, #50292): **an underbase can print without being charged**: in the print's Screens line, with
  Underbase ticked, tick **Don't charge** (`Imprint.underbaseFree`): it still prints (work order, separations), but the
  price per piece counts only the art's colors and its screen isn't charged.
- Dec 8 (Amanda: "upload all of the AMS helper T orders"): Nine18's AMS requests come in empty with the PO and the
  supplier's confirmation attached. **Process each one all the way**: garments, sizes and color from the confirmation
  (its color name, e.g. "TNF Black Heather" where the PO says BLACK); ship-to with the ATTN from the PO; FedEx Ground on
  Nine18's account; program price per piece, setup included. Helper (screen print) = Left Chest 4" White + Full Back
  12" White. AMS embroidery on jackets, fleece, polos, hats and beanies = **D-10303** (its placement says so); D-10301 is
  shorts and polos. Then Approved (#50328, #50329, #50332, #50337).
- Dec 7 (Nick: "they go to look at an embroidery order and it's already approved"): the portal read the order's approval
  (a PO, a quote OK, a request accepted) as the art's, and ignored sew-outs, so an embroidery job with a sew-out or
  proof out showed "approved". Now the Proof step comes only from proofs and sew-outs (`artState` in lib/portalJobs.ts);
  "Order approved" is its own line. Going back to a request or quote clears the approval stamp (migration 370, a
  database rule, applied Dec 7 with Nick's OK).

- Dec 4: saved eLead #50309 as "Approved order" because Tina sent a PO — **a customer's PO isn't the proof approval**;
  when their PO asks for a proof, save it as a quote until it's approved (Approved also sends the invoice to QuickBooks).
- Dec 4: Dear Heart #50318 went in at the Mockup Creator's default sizes — **print customer art at the size in their
  file** (check the PDF's art size), and keep tees + pulls of one design in **one group** (price break across all pieces).
- Dec 4: made the On Your Left flyers as a garment invoice — **use Paper printing** for flyers.
- Dec 4: didn't save the 3-up pricing as **program pricing** until asked — save customer pricing on their Programs page.
- Dec 4: the weekly Dropbox backup hadn't finished since Nov 13 and Nick found it — **watch everything's result, not just
  that jobs run** ("You should be monitoring everything too, like the backups", Nick, Dec 4). Settings → Background jobs
  now checks backups, the backup drive, the time clock, label printers, mailboxes and both timers.
- Dec 4: let the DST Finder sit stuck a day — **check Settings → Background jobs**; tell Nick first.
- Dec 4: processed Illusive #50300 without the art the established way — follow §7.
- Dec 4: argued about the Outlook signature cause instead of fixing it — don't argue; fix.

**Bullseye Ventures / Hutchins BBQ location tees (Amanda, Dec 14).** Hutchins names each design by a code ("T05" = location tees; T05A McKinney, T05B Frisco). Look up past jobs by that code (#31049 Nov 2025, #32132 Mar 2026, #33771 Jul 2026). The customer supplies Bella 3001CVC Clay tees. We charge $1.05/pc for the 1-color print, a Repeat Screen Fee of $15 per design, and Fulfillment at $1.10/pc. Earlier orders charged no new-screen setup, so setup is waived. They want each tee rolled and banded by size. Amanda sends the barcodes for each run; never reuse old barcode files. The art is on page 2 of T05_Location_Tees_Both_Setup_0325 (9" × 6", cream, PMS 7499). The sheet's art page says Pantone 6001.

**The order's thread is what's sewn, not the stitch file's (Amanda, Dec 14, #50167).** The order said White, but the work order printed Black. The digitizer's DST worksheet said 1800 Black, and the work order took the file's thread over the order's. Now the work order, the needle table and the DST picture use the order's thread. The sheet's thread shows only as "worksheet: …". A plain color on the order ("White") becomes our closest thread of that color, never a file thread of another color.

**Fitted cap sizes are one-size lines with a note (Amanda, Dec 14, #50167).** The 64 Flexfit 115 hats were saved with "M/L" as a size. That's not a size we keep, so they counted as 0 pieces and dropped off the work order. Now any size we don't keep, alone on a line, is read as Qty (OS) with "Size M/L" in the note, wherever an order is read. That's the house way, and the work order shows it as the size.

**A logo's colorway art is shown as is (Amanda, Dec 18, #50274).** When a print uses a brand's own colorway picture (MEI's Maroon / Off White), print thumbnails (work order, order page, Digitizing, sew-out) no longer repaint it with the print's ink map, which was made for the logo's original colors. That repaint turned the off-white maroon, so the logo came out solid maroon. `PrintThumb`'s `colorwayArt`.

**A card pays old Printavo invoices too (Amanda, Dec 18).** Receive a Payment → Run a card charges every ticked invoice, old Printavo ones (`pv:`) included. They're recorded on the old invoice (`payments.archived_order_id`), as a check is, and go to QuickBooks the same way. An old invoice that already has Printavo's card surcharge line gets no second card fee.

**One payment across new and old invoices reaches QuickBooks whole (Amanda, Dec 18).** Nine18's Dec 16 ACH paid 7 new invoices and 18 old Printavo ones. The portal showed them all paid, but QuickBooks got only the 7 new ones. Each new invoice already in QuickBooks gets its own payment; the old ones go together as one QuickBooks payment applied by invoice number (`chargePayment` in `lib/qbo/push.ts`, which now leads with the old parts only). Kenna Davidson (Nov 4, Nov 24), Nichole Kirk (Nov 13) and Peter Sleiman (Nov 26) had the same gap and were re-sent; an invoice already paid in QuickBooks is skipped, never paid twice. The old invoice's own page (shop, portal and bill link) also drew Printavo's snapshot, so #32370 still said $425.00 outstanding; it now shows the real balance and lists our payments beside Printavo's (`withOurPayments` in `lib/archive.ts`).

**Messages → Send a bill / statement / Ask for a payment include old Printavo invoices (Amanda, Dec 18).** Maverick's #34028 ($512.50) showed "They don't owe anything right now" because the Messages tool read only new invoices. It now reads the same list as Send a bill (`billInvoices`, through `messageFacts` in `lib/customerMessages.ts`).

**Box labels list every garment (Amanda, Dec 18).** A 4×6 holds about 9 garment rows. An order with more (#50269 Southern Made Ink, 13 styles) used to print 9 and "+ 4 more items (see the work order)". Now each box's label prints as many sheets as it takes ("SHEET 1 OF 2"), each with the full header and QR, the garments split evenly between them (`drawBoxLabel` / `boxLabelSvgs` in `lib/zpl.ts`). The Zebra, the browser print and the labels page all print every sheet.

**Garment photos from a maker's own site (Amanda, Dec 17, #50234).** The Mockup Creator only loads garment photos from the approved suppliers in `PHOTO_HOSTS` / `PHOTO_STORES` (`lib/garmentSup.ts`): SanMar, One Stop, A4, and the makers' own BigCommerce stores, AS Colour (s-hsi95a83fz) and now Cutter & Buck (s-d18iepu0cs). A photo from anywhere else shows broken. Cutter & Buck LCK00033 (women's Traverse quarter zip) is in the catalog with their Black front and back. Madeira Polyneon 1918 is Polished Pewter (a mid gray); "nineteen eighteen" means that thread.

**A Cart is a cart even when its name doesn't say so (Dec 16, #50405).** Cedar's cart prices pick an order by the word "cart"; Peter named #50405 "AiLo Alexis Neuendorff #106826501", so the page dropped the cap's $9 hat price and charged $8. The order's type (Cart / Bulk, `order_lane`) now counts as one of its words for program prices (`designCtx` on the order page). Carts entered Dec 16 (Amanda: "plug in the AMS helper T orders and Cedar promo cart orders"): AMS #50403 $27, #50404 $80, #50406 $60, #50408 $8.75; carts #50401 $40, #50405 $17, #50410 $8, #50411 $100 (25 pcs, $4 break). AiLO on white goods is the Blue/Orange logo (D-10528, Madeira 1642 Lapis + 1678 Pumpkin); on dark goods White/Orange. An MEI cart can show the Icon All Black on a black garment (tone on tone): follow the cart.
**Dec 18 (Amanda: "put in the cart orders for Cedar Promo and the helper tee orders for Nine18"):** AMS #50412 Pittsburgh (JST56 jackets, 28 × $3.75 = $105), #50414 Colorado Springs (18500 hoodies, 28 × $1.50 = $42), #50415 Des Moines (18500 + ST350 helper, ST650 polos, $22.80); carts #50413 $16, #50422 $310.50 (63 embroidered at the 50+ $3.50 break, 15 Carhartt watch caps at $6 on the Front), #50424 $16, #50428 $40, #50430 $35, #50431 $30.50 (same as #50219: heat transfer, Gilliam right chest, backpack with flag $11.50), all approved. #50423 Midway was set up but **not approved**: a DG20LW White polo with the white-only Midway logo needs Amanda's word; its vest is the women's W207359 (Peter's line said the men's 207359). (Corrected Dec 29: the cart PDFs DO come with Peter's portal carts; they were dropped when these carts were entered and are back on each order's files.) Full Color MEI = Maroon / Black on Safety Green (MAX630), Maroon / Off White on dark goods. Late ones the same day: AMS #50433 Ft Worth (48 ST350 + 12 18500, $82.80), carts #50432 $27.50 and #50435 $74 (MEI Icon Full Color = the Maroon icon; 2 watch caps at $9 on the Front). Carts keep landing after 4 PM, so check again before calling it done. Dec 21 carts: #50443 JC&A $40 and #50446 JC&A $11 (a JC&A cart that names no logo version gets the Full Color logo; its heat transfer is the left chest transfer from #50076, $1.50), #50444 MEI $60 (12 Peter Millar quarter-zips at the $5 break; the cart notes name no color, Peter's line says Black).

**Midway on white goods is blue (Amanda, Dec 14, #50343).** The cart picture shows the Midway logo in blue on a white garment and Super White on dark ones. A Midway cart with white goods gets its own group: the same logo (D-10545, 3"), thread Madeira 1767 Ultramarine (the closest to the cart's blue). Don't hold a cart for it; the cart picture is the answer.

**"Production confirms" isn't always a reorder (Amanda, Dec 14, #50400).** A print flagged for production to confirm its size or ink said "Reorder details needed" on any order. Now it says that only when its reason names a reorder (reorder, reprint, last time, previous order). Otherwise it says "Production to confirm details" (`isNewOrderConfirm` in components/OrderTypeRow.tsx).

**A run time can be set by hand (Amanda, Dec 15, #50257 Target Optical: "that's going to take about 3 to 4 days").** On the schedule, right-click a booked job and type its Run time in hours. It's kept on the booking (`production_slots.set_minutes`) and wins over the figured time, through re-plans too. "Use figured time" goes back. #50257 is set to 2,200 minutes (about 3.5 days on the 12-head).

**Threads not on the maker cards (Amanda, Dec 21).** Project Search's logo sews **Robison-Anton 5545 Copen** (a blue), and it couldn't be picked: the portal only knew Madeira and Isacord from their charts. The Thread Wall's Standard colors now has "+ A thread that's not on the cards" (brand, number, name, color); it's kept in stock_threads and every picker, order and work order knows it as "Robison-Anton 5545 Copen" (`addShopThreads` in `lib/threadData.ts`). 5545 is added (its screen color is approximate). Project Search's past jobs list threads 1801, 1951, 1102, 1988, 5545.
  **Thread 7076 Royal Blue** (Amanda, Dec 29): DISC Spine's logo ("#1651 Kelly Green, #7076 Bright Royal" on Printavo
  #31894/#32990/#34029, reorder #50488). Added to the Thread Wall with brand "Thread" (the brand isn't known yet; fix it
  there when the cone is checked). **Slim Block** is in every font list (Roboto Condensed drawn, shown as Slim Block).

**Big orders on the art proof (Amanda, Dec 21, #50419's 125 garments).** A mockup picture that covers more than 8 garments (a logo mockup over a whole job) printed every garment as its caption and every garment box on the cover, all running over each other. Now the picture says "125 garments · 34 styles · 648 pcs", the cover says the list follows, and the garments are listed on pages of their own: one column, one line each (style, name, color, sizes, pieces), 32 to a page (`MANY_G` / `listSheets` in `app/print/[id]/Docs.tsx`). The work order's print box did the same with a thread change on many garment colors (16 rows, "B · On sail", "B · On white"…, squeezed to a sliver): colors with the same change are now one row, "B · Madeira 1643 Navy (thread change, not Madeira 1801 Super White) on sail, white, fossil…".

- **A thread change's tile on the proof looks like the order page's** (Amanda, Dec 21 2026, #50419 B "Thread change"): the
  proof drew B's logo white on a gray tile. Two causes, fixed for every print: a change version's swap was keyed
  without spaces ("madeira1801superwhite") so no ink of two or more words was ever repainted (`colorChangeWant` and
  `swapInk` now match by letters and numbers), and the proof/work order ignored the background picked for that version on
  the order page (`Group.mockupBgBy`, read by `verBg` in the print docs).

- **A stocked everyday ink is standard, whatever its name says** (Amanda, Dec 21 2026, #40481: "color is standard no
  charge needed"). Rio RFU's "Black Light Green" got the $0.50/location specialty ink charge and read as the blacklight
  effect because of the words "black light". An ink the Ink Room stocks by that exact name (not a white, shimmer,
  metallic, glitter or fluorescent) is never a specialty or effect ink from its name (`isPlainStock` in
  `lib/inkColors.ts`, used by `specialInks`, `isBlacklightInk`, `effectOf`). Shimmers, Blacklight UV and neons still charge.

**Dec 23 carts (Amanda: "process all cart orders for Cedar promos"):** #50447 $8 (MEI Icon Maroon), #50450 $66 (Primary All
White on 3 polos, Icon All White on the L572, Stacked All Black on the UA red half-zip, 2 YP 6245CM dad hats at $9 on the
Full Front: Cranberry All Black, Green Camo All White), #50452 Midway $48, #50458 $16, #50460 $24 (Gilliam vest on the
Right Chest), all approved. Peter's lines were off again: #50452 DG20L Black was 1 (cart: XL 2) and the K830 was
Charcoal Heather (cart text: True Royal, though its stock photo is gray); #50458's Nike polo was White (cart: Game Royal
Blue, Stacked All White). The cart text wins over his lines and over the store's stock photo.

**Dec 28 Job Center pass (Amanda: "plug in the AMS Helper T orders as well as any cart orders for Cedar Promo"):** AMS
#50471 $108 and #50472 $71.55 (ST350 Forest Green helper tees, LC + Full Back White at $1.35), #50470 $156 (D-10303 on
polos/jackets at $3.75, 24 STC21 beanies at $4; its PO names art #7624/7625/7626/7629, which we don't have on file, so
D-10303 was used: ask if those mean something else). Carts #50461 $98.50 (MEI Stacked on 11 pieces at $8, a heat transfer
tee $1.50, CP94 beanie $9), #50466 $458 (63 Carhartt tees Primary Full Color at $3.50, 50 CP94 beanies Stacked Full Color
at $4.75), #50467 Midway $24. A white garment in a Midway cart gets the blue Midway logo (Madeira 1842 True Blue), the
way the cart's own picture shows it; dark goods stay white. An empty portal draft (-890, Delan Quarles) has no cart file
yet: left alone until the cart comes in.

**Dec 29 (Amanda: "put in the AMS helper orders and the cart orders for Cedar promo"):** carts #50479 $17 (Delan Quarles:
Carhartt CT104078 + Nike beanie, both MEI Stacked All Black, beanie on the Front at $9) and #50480 $16 (MAX601 Safety Green
Icon Full Color Maroon; Carhartt CT100614 Black Primary Full Color, Maroon / Off White), from Peter's cart notes; AMS
#50478 Boston $112.50 (75 × 18500 Forest helper hoodies, LC 4" + Full Back 12" White, `allIn`). Its PO is only PDFs, so the
goods came off S&S's manifest (`supplier_manifest_lines`, order 79002288, matched by PO) and the ship-to off AMS Boston
#50191. **When a PO can't be opened, S&S/SanMar's manifest lines for its PO give the garments and sizes.**

**One garment color, two ink versions in one group (Amanda, Dec 28 2026, #50482):** 169 F260 White print PMS 291 and 223
F260 White print white, same group. The logo mockup (logo only, no garment) now has a Versions strip over the art: one
chip per line, and "＋ Version in other inks" turns the order's other line of that style and color into its own version
(`GLine.cw`), keeping its sizes; then set that version's ink in the color change box under Imprints. The garment chips'
＋ Colorway uses the same step (`addVersion` in MockupBuilder). One set of screens; the different ink is charged as a color change.
The work order must show both versions (Amanda, Dec 28): each version gets its own letter and section (A PMS 291 C, B White)
by the line's own ink key (`versionOfLine` in lib/inkBy.ts, never the color name alone), and a logo mockup (or no mockup)
with ink changes shows each version's logo in its own ink on page 1, like the portal (`versionTiles` in Docs.tsx).

**Jersey numbers are DTF on a gang sheet, never cut vinyl (Amanda, Dec 28 2026, #50476 Tornados).** "We're not gonna cut vinyl numbers." Back numbers (and names) for a team order are a DTF print: the numbers go on the line's personalization list, one per piece, and are printed together on a gang sheet. A team order at a set price per jersey ("$15 per jersey") is that price all in: the group is all-in and the personalization is $0.

**Arcis Dec 2026 billing (Amanda, Dec 28):** two invoices only, "ARCIS Dec Shipment" and "ARCIS Pick, Pack & Ship · Dec", from Claudia's shipping lists (ARCIS 12/14, 12/21, 12/21 - 2, 12/22 and today's) and the pick-sheet scans; no November storage fee invoice ("we don't need the storage fee invoice"). Nick's arcis-club-billing skill and the 11-26 workbook (billed through #50236/#50237) are the starting point.
