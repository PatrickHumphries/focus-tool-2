/** Shared colours for the bedroom. Ramps are ordered dark -> light. */
export const P = {
  ink: "#1a1226",
  wall: ["#271f3d", "#2f2549", "#372b53", "#3e315c", "#453764", "#4b3c6a"],
  wallSpeck: ["#3a2e56", "#514272"],
  sideWall: ["#211a34", "#2a2140", "#30264a"],
  ceiling: "#1f1830",
  trim: { dark: "#3b2014", mid: "#6a3a24", light: "#8e5432", pale: "#b0703f" },
  floor: {
    seam: "#45220f",
    planks: ["#6f3a22", "#7a4128", "#82472c", "#74402a", "#8a4c2f"],
    grain: "#5e3019",
    hi: "#a2603a",
  },
  windowWood: { outline: "#2a160e", dark: "#4f2d1a", mid: "#7a4a2c", light: "#a46a3e", pale: "#c88a52" },
  blinds: { shadow: "#3d2416", dark: "#6c4228", mid: "#9a6438", light: "#c48a52" },
  foliage: ["#16291b", "#24472a", "#3a6b30", "#5a913a", "#86b84a", "#b2d860"],
  terracotta: ["#4a2116", "#7c3a24", "#a8543a", "#c87650"],
  rope: ["#6a5440", "#b09474"],
  chair: { outline: "#171222", dark: "#4a3d6a", mid: "#67598e", light: "#8a7cb4", pale: "#b0a2d6" },
  metal: { dark: "#2a2433", mid: "#4a4458", light: "#6d6680" },
  sheet: { outline: "#3e3352", dark: "#9a8ab4", mid: "#c2b4d6", light: "#ddd2ea", pale: "#f2ecf6" },
  pillow: { outline: "#4a3d5c", dark: "#b2a2c4", mid: "#d6cae2", light: "#ebe3f1", pale: "#faf6fb" },
  bedWood: { outline: "#24120c", dark: "#4a2617", mid: "#6e3a22", light: "#94542f", pale: "#b4703f" },
  rug: { outline: "#1f1833", border: "#4c3d70", line: "#d9a877", field: "#3f3462", pattern: "#4b3e72", fieldLight: "#56487e" },
  bulbOn: { glass: "#ffe7a8", core: "#fffbe8", cap: "#3a2a20" },
  bulbOff: { glass: "#6e6056", core: "#857466", cap: "#3a2a20" },
  wire: "#1d1418",
  books: ["#7a3b3b", "#3b5a7a", "#c08a4a", "#5a7a4a", "#8a5a8a", "#d8c8a8", "#4a3a6a", "#b05a3a", "#2f4f5f", "#9a7a3a"],
} as const;

export type Ramp = { outline: string; dark: string; mid: string; light: string; pale: string };
