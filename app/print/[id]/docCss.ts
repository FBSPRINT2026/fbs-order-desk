/**
 * Styles for the invoice / quote PDF and the work order (Oct 15, Nick approved the examples: "push it").
 * Rendered in a <style> tag on the print page only, so the letter-size @page rule never reaches other pages.
 */
export const DOC_CSS = `
/* iPhone Safari enlarges text in blocks it thinks are too small on a page wider than the phone (the letter-size sheet), so
   some lines came out huge and on top of each other (Oct 30, Nick, #40210's quote): the document's type is exactly as set */
html,body,.pdoc,.pdoc *{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}
.pdoc{--row:.34in;--ink:#141D2B;--ink2:#3c4658;--ink3:#6b7587;--line:#d6dbe3;--line2:#e8ebf0;--blue:#0e9bd8;--salmon:#f26660;--orange:#fcb122;--fade:linear-gradient(90deg,#0e9bd8 0%,#f26660 52%,#fcb122 100%);--ok:#1a8a5a;
  background:#c9ced6;min-height:100vh;padding:0 12px 24px;color:var(--ink);font-family:"Public Sans",system-ui,-apple-system,"Segoe UI",sans-serif;font-size:11pt;line-height:1.35;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;overflow-x:auto}
.pdoc *{box-sizing:border-box}
.pdoc .print-bar{max-width:8.5in;margin:0 auto;padding:14px 0;display:flex;gap:8px;align-items:center}
.doc-stamp{margin-left:auto;display:inline-flex;align-items:center;gap:7px;border:2.5px solid var(--ok);color:var(--ok);background:#fff;border-radius:7px;padding:4px 12px 4px 6px;font-weight:800;font-size:14px;letter-spacing:.1em;text-transform:uppercase;white-space:nowrap}
.doc-stamp>span{width:20px;height:20px;border-radius:50%;background:var(--ok);color:#fff;display:grid;place-items:center;font-size:12px;letter-spacing:0}
.doc-stamp.changes{border-color:#C27C00;color:#C27C00}.doc-stamp.changes>span{background:#C27C00}
.doc-stamp.declined{border-color:#6B7280;color:#6B7280}.doc-stamp.declined>span{background:#6B7280}
.pdoc .sheet{width:8.5in;min-height:11in;background:#fff;margin:0 auto 18px;padding:.42in .45in .32in;display:flex;flex-direction:column;box-shadow:0 2px 12px rgba(20,29,43,.18);position:relative}
.pdoc .disp{font-family:"Archivo","Arial Narrow",sans-serif;font-weight:800;font-stretch:88%;letter-spacing:-.01em}
.pdoc .fade{height:5px;border-radius:5px;background:var(--fade)}
.pdoc .lbl{font-size:9pt;font-weight:700;color:var(--ink3);text-transform:uppercase;letter-spacing:.06em}
.pdoc .sw{display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid rgba(0,0,0,.25);vertical-align:-2px;margin-right:6px;flex:none}
.pdoc .cb{display:inline-block;width:14px;height:14px;border:1.5px solid var(--ink);border-radius:3px;vertical-align:-2px}
.pdoc .faint{color:var(--ink3)}
.pdoc .foot{margin-top:auto;padding-top:14px;display:flex;justify-content:space-between;gap:12px;font-size:8.5pt;color:var(--ink3)}
.pdoc img{max-width:100%}

/* work order: the job page */
.pdoc .hd{display:grid;grid-template-columns:1fr auto auto;gap:18px;align-items:start}
.pdoc .hd h1{margin:2px 0 0;font-size:34pt;line-height:1}
.pdoc .hd .who{font-size:13pt;margin-top:6px;color:var(--ink2)}
.pdoc .hd .who b{color:var(--ink)}
.pdoc .hd .who .nw{white-space:nowrap}
.pdoc .flags{display:flex;gap:8px;margin:10px 0 0;flex-wrap:wrap}
/* the work order's tags on one line under the header, across the full width (Oct 30, Nick: "these can be on the same line") */
.pdoc .wo-first > .flags{flex-shrink:0}
.pdoc .flag{white-space:nowrap;font-size:9.5pt;font-weight:800;padding:3px 10px;border-radius:6px;letter-spacing:.04em}
.pdoc .flag.cs{background:#e7f5fc;color:#0a6f9c;border:1.5px solid var(--blue)}
.pdoc .flag.pv{background:#fff4e0;color:#8a5a00;border:1.5px solid var(--orange)}
.pdoc .flag.rush{background:#fdeceb;color:#b3261e;border:1.5px solid var(--salmon)}
.pdoc .flag.prio{background:#f1ecfb;color:#5b3fa8;border:1.5px solid #8e72d6}
/* personalization (Amanda, Dec 7 2026, #40415): the flag, the names under each garment, the name sheet / names to check */
.pdoc .flag.pers{background:#f1ecfb;color:#5b3fa8;border:1.5px solid #6d3fd6}.pdoc .flag.loc{background:#fff6e5;color:#b45309;border:1.5px solid #b45309}
.pdoc .pn-note{color:#5b3fa8}
.pdoc .pn-chips{display:flex;flex-wrap:wrap;gap:2px 4px;margin:2px 0 1px}
.pdoc .pn-chip{display:inline-flex;gap:4px;align-items:baseline;border:1px solid #c9bdf0;border-radius:4px;padding:0 5px;font-size:8.5pt;line-height:1.35;white-space:nowrap}
.pdoc .pn-chip i{font-style:normal;color:#5b3fa8;font-weight:800;font-size:7.5pt}
.pdoc .pn-cols{display:grid;grid-template-columns:1fr 1fr;column-gap:.3in;align-items:start}
.pdoc .pn-tb{width:100%;border-collapse:collapse;break-inside:avoid;margin:0 0 .14in;font-size:10pt}
.pdoc .pn-tb th{text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;color:#667085;padding:2px 4px;border-bottom:1px solid #d5d9e0;font-weight:700}
.pdoc .pn-tb thead tr:first-child th{text-transform:none;letter-spacing:0;color:inherit;border-bottom:1.5px solid #141D2B;padding:2px 0 3px}
.pdoc .pn-gh{display:flex;justify-content:space-between;gap:8px;font-size:10pt}
.pdoc .pn-gh span{color:#667085;font-weight:600;font-size:8.5pt;white-space:nowrap}
.pdoc .pn-gn{color:#667085;font-weight:400;font-size:8pt}
.pdoc .pn-tb td{padding:2px 4px;border-bottom:1px solid #eceff3}
.pdoc .pn-z{width:.5in;white-space:nowrap}
.pdoc .pn-ck{width:.45in;text-align:center}
.pdoc .pn-box{display:inline-block;width:11px;height:11px;border:1.3px solid #141D2B;border-radius:2px}
.pdoc .pn-q{color:#667085;font-weight:600}
.pdoc .pn-rest{margin-top:.1in;padding:6px 10px;border:1px solid #f0b45a;background:#fff6e5;border-radius:6px;font-size:9.5pt}
.pdoc .pn-intro{margin:6px 0 12px;font-size:10pt;color:#344054}
.pdoc .wo-names h2,.pdoc .pf-names h2{margin:.08in 0 .1in}
.pdoc .flag.grp{background:#f2f4f7;color:var(--ink2);border:1.5px solid var(--line)}
.pdoc .due{border:3px solid var(--ink);border-radius:10px;padding:8px 14px;text-align:center;min-width:1.9in}
.pdoc .due .d{font-size:24pt;line-height:1.05;white-space:nowrap}
.pdoc .due small{display:block;font-size:10pt;color:var(--ink2);margin-top:3px;white-space:nowrap}
.pdoc .codes{display:flex;flex-direction:column;align-items:center;gap:4px}
.pdoc .qr{width:.95in;height:.95in}
.pdoc .qr svg{width:100%;height:100%;display:block}
.pdoc .codes small{font-size:7.5pt;color:var(--ink3);text-align:center;max-width:1.1in;line-height:1.15}
.pdoc h2{font-family:"Archivo","Arial Narrow",sans-serif;font-weight:800;font-stretch:88%;font-size:13pt;margin:16px 0 6px;display:flex;align-items:baseline;gap:8px}
.pdoc h2 span{font-family:"Public Sans",sans-serif;font-size:9.5pt;color:var(--ink3);font-weight:600}
.pdoc .hero{display:grid;grid-template-columns:4.6in 1fr;gap:18px;margin-top:12px;align-items:stretch}
.pdoc .mk{background:#f4f5f7;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px;height:4.55in}
.pdoc .mk img.big{flex:1 1 0;min-height:0;width:100%!important;height:100%!important;max-width:none;object-fit:contain;mix-blend-mode:multiply}
.pdoc .mk .more{display:flex;gap:6px;margin-top:6px}
.pdoc .mk .more img{flex:none;object-fit:contain;mix-blend-mode:multiply;width:.85in;height:.75in;background:#fff;border-radius:6px}
.pdoc .mk span{font-size:9pt;color:var(--ink3);margin-top:4px}
.pdoc .mk .none{flex:1;display:grid;place-items:center;font-size:12pt;color:var(--ink3);border-radius:10px;width:100%}
.pdoc .hero.h2l .mk{height:3.7in}
.pdoc .hero.h3l .mk{height:3.1in}
.pdoc .hp{display:flex;flex-direction:column;gap:10px}
.pdoc .pp{border:2px solid var(--ink);border-radius:12px;padding:11px 14px;display:flex;flex-direction:column;gap:4px}
.pdoc .pp .t{font-size:22pt;line-height:1}
.pdoc .pp .s{font-size:12.5pt;color:var(--ink2);display:flex;align-items:center;flex-wrap:wrap;gap:0 4px}
.pdoc .pp .s b{color:var(--ink)}
.pdoc .pp .s.inks{gap:2px 14px}
.pdoc .pp .s.inks .ink{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.pdoc .pp .s.f{font-size:10pt;color:var(--ink3);margin-top:3px}
.pdoc .hp.many .pp{padding:7px 11px;gap:2px}
.pdoc .hp.many .pp .t{font-size:15pt}
.pdoc .hp.many .pp .s{font-size:10.5pt}
.pdoc .warn{font-size:9.5pt;font-weight:800;color:#b3261e;letter-spacing:.03em}
.pdoc table.cnt{width:100%;border-collapse:collapse;font-size:12pt}
.pdoc .cnt th{font-size:9pt;color:var(--ink3);text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:4px 6px;border-bottom:2px solid var(--ink)}
.pdoc .cnt th.sz,.pdoc .cnt td.sz{text-align:center;width:.66in}
.pdoc .cnt td{padding:7px 6px;border-bottom:1px solid var(--line);vertical-align:middle}
.pdoc .cnt td.g b{font-size:13pt}
.pdoc .cnt td.sz b{font-size:20pt}
.pdoc .cnt td.tot{text-align:center;width:.85in;background:#f2f4f7}
.pdoc .cnt td.tot b{font-size:22pt}
.pdoc .cnt tr.counted td{border-bottom:1px solid var(--line)}
.pdoc .cnt tr.counted.last td{border-bottom:2px solid var(--ink)}
.pdoc .cnt tr.counted td.sz div{height:.36in;border:1.5px dashed #9aa3b2;border-radius:5px}
.pdoc .cnt tr.counted td:first-child{font-size:9.5pt;color:var(--ink3);font-weight:700;text-transform:uppercase;letter-spacing:.05em}
.pdoc .cnt tr.counted td:first-child .by{font-size:10.5pt;color:var(--ink2);text-transform:none;letter-spacing:0;font-weight:600;margin-top:8px}
.pdoc .notes{border:1.5px solid var(--line);border-radius:10px;padding:8px 12px;font-size:11pt;min-height:.7in;white-space:pre-wrap}
.pdoc .notes .sn{margin-top:4px}
.pdoc .notes .sn small{color:var(--ink3)}

/* work order: one print up close */
.pdoc .p2h{display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-bottom:2px solid var(--ink);padding-bottom:6px}
.pdoc .p2h .t{font-size:20pt;flex:0 1 auto;max-width:62%;min-width:0}
/* the colors list wraps under itself at the right (Oct 20, Nick: six onesie colors ran off the page and squeezed the name) */
.pdoc .p2h .r{font-size:11pt;color:var(--ink2);flex:1 1 0;min-width:0;text-align:right;white-space:normal;overflow-wrap:anywhere}
.pdoc .loc{display:flex;align-items:baseline;gap:14px;margin:12px 0 8px;flex-wrap:wrap}
.pdoc .loc .n{font-size:30pt;line-height:1}
.pdoc .loc .m{font-size:15pt;color:var(--ink2)}
.pdoc .art{position:relative;border-radius:12px;height:4.6in;overflow:hidden}
.pdoc .art .area{position:absolute;left:50%;transform:translateX(-50%);border:2px dashed rgba(0,0,0,.3);border-radius:4px}
.pdoc .art .area span{position:absolute;left:0;top:-19px;font-size:9pt;color:rgba(0,0,0,.55);white-space:nowrap}
.pdoc .art.dark .area{border-color:rgba(255,255,255,.4)}
.pdoc .art.dark .area span{color:rgba(255,255,255,.7)}
.pdoc .art .pic{position:absolute;left:50%;transform:translateX(-50%);object-fit:contain}
.pdoc .art .dimw{position:absolute;left:50%;transform:translateX(-50%);text-align:center;font-size:14pt;font-weight:800;color:#000;padding-top:12px}
.pdoc .art .dimw:before{content:"";position:absolute;left:0;right:0;top:6px;border-top:2px solid currentColor}
.pdoc .art .dimw:after{content:"";position:absolute;left:0;right:0;top:0;height:12px;border-left:2px solid currentColor;border-right:2px solid currentColor}
.pdoc .art .dimh{position:absolute;display:flex;align-items:center;font-size:14pt;font-weight:800;color:#000;border-left:2px solid currentColor;padding-left:8px}
.pdoc .art.dark .dimw,.pdoc .art.dark .dimh{color:#fff}
.pdoc .art .none{position:absolute;inset:0;display:grid;place-items:center;font-size:14pt;color:rgba(0,0,0,.5)}
.pdoc .art.dark .none{color:rgba(255,255,255,.7)}
.pdoc .specs{display:grid;grid-template-columns:repeat(4,1fr);border:2px solid var(--ink);border-radius:10px;overflow:hidden;margin-top:12px}
.pdoc .sp{padding:7px 10px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
.pdoc .sp:nth-child(4n){border-right:0}
.pdoc .sp:nth-last-child(-n+4){border-bottom:0}
.pdoc .sp .v{font-size:15pt;font-weight:800;margin-top:1px}
.pdoc .sp .v.fill{height:.3in;border-bottom:1.5px solid #9aa3b2}
.pdoc table.ink{width:100%;border-collapse:collapse;margin-top:10px;font-size:12pt}
.pdoc .ink th{font-size:9pt;color:var(--ink3);text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:4px 8px;border-bottom:2px solid var(--ink)}
.pdoc .ink td{padding:7px 8px;border-bottom:1px solid var(--line)}
.pdoc .ink .w{width:.9in}
.pdoc .ink small{color:var(--ink3);font-size:9.5pt;margin-left:4px}
.pdoc .hitf{margin-top:4px}
.pdoc .hitf .flag,.pdoc .n2.hit .flag{display:inline-block;background:#141D2B;color:#fff;font-weight:800;font-size:9pt;border-radius:4px;padding:1px 6px;margin-right:6px;letter-spacing:.03em}
.pdoc .n2.hit{font-weight:600;color:var(--ink)}
.pdoc .n2{font-size:10.5pt;color:var(--ink2);margin-top:8px;line-height:1.35;white-space:pre-wrap}

/* invoice / quote: each fact its own short line (Oct 29, Nick) */
.pdoc .parties.iv{grid-template-columns:1fr 1fr;gap:32px;margin:20px 0 14px}
.pdoc .parties.iv > div{white-space:normal;font-size:10.5pt;line-height:1.45}
.pdoc .parties.iv > div > div,.pdoc .parties.iv > div > b{display:block}
.pdoc .ostrip{display:flex;align-items:stretch;background:#f6f7f9;border-radius:10px;padding:9px 4px;margin:0 0 4px}
.pdoc .ostrip .oc{display:flex;flex-direction:column;justify-content:center;padding:0 14px;border-left:1px solid #dfe3e8;white-space:nowrap}
.pdoc .ostrip .oc:first-child{border-left:0}
.pdoc .ostrip .oc.grow{flex:1;min-width:0}
.pdoc .ostrip .oc span{font-size:8pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink3)}
.pdoc .ostrip .oc b{font-size:11pt;color:var(--ink);overflow:hidden;text-overflow:ellipsis}
.pdoc .ostrip .oc.obal b{font-size:13pt}
.pdoc .ostrip .oc.obal.ok b{color:var(--ok)}
.pdoc .oterms{font-size:9pt;color:var(--ink3);margin:0 0 16px 14px;white-space:nowrap}
.pdoc .it .nm{white-space:nowrap}
.pdoc .it .cl{display:flex;align-items:center;gap:7px;font-size:10pt;color:var(--ink2);margin-top:1px;white-space:nowrap}
.pdoc .sup{border:1px solid var(--ink3);color:var(--ink2);border-radius:4px;font-size:7pt;font-weight:800;letter-spacing:.07em;text-transform:uppercase;padding:1px 5px;line-height:1.2}
.pdoc .it tr.setup td{height:var(--row);box-sizing:border-box;padding-top:0;padding-bottom:0;vertical-align:middle}

.pdoc .top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px}
/* the shop's logo on the left, its own size (the left menu's .brand rule is a flex column that stretched it across, so the
   logo sat in the middle: Oct 29, Nick) */
.pdoc .brand{display:block;padding:0;border:0;gap:0}
.pdoc .brand img{height:.7in;width:auto;display:block}
.pdoc .brand .sub{font-size:9pt;color:var(--ink3);margin-top:6px;white-space:pre-line}
.pdoc .doc{text-align:right}
.pdoc .doc .k{font-size:30pt;line-height:1}
.pdoc .doc .n{font-size:14pt;color:var(--ink2);margin-top:4px}
.pdoc .doc .meta{font-size:10.5pt;color:var(--ink3);margin-top:6px;line-height:1.45}
.pdoc .stamp{display:inline-block;border:2.5px solid var(--ok);color:var(--ok);font-weight:800;font-size:13pt;letter-spacing:.12em;padding:3px 12px;border-radius:6px}
.pdoc .top{position:relative}
.pdoc .top .stamp{position:absolute;left:50%;top:10px;transform:translateX(-50%);margin:0}
.pdoc .parties{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:18px;margin:22px 0 18px}
.pdoc .parties.two{grid-template-columns:1fr 1fr;gap:28px}
.pdoc .parties .lbl{margin-bottom:4px}
.pdoc .parties > div{font-size:10.5pt;line-height:1.4;white-space:pre-line;overflow-wrap:break-word;min-width:0}
.pdoc .job{display:grid;grid-template-columns:1.45in 1fr;gap:0 16px;border-top:2px solid var(--ink);padding-top:0;margin-bottom:0;break-inside:avoid}
.pdoc .job + .job{margin-top:var(--row)}
.pdoc .job .pic{width:1.45in;border-radius:10px;background:#f6f7f9;padding:6px;align-self:start}
.pdoc .job .pic.none{height:1.2in;display:grid;place-items:center;font-size:9pt;color:var(--ink3);text-align:center}
.pdoc .job .t{font-size:16pt;line-height:1;grid-column:1/-1;height:var(--row);box-sizing:border-box;display:flex;align-items:center;border-bottom:1.5px solid var(--ink3)}
/* the black line, the gray line under the name and the line under ITEM are evenly spaced (Oct 16, Nick) */
.pdoc .job .it{margin-top:0}
.pdoc .lnote{font-size:9pt;line-height:1.3;color:var(--ink2);font-style:italic;white-space:pre-wrap;margin-top:2px}
.pdoc .job .gdesc{grid-column:1/-1;font-size:9.5pt;line-height:1.35;color:var(--ink2,#333);padding:5px 0 2px;white-space:pre-wrap}
.pdoc .gdesc.wo{margin-top:8px;font-size:11pt;line-height:1.35;white-space:pre-wrap;max-width:6in}
.pdoc .job .it th{height:var(--row);box-sizing:border-box;padding-top:0;padding-bottom:0;vertical-align:middle}
.pdoc .job .pic{margin-top:8px}
.pdoc .it{width:100%;border-collapse:collapse;font-size:11pt;margin-top:6px}
.pdoc .it th{font-size:8.5pt;color:var(--ink3);text-transform:uppercase;letter-spacing:.06em;text-align:left;padding:5px 6px;border-bottom:1.5px solid var(--ink)}
.pdoc .it th.r,.pdoc .it td.r,.pdoc .extra td.r{text-align:right;white-space:nowrap}
.pdoc .it td{padding:8px 6px;border-bottom:1px solid var(--line2);vertical-align:top}
.pdoc .chips{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;background:none;padding:0;border:0;border-radius:0;width:auto}
.pdoc .chip{border:1px solid var(--line);border-radius:6px;padding:1px 7px;font-size:9.5pt;color:var(--ink2);background:#fff;box-shadow:none;height:auto;line-height:1.4}
.pdoc .chip b{color:var(--ink)}
.pdoc .prl{font-size:10pt;color:var(--ink2);margin-top:5px}
.pdoc .prl b{color:var(--ink);font-weight:600}
.pdoc .prl-inks{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:3px}
.pdoc .prl-ink{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;font-size:9.5pt}
.pdoc .prl-ink i{width:10px;height:10px;border-radius:50%;border:1px solid rgba(0,0,0,.25);display:inline-block;-webkit-print-color-adjust:exact;print-color-adjust:exact}
/* one row height for every lined row on the invoice (Oct 16, Nick: "all the line spaces should be the same") */
.pdoc .extra{width:100%;border-collapse:collapse;font-size:11pt;margin-top:0}
.pdoc .extra td{height:var(--row);box-sizing:border-box;padding:0 6px;vertical-align:middle;border-bottom:1px solid var(--line2)}
.pdoc .others{margin:0 0 0 calc(1.45in + 16px)}
.pdoc .sumw{display:grid;grid-template-columns:1fr 2.9in;gap:24px;margin-top:0;align-items:start;break-inside:avoid}
.pdoc .pay{border-radius:10px;background:#f6f7f9;padding:12px 14px;font-size:10.5pt;line-height:1.45;color:var(--ink2);white-space:pre-wrap}
.pdoc .pay b{color:var(--ink)}
.pdoc .pay p{margin:0 0 10px}
.pdoc .pay p:last-child{margin:0}
.pdoc .tot{font-size:11.5pt}
.pdoc .tot .r{display:flex;justify-content:space-between;align-items:center;height:var(--row);box-sizing:border-box;padding:0}
.pdoc .tot .r:not(.big):not(.bal2){border-bottom:1px solid var(--line2)}
.pdoc .tot .r.big{border-top:2px solid var(--ink);margin-top:-1px;font-size:15pt;font-weight:800}
.pdoc .tot .bal{margin-top:8px;border-radius:10px;padding:10px 12px;background:#e9f6ef;display:flex;justify-content:space-between;align-items:baseline;font-weight:800}
.pdoc .tot .bal span:last-child{font-size:20pt;color:var(--ok)}
.pdoc .tot .bal.due{background:#fdeceb}
.pdoc .tot .bal.due span:last-child{color:#b3261e}
.pdoc .tot .bal2{font-weight:800}
.pdoc .parties.three{grid-template-columns:1.1fr 1fr 2.85in;gap:20px}
.pdoc .parties .osum{background:#f6f7f9;border-radius:10px;padding:10px 14px 11px;white-space:normal}
.pdoc .osum dl{display:grid;grid-template-columns:auto 1fr;gap:3px 0;margin:4px 0 0;font-size:10.5pt;line-height:1.35}
.pdoc .osum-name{text-align:right;font-weight:800;font-size:12pt;line-height:1.25;margin-top:3px;color:var(--ink)}
.pdoc .osum dt{color:var(--ink3);white-space:nowrap}
.pdoc .osum dd{margin:0;padding-left:14px;text-align:right;color:var(--ink);overflow-wrap:anywhere}
.pdoc .osum dt.bd,.pdoc .osum dd.bd{border-top:1px solid #dfe3e8;padding-top:6px;margin-top:3px;font-weight:800;color:var(--ink)}
.pdoc .osum dd.bd.ok{color:var(--ok)}
.pdoc .osum dd.nw{white-space:nowrap}
.pdoc .osum-terms{margin-top:4px;font-size:9pt;line-height:1.4;color:var(--ink3)}
.pdoc .pay.empty{background:none;padding:0}
.pdoc .ifoot{margin-top:auto;padding-top:18px}
.pdoc .ifoot .fade{height:4px;margin-bottom:8px}
.pdoc .ifoot div:last-child{display:flex;justify-content:space-between;font-size:9pt;color:var(--ink3)}

.pdoc .mk{background:none;padding:0;border-radius:0}
.pdoc .hero.wide{grid-template-columns:1fr;gap:10px}
.pdoc .hero.wide .mk{height:3.8in}
.pdoc .hero.wide.h2l .mk{height:3.2in}
.pdoc .hero.wide.h3l .mk{height:2.7in}
.pdoc .hero.wide .hp{display:grid;grid-template-columns:repeat(auto-fit,minmax(2.2in,1fr));gap:10px}
.pdoc .hero.wide .hp>.lbl{grid-column:1/-1;margin-bottom:-4px}
.pdoc .hero.wide .pp .t{font-size:18pt}
/* art proof (Oct 20) */
.pdoc .pf .top .stamp{margin:0}
.pdoc .pf-who{display:grid;grid-template-columns:1.6fr 1.2fr .9fr;gap:16px;margin:12px 0 8px;padding:8px 0;border-top:2px solid var(--ink);border-bottom:1px solid var(--line)}
.pdoc .pf-who b{font-size:12pt}
.pdoc .pf-who .faint{font-size:10pt;margin-top:2px}
.pdoc .sheet.pf{height:11in;overflow:hidden}
/* every mockup picture the same size, on the cover and the mockup pages (Oct 20, Nick: "the images are all different sizes") */
.pdoc .pf-hero{flex:1 1 0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}
.pdoc .pf-mk img{flex:none;width:100%;height:auto;max-height:8.6in;object-fit:contain}
.pdoc .pf-hero img{flex:1 1 0;min-height:0;width:100%;object-fit:contain}
.pdoc .pf-mk span{font-size:13pt;font-weight:700;color:var(--ink)}
.pdoc .pf-hero span,.pdoc .pf-mk span{font-size:10.5pt;color:var(--ink2);font-weight:600}
.pdoc .pf-bl{display:grid;grid-template-columns:1fr 1fr;gap:.25in;margin:.2in 0}
.pdoc .pf-bl figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:.08in}
.pdoc .pf-bl img{width:100%;height:auto;max-height:6.5in;object-fit:contain;border-radius:6px}
.pdoc .pf-bl .uv img,.pdoc .pf-bl .uv .none{background:#0b0614}
.pdoc .pf-bl .none{width:100%;aspect-ratio:1;display:grid;place-items:center;border-radius:6px;color:#fff;font-weight:600}
.pdoc .pf-bl figcaption{font-size:11pt;font-weight:700;color:var(--ink)}
.pdoc .pf-hero .none{width:100%;flex:1;border-radius:12px;display:grid;place-items:center;color:rgba(0,0,0,.5);font-size:13pt}
.pdoc .pf-tiles{flex:1 1 0;min-height:0;display:flex;gap:16px;align-items:stretch;justify-content:center;margin:4px 0}
.pdoc .pf-tile{flex:1 1 0;min-width:0;max-width:3.8in;display:flex;flex-direction:column;gap:5px}
.pdoc .pf-tile-art{flex:1 1 0;min-height:0;border-radius:12px;border:1px solid var(--line);display:flex;align-items:center;justify-content:center;padding:.22in;color:rgba(0,0,0,.5)}
.pdoc .pf-tile-art img{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain}
.pdoc .pf-tile-art.dark{color:rgba(255,255,255,.7)}
.pdoc .pf-tile-l{font-size:11pt;text-align:center}
.pdoc .pf-next{font-size:9.5pt;color:var(--ink3);text-align:center;margin:2px 0 4px}
.pdoc .pf-sum{display:grid;grid-template-columns:1.4fr 1fr;gap:20px;margin-top:8px;border-top:1px solid var(--line);padding-top:6px}
.pdoc .pf-pr{font-size:10.5pt;margin-top:3px;line-height:1.3}
.pdoc .pf-pr .faint{font-size:9.5pt;margin-left:20px}
.pdoc .pf-szs{margin:0 0 3px 20px;font-size:9.5pt}
.pdoc .pf-gl{width:100%;border-collapse:collapse;font-size:9.5pt;margin-top:6px}
.pdoc .pf-gl th{text-align:left;font-size:8pt;text-transform:uppercase;color:var(--ink2);border-bottom:1px solid var(--line);padding:3px 6px}
.pdoc .pf-gl td{border-bottom:1px solid var(--line);padding:3px 6px;vertical-align:top}
.pdoc .pf-gl td .sw{vertical-align:-2px}
.pdoc .pf-pr .nw{white-space:nowrap}
.pdoc .pf-inks{display:flex;flex-wrap:wrap;gap:3px 12px;margin-top:3px;font-size:10pt;color:var(--ink2)}
.pdoc .pf-inks span{display:inline-flex;align-items:center;white-space:nowrap}
.pdoc .so .so-head h2{font-family:var(--disp,inherit);font-size:17pt;margin:10px 0 2px;line-height:1.15}
.pdoc .so .so-head p{font-size:10pt;color:var(--ink2);margin:0 0 8px}
/* the close-up dead center on the page; it slides left only when it would run into the original file, and shrinks when it's
   wider than the room left of it (Oct 29, Nick: "the close up… should always be in the dead center… if it's a really
   wide one… start to move over") */
.pdoc .so .so-hero{flex:none;display:grid;grid-template-columns:1fr minmax(0,auto) minmax(1.75in,1fr);align-items:end}
.pdoc .so .so-hero>.so-ph{grid-column:2}
.pdoc .so .so-hero>.so-org{grid-column:3;justify-self:end}
.pdoc .so .so-ph{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
.pdoc .so .so-ok{padding:5px 12px 7px;border-width:1.5px}
.pdoc .so .so-ok .s{margin-top:0;font-size:9pt}
.pdoc .so .so-ok .s b{color:var(--ink);font-size:10pt}
.pdoc .so .so-ok .pf-boxes{margin-top:4px}
.pdoc .so .so-ok .pf-sign{grid-template-columns:2.2fr 1.6fr 1.3fr .9fr;gap:14px;margin-top:22px}
.pdoc .so .so-ph img{max-width:100%;max-height:5.1in;object-fit:contain;border-radius:14px;box-shadow:0 10px 24px rgba(15,23,42,.28),0 2px 6px rgba(15,23,42,.18);display:block}
.pdoc .so .so-ph figcaption,.pdoc .so .so-org figcaption{font-size:9pt;color:var(--ink2);font-weight:600;text-align:center}
.pdoc .so .so-ph .none{width:100%;height:3in;border:1px dashed var(--line);border-radius:14px;display:grid;place-items:center;color:var(--ink2)}
.pdoc .so .so-org{margin:0;display:flex;flex-direction:column;gap:4px;min-width:0}
.pdoc .so .so-org .lbl{text-align:center}
.pdoc .so .so-org-pic{width:1.6in;height:1.6in;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.pdoc .so .so-org-pic .lt{display:block;width:100%;height:100%}
.pdoc .so .so-below{margin-top:12px;padding-top:10px;border-top:1px solid var(--line)}
.pdoc .so .so-below.pl{display:grid;grid-template-columns:2.1in 1fr;gap:16px;align-items:start}
.pdoc .so .so-pl img{max-height:1.9in;border-radius:10px}
.pdoc .so .so-facts{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px 12px;align-content:start}
.pdoc .so .so-facts>div{display:flex;flex-direction:column;min-width:0}
.pdoc .so .so-facts .wide{grid-column:span 2}
.pdoc .so .so-facts .full{grid-column:1/-1}
.pdoc .so .so-facts span{font-size:7.5pt;color:var(--ink2);text-transform:uppercase;letter-spacing:.05em}
.pdoc .so .so-facts b{font-size:10.5pt}
.pdoc .so .so-th{display:flex;align-items:center;flex-wrap:wrap;gap:0 4px}
.pdoc .so .so-th small{font-weight:400;font-size:8.5pt;color:var(--ink2)}
.pdoc .so .so-note{font-size:9.5pt;line-height:1.35}
.pdoc .pf-ok{margin-top:10px;border:2px solid var(--ink);border-radius:12px;padding:8px 14px 10px}
.pdoc .pf-ok .t{font-weight:800;font-size:12pt}
.pdoc .pf-ok .s{font-size:9.5pt;color:var(--ink2);margin-top:3px;line-height:1.4}
.pdoc .pf-ok .s.ok{color:var(--ok);font-weight:700;font-size:10.5pt}
.pdoc .pf-boxes{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:7px;font-size:10pt}
.pdoc .pf-boxes span{display:inline-flex;align-items:center;gap:7px}
.pdoc .pf-notes{margin-top:8px;height:.5in;border:1px solid var(--line);border-radius:6px;padding:3px 7px}
.pdoc .pf-notes span{font-size:8.5pt;color:var(--ink3);text-transform:uppercase;letter-spacing:.06em}
.pdoc .pf-sign{display:grid;grid-template-columns:2fr 1.6fr 1fr;gap:18px;margin-top:32px}
.pdoc .pf-sign div{border-top:1.5px solid var(--ink);padding-top:3px;position:relative;font-size:8.5pt;color:var(--ink3);text-transform:uppercase;letter-spacing:.06em}
.pdoc .pf-mk{flex:1 1 0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;margin-top:12px}
.pdoc .pf-mk.sumd img{flex:1 1 0;min-height:0;max-height:none;width:100%;object-fit:contain}
.pdoc .pf-art{height:7in;margin-top:12px}
.pdoc .pf-art.pf-art-cc{height:5.9in}
/* the art's drawing on a proof page: the whole panel, scaled from the top center by ArtFit when the panel is squeezed */
.pdoc .pf-art .pf-art-in{position:absolute;inset:0;transform-origin:50% 0}
.pdoc .pf-cc{margin-top:12px}
.pdoc .pf-cc-row{display:flex;flex-wrap:wrap;gap:12px 36px;margin-top:6px}
.pdoc .pf-cc-v{display:flex;gap:12px;align-items:flex-start;min-width:0}
.pdoc .pf-cc-pic{display:flex;flex-direction:column;gap:4px;flex:none}
.pdoc .art.pf-cc-tile{width:1in;height:1in;border-radius:6px;border:1px solid var(--line)}
.pdoc .pf-cc-blk{display:block;width:1in;height:0.16in;border-radius:3px;border:1px solid rgba(0,0,0,.2)}
.pdoc .pf-cc-t{display:flex;flex-direction:column;gap:3px;font-size:10pt;color:var(--ink2);min-width:0}
.pdoc .pf-cc-t>b{font-size:11pt;color:var(--ink)}
.pdoc .pf-cc-ink{display:inline-flex;align-items:center;gap:6px;margin-top:3px}
.pdoc .pf-cc-ink i{width:14px;height:14px;border-radius:3px;border:1px solid rgba(0,0,0,.25);display:inline-block}
.pdoc .pf-cc-ink b{color:var(--ink);font-size:11pt}
.pdoc .pf-cc-t small{font-size:9.5pt;color:var(--ink3)}
.pdoc .pf-chg ul{margin:3px 0 4px;padding-left:18px}
.pdoc .pf-chg li{margin:1px 0}
.pdoc .pf-specs{grid-template-columns:repeat(4,1fr)}
.pdoc .pf-specs .sp .v{font-size:13pt}
.pdoc .pf-inkrow{margin-top:12px}
.pdoc .pf-inklist{display:flex;flex-wrap:wrap;gap:8px 22px;margin-top:6px;font-size:13pt}
.pdoc .pf-inklist span{display:inline-flex;align-items:center;gap:8px}
.pdoc .pf-inklist i{width:26px;height:26px;border-radius:6px;border:1px solid rgba(0,0,0,.25);display:inline-block}
/* the cover: the first mockup exactly as big as on the mockup pages (full width); everything else on it smaller
   (Oct 20, Nick: "make the other stuff on page 1 smaller to accommodate") */
.pdoc .pf-cover .brand img{height:.5in}
.pdoc .pf-cover .brand .sub{display:none}
.pdoc .pf-cover .doc .k{font-size:22pt}
.pdoc .pf-cover .doc .n{font-size:11pt;margin-top:2px}
.pdoc .pf-cover .doc .meta{font-size:9pt;margin-top:2px}
.pdoc .pf-cover .pf-who{margin:6px 0 2px;padding:5px 0;gap:12px}
.pdoc .pf-cover .pf-who .lbl{font-size:7.5pt}
.pdoc .pf-cover .pf-who b{font-size:10.5pt}
.pdoc .pf-cover .pf-who .faint{font-size:8.5pt;margin-top:1px}
.pdoc .pf-cover .pf-hero{flex:1 1 0;min-height:0;display:flex;flex-direction:column;align-items:center;gap:2px;margin:2px 0}
.pdoc .pf-vt{display:grid!important;gap:10px;width:100%;align-items:stretch}
.pdoc .pf-vt.n2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.pdoc .pf-vt.n3,.pdoc .pf-vt.n4{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:1fr 1fr}
.pdoc .pf-vt-c{min-height:0;display:flex;flex-direction:column;align-items:center;background:#f4f5f7;border-radius:12px;padding:8px}
.pdoc .pf-vt-c .logo-thumb{flex:1 1 0;min-height:0;min-width:0;max-width:100%;width:100%;position:relative;display:block;border-radius:8px;overflow:hidden}
.pdoc .pf-vt-c .logo-thumb img{mix-blend-mode:normal}
.pdoc .pf-vt-c .logo-thumb .lp img{flex:none;width:auto;height:auto;max-width:86%;max-height:86%}
.pdoc .pf-vt-c .logo-thumb .lv-art{flex:none;width:80%;height:80%}
.pdoc .pf-vt-c span{font-size:10pt;color:var(--ink2);font-weight:600;margin-top:4px}
.pdoc .pf-vt-l{font-weight:800;color:var(--ink);border:1px solid currentColor;border-radius:3px;padding:0 4px;margin-right:5px}
.pdoc .pf-cover .pf-hero img{flex:1 1 0;min-height:0;width:100%;object-fit:contain}
.pdoc .pf-appr{margin-top:8px;font-size:10pt;font-weight:700;color:var(--ok)}
.pdoc .pf-appr.bad{color:var(--danger,#b42318)}
.pdoc .pf-cover .pf-hero span{font-size:9.5pt}
/* the cover's Prints and Garment are the same size as on the garment pages (Nov 6, Nick); the picture gives the room */
.pdoc .pf-cover .pf-ok{margin-top:auto;padding:6px 12px 8px;border-width:1.5px}
.pdoc .pf-cover .pf-ok .t{font-size:10pt}
.pdoc .pf-cover .pf-ok .s{font-size:8pt;line-height:1.3;margin-top:1px}
.pdoc .pf-cover .pf-boxes{font-size:9pt;margin-top:4px;gap:2px 16px}
.pdoc .pf-cover .pf-notes{height:.42in;margin-top:5px}
.pdoc .pf-cover .pf-notes span{font-size:7.5pt}
.pdoc .pf-cover .pf-sign{margin-top:28px}
.pdoc .pf-cover .foot{padding-top:6px}
@media screen and (max-width:840px){.pdoc{padding:0 8px 16px}.pdoc .print-bar{padding:10px 0}}
/* work order (Oct 26, Nick): every page exactly letter size; on the first page the mockups fill whatever room is left */
.pdoc .sheet.wo1{height:11in;min-height:0;overflow:hidden}
.pdoc .wo1 h2{margin:10px 0 4px}
.pdoc .wo-mks{flex:1 1 0;min-height:2.6in;display:grid;gap:10px;margin-top:12px}
/* the notes keep their height: a squeezed box let the ship-to run over the footer, and the page's fit steps (WoFit) never saw it */
.pdoc .wo-first .notes{flex-shrink:0}
.pdoc .wo-mks.n2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
/* a tile never grows past its column (Amanda, Dec 29 2026, #50419: the version logos spilled over the PRINTS panel) */
.pdoc .wo-mks>.wo-m,.pdoc .pf-vt>.pf-vt-c{min-width:0;overflow:hidden}
.pdoc .wo-mks.n3,.pdoc .wo-mks.n4{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:1fr 1fr}
.pdoc .wo-m{min-height:0;display:flex;flex-direction:column;align-items:center;background:#f4f5f7;border-radius:12px;padding:8px}
.pdoc .wo-m img{flex:1 1 0;min-height:0;width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}
.pdoc .wo-m span{font-size:9pt;color:var(--ink3);margin-top:3px}
.pdoc .wo-vt-l{display:block;max-width:100%;text-align:center;line-height:1.25;flex:none;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pdoc .wo-m span .wo-st{font-weight:800;color:var(--ink);border:1px solid currentColor;border-radius:3px;padding:0 4px;margin-right:5px;font-size:9.5pt}
.pdoc .wo-m.none{display:grid;place-items:center;font-size:12pt;color:#fff}
.pdoc .wo-lg .logo-thumb{flex:1 1 0;min-height:0;min-width:0;max-width:100%;width:100%;display:block;border-radius:8px;overflow:hidden}
.pdoc .wo-lg .logo-thumb img{mix-blend-mode:normal;max-width:100%;max-height:100%;object-fit:contain}
.pdoc .w2-spots{display:flex;flex-direction:column;gap:1px}
.pdoc .w2-spot b{color:#b45309}
.pdoc .wo-lg .logo-thumb{position:relative}
.pdoc .wo-lg .logo-thumb>.lp,.pdoc .pf-vt-c .logo-thumb>.lp{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;width:auto;height:auto}
.pdoc .wo-lg .logo-thumb .lp img{flex:none;width:auto;height:auto;max-width:86%;max-height:86%}
.pdoc .wo-lg .logo-thumb .lv-art{flex:none;width:80%;height:80%}
.pdoc .wo-prints{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.pdoc .wo-prints>.lbl{flex-basis:100%}
.pdoc .wo-p{flex:1 1 3.2in;border:1.5px solid var(--ink);border-radius:8px;padding:5px 10px;display:flex;flex-wrap:wrap;gap:1px 10px;align-items:baseline;font-size:10pt;color:var(--ink2)}
.pdoc .wo-p b{color:var(--ink)}
.pdoc .wo-p b.disp{font-size:13pt}
.pdoc .wo-p .inks .ink{display:inline-flex;align-items:center;gap:4px;margin-right:8px;color:var(--ink);font-weight:700}
.pdoc .wo-p .warn{color:#B4432F;font-weight:700;font-size:9pt}
.pdoc .wo-p .f{margin-left:auto;font-size:9pt;color:var(--ink3)}
.pdoc .cnt.tight td{padding:4px 6px}
.pdoc .cnt.tight td.sz b{font-size:16pt}
.pdoc .cnt.tight td.tot b{font-size:18pt}
.pdoc .cnt.tight tr.counted td.sz div{height:.27in}
.pdoc .cnt.tight tr.counted td:first-child .by{margin-top:2px}
.pdoc .notes.clip{max-height:1.05in;overflow:hidden}
.pdoc .wo-big{flex:1 1 0;min-height:3in;display:flex;align-items:center;justify-content:center;background:#f4f5f7;border-radius:14px;padding:12px;margin-top:10px}
.pdoc .wo-mk-notes{font-size:10pt;max-height:2.2in;overflow:hidden;flex:none}
.pdoc .wo-big img{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}
.pdoc .wo-place{display:flex;flex-direction:column;align-items:center;gap:2px;margin:10px 0 8px;text-align:center}
.pdoc .wo-place b{font-size:20pt}
.pdoc .wo-place span{font-size:10pt;color:var(--ink3)}
.pdoc .wo-place-f{margin-top:4px}
.pdoc .wo-cubes{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
.pdoc .wo-cubes.n3{grid-template-columns:repeat(3,1fr)}
.pdoc .wo-cube .a{height:2.5in;border-radius:10px;display:flex;align-items:center;justify-content:center;padding:.2in}
.pdoc .wo-cubes.n3 .wo-cube .a{height:2in}
.pdoc .wo-cube .a img{max-width:100%;max-height:100%;object-fit:contain}
.pdoc .wo-cube .a .none{color:#fff;font-size:11pt}
.pdoc .wo-cube .s{font-size:10pt;margin-top:5px;color:var(--ink2)}
.pdoc .wo-cube .s b{color:var(--ink)}
/* print cards (Oct 26): every card the same rows; a half inch kept clear at the bottom so the printer never cuts it off */
.pdoc .sheet.wo1{padding-bottom:.55in}
.pdoc .wo-mks{min-height:2.1in}
.pdoc .wo-pl{margin-top:10px;margin-bottom:-4px}
.pdoc .wo-cards{display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start;margin-top:8px}
.pdoc .wo-pc{border:2px solid var(--ink);border-radius:9px;overflow:hidden}
.pdoc .wo-pc .h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;background:var(--ink);color:#fff;padding:4px 10px}
.pdoc .wo-pc .h b{font-size:13pt;letter-spacing:.02em}
.pdoc .wo-pc .h span{font-size:8.5pt;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.pdoc .wo-pc .h b{white-space:nowrap;flex:none}
.pdoc .wo-pc .kv{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:2px 8px;padding:6px 10px;font-size:10pt;color:var(--ink2)}
.pdoc .wo-pc .kv>i{font-style:normal;font-size:8pt;font-weight:700;color:var(--ink3);text-transform:uppercase;letter-spacing:.05em;padding-top:2px}
.pdoc .wo-pc .kv b{color:var(--ink)}
.pdoc .wo-pc .inks.two{display:grid;grid-template-columns:1fr 1fr;gap:1px 10px}
/* a thread or ink name is never cut short ("1 Madeira 1800 …"): one a line when two don't fit */
.pdoc .wo-pc .inks.two{grid-template-columns:repeat(auto-fill,minmax(1.55in,1fr))}
.pdoc .wo-pc .inks>span{white-space:normal}
.pdoc .wo-pc .sw{width:10px;height:10px;margin-right:4px;vertical-align:-1px}
.pdoc .wo-pc .warn{padding:0 10px 6px;font-size:8.5pt}
.pdoc .wo-plist{display:grid;grid-template-columns:1fr 1fr;gap:3px 14px;margin-top:8px;font-size:10pt}
.pdoc .wo-plist i{font-style:normal;color:var(--ink3);font-size:8.5pt}
.pdoc .wo-none{font-size:10pt;color:var(--ink3);margin-top:6px}
/* a color change (Oct 26): the same print in its changed ink on another garment color */
.pdoc .cc-tag{display:inline-block;font-size:9.5pt;font-weight:800;letter-spacing:.04em;color:#b3261e;background:#fdecea;border-radius:999px;padding:2px 10px;margin-top:4px}
.pdoc .wo-cube .a{position:relative}
.pdoc .wo-cube .s .wo-cc{display:inline-block;font-size:8pt;font-weight:800;color:#b3261e;background:#fdecea;border-radius:999px;padding:0 7px;margin-left:4px;vertical-align:1px}
/* two close-ups on one page (Oct 30, Nick: "a close-up of the left chest with the details on it, and then below it,
   close-up of the full back"): each half drawn smaller, WoFit.tsx shrinks them more until both fit */
.pdoc .sheet.cu-pair{height:11in;overflow:hidden}
/* full width, never centered: Save PDF pictures the page apart from its art, and a centered half inside zoom came out
   left-aligned there while the art went where the screen had it (Oct 30, #40284: the logo off the shirt) */
.pdoc .cu-pair .cu-half{zoom:var(--cu,.6);width:100%;margin:0 0 .12in}
.pdoc .cu-pair .cu-half + .cu-half .p2h{display:none}
.pdoc .cu-pair .foot{margin-top:auto}
/* the first page's fit steps (WoFit.tsx) */
.pdoc .sheet.wo1{padding-bottom:.6in}
.pdoc .wo-first.f1 .cnt td{padding:3px 6px}
.pdoc .wo-first.f1 .cnt td.sz b{font-size:15pt}
.pdoc .wo-first.f1 .cnt td.tot b{font-size:16pt}
.pdoc .wo-first.f1 .cnt tr.counted td.sz div{height:.24in}
.pdoc .wo-first.f1 .cnt tr.counted td:first-child .by{margin-top:1px}
.pdoc .wo-first.f2 .wo-mks{min-height:1.5in}
.pdoc .wo-first.f5 .wo-mks{min-height:1in}
.pdoc .wo-first.f3 .notes.clip{max-height:.5in}
.pdoc .wo-first.f4 .notes.clip{display:none}
.pdoc .wo-first.f4 h2:has(+ .notes.clip){display:none}
/* no page margin of the browser's own (Nov 10, Nick: "the print out on the work order also has the URL at the top and
   bottom"): Chrome prints its date, title and link in the page margin when "Headers and footers" is ticked, so the margin
   is 0 and each sheet holds its own white border instead; nothing of the browser's fits on the paper */
@page{size:letter;margin:0}
@media print{
  html,body{background:#fff!important;margin:0!important}
  .pdoc{background:#fff;padding:0;min-height:0;overflow:visible}
  .pdoc .print-bar{display:none}
  .pdoc .sheet{box-sizing:border-box;width:8.5in;min-height:10.9in;margin:0;padding:.4in .45in;box-shadow:none;break-after:page;zoom:1!important}
  .pdoc .sheet.cu-pair{height:10.9in}
  .pdoc .sheet:last-child{break-after:auto}
  .pdoc .sheet.pf{height:10.9in;min-height:0}
  .pdoc .sheet.wo1{height:10.9in;min-height:0;padding-bottom:.55in}
}

/* ── The quote / invoice, Oct 30 (Nick approved the layout): a two-line top, a row per garment with its thumbnail, sizes and
   short print lines; everything stays inside the page (InkFit) ── */
.pdoc .iv2-head{display:flex;justify-content:space-between;align-items:center;gap:20px}
.pdoc .iv2-logo{height:.62in;width:auto;display:block}
.pdoc .iv2-no{text-align:right;display:flex;flex-direction:column;gap:2px}
.pdoc .iv2-no b{font-size:21pt;line-height:1}
.pdoc .iv2-no span{font-size:10pt;color:var(--ink3);white-space:nowrap}
.pdoc .iv2-who{display:flex;justify-content:space-between;gap:24px;margin:22px 0 8px}
.pdoc .iv2-who > div{display:flex;flex-direction:column;min-width:0;font-size:10.5pt;line-height:1.35}
.pdoc .iv2-who > div.r{text-align:right;align-items:flex-end}
.pdoc .iv2-who b{font-weight:700}
.pdoc .iv2-who span{color:var(--ink3);font-size:9.5pt}
.pdoc .iv2-g{border-top:2px solid var(--ink);margin-top:22px;break-inside:auto}
.pdoc .iv2-opth{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:8px 0 0;padding:5px 9px;border-radius:5px;background:#EAF3FB;font-size:9.5pt}
.pdoc .iv2-opth b{font-size:10.5pt;color:#0b5e91}
.pdoc .iv2-opth span{color:var(--ink3);font-weight:600}
.pdoc .iv2-opt.off{border-top-style:dashed}
.pdoc .iv2-optt{font-size:9.5pt;color:var(--ink3)}
.pdoc .iv2-gh{display:flex;justify-content:space-between;align-items:baseline;font-size:15pt;padding:5px 0 0}
.pdoc .iv2-gh small{font-family:"Public Sans",sans-serif;font-size:9pt;font-weight:600;color:var(--ink3)}
.pdoc .iv2-gd{font-size:9.5pt;color:var(--ink2);white-space:pre-wrap;margin-top:2px}
.pdoc .iv2-cols,.pdoc .iv2-row{display:grid;grid-template-columns:minmax(0,1fr) .55in .8in .95in;column-gap:8px}
.pdoc .iv2-cols{padding:6px 0 3px;border-bottom:1px solid var(--line);font-size:8pt}
/* only the row's own number columns: text nested inside the name column (a printing item's name and description,
   Nov 16, Nick, #50089's name pushed right) stays left and wraps */
.pdoc .iv2-cols>span:not(:first-child),.pdoc .iv2-row>span:not(:first-child){text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.pdoc .iv2-ln{padding:11px 0 12px;border-bottom:1px solid var(--line2);break-inside:avoid}
.pdoc .iv2-row{align-items:baseline;font-size:12pt}
/* the garment's name wraps inside its own column, never into Qty (Oct 30, Nick: "Pepper" ran into the 36) */
.pdoc .iv2-nm{min-width:0;white-space:normal;overflow-wrap:anywhere}
.pdoc .iv2-nm b{font-weight:800}
.pdoc .iv2-sub{font-size:10pt;color:var(--ink3);margin-top:0}
.pdoc .iv2-note{font-size:9pt;color:var(--ink2);font-style:italic;white-space:pre-wrap;margin-top:2px}
.pdoc .iv2-det{display:flex;gap:10px;align-items:flex-start;margin-top:8px;min-width:0}
.pdoc .iv2-th{width:.95in;height:.95in;flex:none;object-fit:contain;border-radius:7px;background:#f4f5f7;display:block}
.pdoc .iv2-it .iv2-row{align-items:start}
.pdoc .iv2-itn{display:flex;gap:10px;align-items:flex-start}
.pdoc .iv2-itp{width:.9in;height:.65in;flex:none;object-fit:contain;border-radius:5px;background:#f4f5f7;border:1px solid var(--line2)}
.pdoc .iv2-itn b{display:block}
.pdoc .iv2-itd{display:block;font-size:9.5pt;color:#5b6472;font-style:italic;margin-top:2px}
.pdoc .iv2-gcols,.pdoc .iv2-grow{display:grid;grid-template-columns:1.3in minmax(0,1fr) .55in .8in .95in;gap:10px}
.pdoc .iv2-gcols{padding:0 0 4px;border-bottom:1px solid #d9dee5}
.pdoc .iv2-gcols>span:nth-child(n+3),.pdoc .iv2-grow>.n{text-align:right;white-space:nowrap}
.pdoc .iv2-grow{padding:7px 0;border-bottom:1px solid #eef1f4;align-items:start;break-inside:avoid}
.pdoc .iv2-grow>b{overflow-wrap:anywhere}
.pdoc .iv2-grow.nono .iv2-gdesc{grid-column:1/3}
.pdoc .iv2-gdesc{white-space:pre-wrap;overflow-wrap:anywhere}
.pdoc .iv2-th.none{background:linear-gradient(var(--sc),var(--sc)) center/45% 55% no-repeat,#f4f5f7}
.pdoc .iv2-cs{width:.27in;height:.95in;flex:none;border:.75px solid var(--ink);border-radius:4px;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;transform:rotate(180deg);font-size:6pt;font-weight:300;letter-spacing:.12em;line-height:1.15;text-align:center;text-transform:uppercase}
.pdoc .iv2-blk{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.pdoc .iv2-sz{display:flex;white-space:nowrap;font-size:11pt;line-height:1.6;font-variant-numeric:tabular-nums}
.pdoc .iv2-sz.many{font-size:9pt}
.pdoc .iv2-sz span{border-left:1px solid var(--line2);padding:0 7px}
.pdoc .iv2-sz span:first-child{border-left:0;padding-left:0}
.pdoc .iv2-sz b{font-weight:800;margin-left:3px}
.pdoc .iv2-sz .z{color:#b6bec6}
.pdoc .iv2-sz .z b{font-weight:400}
.pdoc .iv2-sz .x{color:#0b6fa4}
.pdoc .iv2-prs{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:8px;row-gap:2px;align-items:baseline}
.pdoc .iv2-pr{display:contents}
.pdoc .iv2-pr em{font-style:normal;font-weight:700;font-size:var(--ikb);color:var(--ink);white-space:nowrap}
.pdoc .iv2-inks{display:flex;flex-wrap:wrap;column-gap:7px;row-gap:1px;min-width:0;font-size:var(--ik,var(--ikb));line-height:1.35;color:var(--ink2)}
.pdoc .iv2-inks > span{white-space:nowrap;display:inline-flex;align-items:center;gap:3px}
.pdoc .iv2-inks i{width:.72em;height:.72em;border-radius:50%;border:1px solid rgba(0,0,0,.28);display:inline-block;flex:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pdoc .iv2-prs:not([data-m="short"]) .s,.pdoc .iv2-prs[data-m="short"] .f{display:none}
.pdoc .iv2-set{display:grid;grid-template-columns:minmax(0,1fr) .95in;column-gap:8px;font-size:9.5pt;color:var(--ink2);padding:4px 0 0}
/* the amount only: a row that's all words (Finishing: …) stays left and wraps */
.pdoc .iv2-set>span:last-child:not(:first-child){text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.pdoc .iv2-fees{border-top-width:1px;padding-top:2px}
/* the totals come up right under the items; delivery, payment and notes start level with them on the left (Oct 30, Nick:
   "the total should come up… you've got it hanging") */
.pdoc .iv2-sum{display:grid;grid-template-columns:1fr 2.9in;gap:24px;margin-top:24px;align-items:start;break-inside:avoid}
.pdoc .iv2-pt{font-size:9pt;color:var(--ink2);text-align:right;margin-top:6px;line-height:1.4}
.pdoc .iv2-pt span{display:block;color:var(--ink3)}
.pdoc .iv2-left{display:flex;flex-direction:column;gap:10px;font-size:9.5pt;line-height:1.4;min-width:0}
.pdoc .iv2-left .lbl{font-size:8pt;margin-bottom:1px}
.pdoc .iv2-ship{background:#f3f4f6;border-radius:8px;padding:10px 13px;font-size:10pt;line-height:1.45;color:var(--ink2)}
.pdoc .iv2-ship .lbl{margin-bottom:3px}
.pdoc .iv2-ship .nm{font-weight:700;color:var(--ink);font-size:10.5pt}
.pdoc .iv2-ship .nt{font-size:8.5pt;color:var(--ink3);font-style:italic;margin-top:3px}
.pdoc .iv2-terms span{color:var(--ink3)}

.pdoc .sheet.iv2{--ikb:9pt}
/* the footer's thank-you, in the group titles' font (Oct 30, Nick) */
.pdoc .iv2 .ifoot .iv2-ty{font-size:12pt;color:var(--ink);letter-spacing:.005em}
.pdoc .iv2 .ifoot div:last-child{align-items:baseline}
/* tightening steps, applied one at a time only when the page doesn't fit (InkFit) */
.pdoc .sheet.iv2.t1 .iv2-who{margin:14px 0 4px}
.pdoc .sheet.iv2.t1 .iv2-g{margin-top:14px}
.pdoc .sheet.iv2.t1 .iv2-ln{padding:6px 0 7px}
.pdoc .sheet.iv2.t1 .iv2-det{margin-top:5px}
.pdoc .sheet.iv2.t1 .iv2-sum{margin-top:16px}
.pdoc .sheet.iv2.t2 .iv2-th,.pdoc .sheet.iv2.t2 .iv2-cs{height:.68in}
.pdoc .sheet.iv2.t2 .iv2-th{width:.68in}
.pdoc .sheet.iv2.t3{--ikb:8pt}
.pdoc .sheet.iv2.t3 .iv2-row{font-size:10.5pt}
.pdoc .sheet.iv2.t3 .iv2-sz{font-size:9.5pt}
.pdoc .sheet.iv2.t3 .iv2-sz.many{font-size:8pt}
.pdoc .sheet.iv2.t3 .iv2-sub{font-size:9pt}
.pdoc .sheet.iv2.t3 .iv2-gh{font-size:13pt}
.pdoc .sheet.iv2.t4 .iv2-th,.pdoc .sheet.iv2.t4 .iv2-cs{height:.52in}
.pdoc .sheet.iv2.t4 .iv2-th{width:.52in}
.pdoc .sheet.iv2.t4 .iv2-cs{font-size:5pt}
.pdoc .sheet.iv2.t4 .iv2-ln{padding:4px 0 5px}
.pdoc .sheet.iv2.t4 .iv2-det{margin-top:3px;gap:7px}
.pdoc .sheet.iv2.t4 .iv2-sz{line-height:1.4}
.pdoc .sheet.iv2.t4 .iv2-who{margin:10px 0 2px}
.pdoc .sheet.iv2.t4 .iv2-g{margin-top:10px}
.pdoc .sheet.iv2.t4 .iv2-sum{margin-top:12px}
.pdoc .iv2-nsub{display:none}
.pdoc .cnt2 tbody.wo-smp{outline:1.5px solid #7C5CD6;outline-offset:-1px}
.pdoc .cnt2 tbody.wo-smp td{background:#f6f3fd}
.pdoc .wo-smp-h td,.pdoc div.wo-smp-h{font-size:11.5px;color:#4b3a8f;padding:5px 8px 2px}
.pdoc .wo-smp-h b{font-weight:800;text-transform:uppercase;letter-spacing:.04em;margin-right:6px}
.pdoc div.wo-smp{border:1.5px solid #7C5CD6;background:#f6f3fd;border-radius:6px;padding:2px 6px 6px;margin:0 0 8px}
.pdoc .iv2-smt{font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#5b3fb5;margin-bottom:2px}
.pdoc .iv2-smz{display:block;font-size:12px;color:#6b7280}
.pdoc .sheet.iv2.t4 .iv2-nsub{display:inline;font-size:8.5pt;color:var(--ink3);font-weight:400}
.pdoc .sheet.iv2.t4 .iv2-sub{display:none}
.pdoc .sheet.iv2.t4 .tot .r{height:.27in}
.pdoc .sheet.iv2.t4 .tot .r.big{font-size:13pt}
.pdoc .sheet.iv2.t4 .iv2-logo{height:.5in}
.pdoc .sheet.iv2.t4 .iv2-no b{font-size:18pt}
.pdoc .sheet.iv2.t4 .ifoot{padding-top:10px}
.pdoc .sheet.iv2.t4 .iv2-set{padding-top:2px;font-size:9pt}
.pdoc .sheet.iv2.t4 .iv2-fees{margin-top:8px}
.pdoc .sheet.iv2.t4 .iv2-cols{padding:3px 0 2px}
.pdoc .sheet.iv2.t4 .iv2-gh{font-size:12pt;padding-top:2px}
.pdoc .sheet.iv2.t4 .iv2-pt{margin-top:3px}
.pdoc .sheet.iv2.t4{padding-top:.32in;padding-bottom:.24in}
/* no mockup for this color: the print's logo on the garment's color */
.pdoc .iv2-th.none.lg{background:var(--sc);display:block;padding:.09in}
.pdoc .iv2-th.none.lg img{width:100%;height:100%;object-fit:contain;display:block}
.pdoc .iv2-th.none.lg .logo-thumb{display:block;width:100%;height:100%}
/* the decoration method line: the same small type as the print lines, never shortened by InkFit */
.pdoc .iv2-how span{font-size:var(--ikb);color:var(--ink2);line-height:1.35}
/* setup charges, fees and 2XL+ materials sit in the totals box's column, label and amount together (Oct 30, Nick: "line up
   with the totals box"); finishing (a note with no amount) keeps the full width */
.pdoc .iv2-set{width:2.9in;margin-left:auto;grid-template-columns:minmax(0,1fr) auto}
.pdoc .iv2-set.fin{width:auto;margin-left:0;grid-template-columns:1fr}
.pdoc .iv2-set.fin span{white-space:normal;text-align:left}
.pdoc .iv2-g.iv2-fees{border-top:0;margin-top:2px}
/* big orders (t4): the decoration method once, in the group's heading, instead of on every garment */
.pdoc .iv2-gm{display:none;font-family:"Public Sans",sans-serif;font-weight:600;font-size:9pt;color:var(--ink3)}
.pdoc .sheet.iv2.t4 .iv2-gm{display:inline}
.pdoc .sheet.iv2.t4 .iv2-how{display:none}
.pdoc .sheet.iv2.t4 .iv2-how em,.pdoc .sheet.iv2.t4 .iv2-how span{display:none}
.pdoc .sheet.iv2.t4 .iv2-sum{margin-top:8px}
.pdoc .sheet.iv2.t4 .iv2-ln{padding:3px 0 4px}
.pdoc .sheet.iv2.t4 .iv2-who{margin:6px 0 0}
/* a payment row in the totals: green, its date and how it was paid small beside the word (Oct 30, Nick) */
.pdoc .tot .r.iv2-pay{color:var(--ok)}
.pdoc .tot .r.iv2-pay small{font-size:8.5pt;color:var(--ink3);margin-left:7px;font-weight:400}
.pdoc .iv2-full{align-self:flex-start;font-size:8pt;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--ok)}
/* The work order's job page, Oct 31 (Nick: "the job name is huge… no room to view the mock-up… the counting in… doesn't
   need to take up half the page… reimagine it"): a short top, the mockup large beside the prints, a row per garment */
.pdoc .w2-top{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:16px;align-items:start}
.pdoc .w2-t{min-width:0}
.pdoc .w2-t h1{margin:2px 0 0;font-size:19pt;line-height:1.08;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pdoc .w2-who{font-size:10.5pt;margin-top:3px;color:var(--ink2)}
.pdoc .w2-who b{color:var(--ink)}
.pdoc .w2-who .nw{white-space:nowrap}
.pdoc .w2-due{border:2.5px solid var(--ink);border-radius:9px;padding:5px 12px;text-align:center;display:flex;flex-direction:column;align-items:center;min-width:1.5in}
.pdoc .w2-due b{font-size:17pt;line-height:1.05;white-space:nowrap}
.pdoc .w2-due small{font-size:8.5pt;color:var(--ink2);white-space:nowrap}
.pdoc .wo2 .qr{width:.72in;height:.72in}
.pdoc .wo2 .codes small{font-size:6.5pt;max-width:.9in}
.pdoc .wo2 .flags{margin-top:8px}
/* many garments, a few pieces each (Nick, Nov 17 2026, #40405): the logo once, readable; a row per version; the garments */
.pdoc .wo-cmp{margin-top:10px;display:flex;flex-direction:column;gap:8px}
.pdoc .wo-cmp-pics{display:flex;gap:10px;justify-content:center}
.pdoc .wo-cmp-pic{width:3.2in;display:flex;flex-direction:column;align-items:center;gap:3px}
.pdoc .wo-cmp-pic .logo-thumb,.pdoc .wo-cmp-pic img{width:3.2in;height:1.55in;border-radius:8px;object-fit:contain;display:block}
.pdoc .wo-cmp-pic.none{height:1.55in;display:grid;place-items:center;color:#fff;border-radius:8px}
.pdoc .wo-cmp-pic span{font-size:9pt;color:var(--ink3)}
.pdoc .wo-cmp-pic span .wo-st{font-weight:800;color:var(--ink);border:1px solid currentColor;border-radius:3px;padding:0 4px;margin-right:5px}
.pdoc .wo-cmp-list{border:1.5px solid var(--ink);border-radius:8px;padding:6px 10px}
.pdoc .wo-cmp-row{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1.4fr) minmax(0,1.6fr);gap:2px 10px;padding:5px 0;border-top:1px solid var(--line);font-size:9.5pt;align-items:baseline}
.pdoc .wo-cmp-row:first-of-type{border-top:0}
.pdoc .wo-cmp-l b{font-weight:800}
.pdoc .wo-cmp-l .w2-cw{margin-right:5px}
.pdoc .wo-cmp-t{display:flex;flex-wrap:wrap;gap:2px 8px}
.pdoc .wo-cmp-t > span{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.pdoc .wo-cmp-on{grid-column:1/-1;color:var(--ink3);font-size:9pt}
.pdoc .wo-cmp-row .warn{grid-column:1/-1}
.pdoc .w2-hero{flex:1 1 0;min-height:2.6in;display:grid;grid-template-columns:minmax(0,1fr) 2.9in;gap:12px;margin-top:10px}
.pdoc .w2-hero.many{grid-template-columns:minmax(0,1fr) 3.3in}
.pdoc .w2-hero .wo-mks{margin-top:0;min-height:0;flex:none;height:100%}
.pdoc .w2-prints{display:flex;flex-direction:column;gap:6px;min-width:0;overflow:hidden}
/* a print card keeps its full height: never squeezed with its last rows hidden (Nov 10, Amanda); when the cards are
   taller than the column, WoFit tightens the page, then the cards' text (p1, p2) */
.pdoc .w2-prints>*{flex:none}
.pdoc .sheet.p1 .w2-prints .wo-pc .kv{font-size:8.5pt;padding:4px 8px;gap:1px 6px}
.pdoc .sheet.p1 .w2-prints .wo-pc .h{padding:2px 8px}
.pdoc .sheet.p1 .w2-prints .wo-pc .h b{font-size:11pt}
.pdoc .sheet.p2 .w2-prints .wo-pc .kv{font-size:7.5pt;line-height:1.15}
.pdoc .sheet.p2 .w2-prints .wo-pc .kv>i{font-size:6.5pt}
.pdoc .w2-prints .wo-pc .kv{grid-template-columns:max-content minmax(0,1fr);font-size:9.5pt}
.pdoc .w2-prints .wo-pc .inks>span,.pdoc .w2-prints .wo-pc .w2-th>span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pdoc .w2-prints .wo-pc .kv>*{min-width:0}
.pdoc .w2-way{display:flex;flex-direction:column;gap:1px}
.pdoc .w2-way .w2-file{font-size:8.5pt;color:var(--ink3)}
.pdoc .w2-th{display:flex;flex-direction:column}
.pdoc .w2-th > span{font-weight:700;color:var(--ink)}
.pdoc table.cnt2{width:100%;border-collapse:collapse;font-size:10.5pt}
.pdoc .cnt2 th{font-size:8pt;color:var(--ink3);text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:3px 5px;border-bottom:2px solid var(--ink)}
.pdoc .cnt2 th.sz,.pdoc .cnt2 td.sz{text-align:center;width:.5in}
.pdoc .cnt2 th.tot,.pdoc .cnt2 td.tot{width:.62in;background:#f2f4f7}
.pdoc .cnt2 th.fin,.pdoc .cnt2 td.fin{width:.62in}
.pdoc .cnt2 td{padding:5px;border-bottom:1px solid var(--line);vertical-align:top}
.pdoc .cnt2 td.g .g1{font-size:10.5pt}
.pdoc .cnt2 td.g .g2{font-size:8.5pt;color:var(--ink3);margin-left:20px}
.pdoc .cnt2 td.g .lnote{font-size:8.5pt;margin-left:20px}
.pdoc .cnt2 td.sz b{display:block;font-size:14pt;line-height:1.1}
.pdoc .cnt2 td.sz i{display:block;width:.4in;height:.24in;margin:3px auto 0;border:1.3px dashed #9aa3b2;border-radius:4px}
.pdoc .cnt2 td.sz b.blank{visibility:hidden}
/* a colorway's heading row in the garments (Nov 10, Amanda): its letter and its thread / ink, then its garments */
.pdoc .cnt2 tr.w2-cwh td{padding:7px 5px 3px;border-bottom:1.5px solid var(--ink);font-size:9.5pt;font-weight:700;color:var(--ink)}
.pdoc .cnt2 tr.w2-cwh .w2-cw{margin:0 4px 0 0}
.pdoc .cnt2 .w2-cw{display:inline-block;min-width:16px;padding:0 4px;margin-left:6px;border-radius:4px;background:var(--ink);color:#fff;font-size:8pt;font-weight:800;line-height:15px;text-align:center;vertical-align:1px}
.pdoc .wo-cg{display:grid;grid-template-columns:minmax(0,1fr);border-top:1.5px solid var(--ink)}
.pdoc .wo-cg-h{grid-column:1/-1;padding:6px 3px 2px;border-bottom:1.5px solid var(--ink);font-size:9.5pt;font-weight:700}
.pdoc .wo-cg-h .w2-cw,.pdoc .wo-cl .w2-cw{display:inline-block;min-width:16px;padding:0 4px;margin-right:4px;border-radius:4px;background:var(--ink);color:#fff;font-size:8pt;font-weight:800;line-height:15px;text-align:center}
.pdoc .wo-cl{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;column-gap:6px;align-items:center;padding:3px 2px;border-bottom:1px solid #dde2e8;font-size:9pt;break-inside:avoid}
.pdoc .wo-cl .n{white-space:normal}
.pdoc .wo-cl .n small{color:var(--ink2);font-size:8.5pt}
.pdoc .wo-cl .q{font-weight:800;white-space:nowrap}
.pdoc .wo-cl>i,.pdoc .wo-cg-tot i{display:inline-block;width:26px;height:15px;border:1px dashed #8a94a3;border-radius:3px}
.pdoc .wo-cl .x{grid-column:2/-1;font-size:8pt;color:var(--ink2)}
.pdoc .wo-cg-tot{display:flex;justify-content:flex-end;align-items:center;gap:6px;font-size:9.5pt;padding:4px 2px 0}
.pdoc .cnt2-by{display:flex;gap:28px;font-size:9.5pt;color:var(--ink2);margin-top:6px}
.pdoc .cnt2-by i{display:inline-block;width:1.4in;border-bottom:1px solid var(--ink2);margin-left:6px;vertical-align:-2px}
.pdoc .wo2 h2{margin:12px 0 4px}
.pdoc .wo2 .notes{font-size:10pt;overflow-wrap:anywhere;min-height:.5in}
.pdoc .wo2.f1 .cnt2 td.sz i{height:.18in}
.pdoc .wo2.f2 .w2-hero{min-height:2in}
.pdoc .wo2.f5 .w2-hero{min-height:1.5in}
/* the color change / colorway tag on a close-up: its own name (the shop's .cc-tag is a square letter badge) */
.pdoc .doc-cctag{display:inline-block;width:auto;height:auto;font-size:9.5pt;font-weight:800;letter-spacing:.04em;color:#b3261e;background:#fdecea;border-radius:999px;padding:2px 10px;margin-top:4px}
/* the group's piece count stays on one line beside its name (Oct 31: "2 / pcs" ran into the Amount heading) */
.pdoc .iv2-gh > small{white-space:nowrap;flex:none;margin-left:12px}
/* the work order's job pages (Nov 17 2026, Amanda: "more like this order entry screen… without the pricing"): every
   group as a card, its picture and prints side by side, its garments under their colorways and spots */
.pdoc .wo-job .wj-in{flex:none;transform-origin:0 0}
.pdoc .wj-flags{margin:8px 0 10px}
.pdoc .wj-tag{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:5px;padding:1px 6px;font-size:7.5pt;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--ink2);white-space:nowrap}
.pdoc .wj-tag.big{font-size:8.5pt;padding:3px 8px}
.pdoc .wj-tag.emb{background:#fdecef;border-color:#f3b8c3;color:#b0213c}
.pdoc .wj-tag.hp{background:#fff7e8;border-color:#f1d29b;color:#9a5b00}
.pdoc .wj-tag.sp{background:#eaf4fd;border-color:#a9cdee;color:#1d5f9e}
.pdoc .wj-tag.cs{background:#eefafb;border-color:#9dd8de;color:#0f7f8c}
.pdoc .wj-g{border:1.5px solid var(--line);border-radius:10px;margin-bottom:.14in;overflow:hidden;break-inside:avoid}
.pdoc .wj-h{display:flex;align-items:center;gap:8px;padding:5px 10px;background:#f3f5f8;border-bottom:1px solid var(--line)}
.pdoc .wj-n{flex:none;width:20px;height:20px;border-radius:5px;background:var(--ink);color:#fff;font-weight:800;font-size:10pt;display:grid;place-items:center}
.pdoc .wj-t{flex:1 1 auto;min-width:0;font-size:12pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pdoc .wj-pcs{flex:none;font-size:10.5pt;white-space:nowrap}
.pdoc .wj-b{display:grid;grid-template-columns:1.65in minmax(0,1fr);gap:10px;padding:8px 10px 4px}
.pdoc .wj-b.q{grid-template-columns:1.65in minmax(0,1fr) .7in}
.pdoc .wj-mks{display:grid;gap:5px}
.pdoc .wj-mks.n2,.pdoc .wj-mks.n3,.pdoc .wj-mks.n4{grid-template-columns:1fr 1fr}
.pdoc .wj-mks>div{display:flex;flex-direction:column;align-items:center;background:#f4f5f7;border-radius:8px;padding:4px}
.pdoc .wj-mks img{width:100%;max-height:1.55in;object-fit:contain;mix-blend-mode:multiply}
.pdoc .wj-mks.n2 img,.pdoc .wj-mks.n3 img,.pdoc .wj-mks.n4 img{max-height:.85in}
.pdoc .wj-mks .lg .logo-thumb{flex:none;display:block;position:relative;width:100%;height:1.35in;border-radius:8px;overflow:hidden}
.pdoc .wj-mks span{font-size:7.5pt;color:var(--ink3);text-align:center;margin-top:2px}
.pdoc .wj-none{height:1.4in;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:10pt}
.pdoc .wj-prints{display:flex;flex-direction:column;gap:6px;min-width:0}
.pdoc .wj-prints .wo-pc .kv{font-size:9pt;padding:4px 9px}
.pdoc .wj-prints .wo-pc .h b{font-size:11pt}
.pdoc .wj-qr{display:flex;flex-direction:column;align-items:center;gap:2px}
.pdoc .wj-qr .qr{width:.66in;height:.66in}
.pdoc .wj-qr small{font-size:7pt;color:var(--ink3);font-weight:700}
.pdoc .wj-gn{margin:2px 10px 0;font-size:9pt;color:var(--ink2);white-space:pre-wrap;overflow-wrap:anywhere}
.pdoc .wj-g .cnt2,.pdoc .wj-g .wo-cg{margin:6px 0 0}
.pdoc .wj-g .cnt2 td.g{padding-left:10px}
.pdoc .wj-g .cnt2 th:first-child{padding-left:10px}
.pdoc .wj-g .cnt2 th:last-child,.pdoc .wj-g .cnt2 td:last-child{padding-right:10px}
.pdoc .wj-g .cnt2 tr:last-child td{border-bottom:0}
.pdoc .wj-g .cnt2 tr.w2-cwh td{padding-left:10px;background:#eef1f5;border-bottom:1px solid var(--line)}
.pdoc .cnt2.inl th.sz,.pdoc .cnt2.inl td.sz{width:.72in}
.pdoc .cnt2.inl td{padding:3px 5px;vertical-align:middle}
.pdoc .cnt2.inl td.sz b{display:inline-block;font-size:12pt;vertical-align:middle}
.pdoc .cnt2.inl td.sz i{display:inline-block;width:.32in;height:.2in;margin:0 0 0 4px;vertical-align:middle}
.pdoc .cnt2 tr.wj-spot td,.pdoc .wj-spot.cg{padding:4px 5px 2px 20px;font-size:9pt;font-weight:700;color:var(--ink2);border-bottom:1px solid var(--line)}
.pdoc .wj-spot.cg{grid-column:1/-1}
.pdoc .wj-spot span{display:inline-block;min-width:14px;padding:0 3px;margin-right:6px;border:1px solid var(--ink);border-radius:3px;font-size:7.5pt;text-align:center;line-height:13px}
.pdoc .cnt2 tr.wj-split td{padding:5px 0 3px;border-bottom:0;text-align:center}
.pdoc tr.wj-split span,.pdoc div.wj-split{display:block;border-top:1.5px dashed #f0c27a;line-height:0;margin:4px 10px;font-size:7.5pt;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#b06d00;text-align:center}
.pdoc div.wj-split{grid-column:1/-1;margin:8px 0}
.pdoc .wj-more{padding:3px 10px 5px;font-size:8.5pt;color:var(--ink3);text-align:right}
.pdoc .wj-by{margin:4px 0 0}
.pdoc .wo-job h2{margin:8px 0 4px}
.pdoc .wo-job .notes{font-size:10pt;min-height:.45in;overflow-wrap:anywhere}
/* the work order by logo version (Nov 17 2026, #40405): the logo big enough to read with its card, then its garments by spot */
.pdoc .wo-ver .wv-in{flex:none;transform-origin:0 0}
.pdoc .wv-hero{display:grid;grid-template-columns:3.2in minmax(0,1fr);gap:12px;margin:10px 0 4px}
.pdoc .wv-art{display:flex;flex-direction:column;align-items:center;gap:4px}
.pdoc .wv-art .logo-thumb{display:block;position:relative;width:100%;height:2in;border-radius:10px;overflow:hidden}
.pdoc .wv-art .logo-thumb img{mix-blend-mode:normal}
.pdoc .wv-art>span{font-size:8.5pt;color:var(--ink3)}
.pdoc .wv-th{display:flex;flex-wrap:wrap;gap:2px 14px}
.pdoc .wv-loc{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:10px 0 0;border-bottom:2px solid var(--ink)}
.pdoc .wv-loc b{font-size:13pt;text-transform:uppercase;letter-spacing:.03em}
.pdoc .wv-loc span{font-size:9pt;color:var(--ink3);white-space:nowrap}
.pdoc .wo-cg.wv-g{border-top:0}

/* a DTF transfer row under its garment line (Nov 25 2026) */
.iv2-dtf .iv2-nm { padding-left: 14px; }
.iv2-sz small { font-size: 8px; font-weight: 700; }
`;
