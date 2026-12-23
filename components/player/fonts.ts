import { Barlow, Barlow_Condensed } from "next/font/google";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--pj-body", display: "swap" });
const title = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--pj-title", display: "swap" });

/** Même famille que l'affiche PadelXP */
export const playerFonts = `${body.variable} ${title.variable}`;
