// Original 24-unit stroke icons.
const paths = {
  wallet: "M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8M21 12h-6v4h6Z",
  chart: "M2 17l7-7 4 4 8-9m-6 0h6v6M3 21h18",
  train:
    "M5 15V6Q5 3 12 3t7 3v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M12 4v7m-4 3h1m6 0h1M9 18l-4 4m10-4 4 4M7 21h10",
  track: "M8 2 4 22M16 2l4 20M6 5h12M5 9h14M4 14h16M2 20h20",
  route:
    "M7 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM22 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM7 5h10a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h10",
  mill: "M3 21V4h4l1 9 6-5v5l7-5v13ZM7 17h1m4 0h1m4 0h1",
  bank: "M2 9 12 3l10 6ZM3 21h18M5 18h14M6 12v5m6-5v5m6-5v5",
  firms: "M3 21V9h8v12m0-16 9-2v18M2 21h20M6 13h1m-1 4h1m8-9h1m-1 4h1m-1 4h1",
  calendar:
    "M3 6h18v15H3ZM3 10h18M7 3v5m10-5v5M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",
  menu: "M3 6h18M3 12h18M3 18h18",
  save: "M4 3h13l4 4v14H3V3ZM8 3v6h8V3M7 21v-8h10v8",
  layers: "M2 8 12 3l10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  home: "M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  close: "M6 6l12 12M6 18 18 6",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  mountain: "M1 20 10 4l9 16ZM14 10l3-4 6 14h-4M6 12l3 1 2-3 3 2",
  flag: "M5 22V3m0 1q4-3 8 0t7 0v10q-3 3-7 0t-8 0",
  pause: "M8 5h2v14H8zM14 5h2v14h-2z",
  play: "M7 4v16l12-8z",
  gear: "M4 6h6m4 0h6M4 12h11m4 0h1M4 18h1m4 0h11M10 4h4v4h-4zM15 10h4v4h-4zM5 16h4v4H5z",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9q0-3 3-3t3 3q0 2-3 4v1m0 3v.3",
  bell: "M4 18q2-3 2-8a6 6 0 0 1 12 0q0 5 2 8ZM10 21h4M12 2v2",
  check: "M4 12l5 5L20 6",
};
export const icon = (name) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
