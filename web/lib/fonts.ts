import { Inter, JetBrains_Mono, Playfair_Display, Rubik, Unbounded } from "next/font/google";

export const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin", "cyrillic"], weight: ["500", "600", "700"] });
export const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"] });
export const jbmono = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin", "cyrillic"], weight: ["500"] });
// шрифты карточки: без preload — грузятся, только когда карта реально рисуется
export const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin", "cyrillic"], weight: ["600", "800"], preload: false });
export const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin", "cyrillic"], weight: ["600", "700"], preload: false });

/** Реальные имена семейств для canvas ctx.font. */
export const CARD_FONT_FAMILY = {
  unbounded: { family: unbounded.style.fontFamily, weight: 800 },
  rubik: { family: rubik.style.fontFamily, weight: 700 },
  inter: { family: inter.style.fontFamily, weight: 700 },
  mono: { family: jbmono.style.fontFamily, weight: 500 },
  serif: { family: playfair.style.fontFamily, weight: 700 },
} as const;

export const FONT_VARS = `${rubik.variable} ${inter.variable} ${jbmono.variable} ${unbounded.variable} ${playfair.variable}`;
