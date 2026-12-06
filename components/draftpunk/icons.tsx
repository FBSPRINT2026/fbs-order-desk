/** DraftPunk's line icons (24px grid, drawn with currentColor) */
const P: Record<string, string> = {
  recipes: "M5 4h11l3 3v13H5z M9 9h6 M9 13h6 M9 17h4",
  brews: "M8 3h8v3l-1 2v11a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V8L8 6z M9 12h6",
  tools: "M4 20l7-7 M14 4a4 4 0 0 0-3 6.5L13.5 13A4 4 0 1 0 14 4z",
  equip: "M5 9h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z M4 9h16 M8 5h8l1 4H7z",
  stock: "M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10",
  club: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 11a3 3 0 1 0 0-6 M3 20c0-3 2.5-5 5-5s5 2 5 5 M14 15c3 0 6 1.5 6 5",
  import: "M12 3v12 M7 10l5 5 5-5 M5 21h14",
  save: "M5 4h11l3 3v13H5z M8 4v5h7V4 M8 20v-6h8v6",
  scale: "M12 4v16 M5 8l-3 6h6z M19 8l-3 6h6z M5 8h14",
  brewday: "M12 7v5l3 2 M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  print: "M7 9V4h10v5 M6 18H4v-7h16v7h-2 M7 14h10v6H7z",
  export: "M12 15V3 M7 8l5-5 5 5 M5 21h14",
  copy: "M8 8h12v12H8z M4 16V4h12",
  share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.6 13.5l6.8 4 M15.4 6.5l-6.8 4",
  plus: "M12 5v14 M5 12h14",
  dash: "M4 4h7v9H4z M13 4h7v5h-7z M13 11h7v9h-7z M4 15h7v5H4z",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  brewery: "M5 3h9a1 1 0 0 1 1 1v17H4V4a1 1 0 0 1 1-1z M4 9h11 M12 5v2 M12 12v4 M17 21V11h3v10",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  lock: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  unlock: "M4 11h12v9H4z M13 11V7a3.5 3.5 0 0 1 7 0v2",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  archive: "M4 4h16v4H4z M5 8v12h14V8 M10 12h4",
  calendar: "M5 5h14v15H5z M5 10h14 M9 3v4 M15 3v4",
  flask: "M9 3h6 M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3 M7.5 15h9",
  thermo: "M10 4a2 2 0 1 1 4 0v10a4 4 0 1 1-4 0z M12 9v8",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  logout: "M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10",
  blog: "M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
  medal: "M8 3h8l-2 6h-4z M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M12 12.5l1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.4 2-.3z",
};
export default function Icon({ name }: { name: keyof typeof P | string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(P[name] || "").split(" M").map((d, i) => <path key={i} d={i ? `M${d}` : d} />)}
    </svg>
  );
}
