// Letters a learner may type in a plain form (no special key at hand): German `ä` → `ae`, Spanish `á` → `a`. Pure, so
// the content plugin and scripts/check-content.ts use the same table as the app (lib/lang.ts `answers.folds`).

export const LETTER_FOLDS: Record<string, Record<string, string>> = {
  de: { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' },
  // ñ is a letter of its own (año, ano), so it is not folded; the accents and the diaeresis are.
  es: { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' },
}

// Articles that mark noun gender (lib/lang.ts `articles`), here so that the content plugin can split «der Bahnhof» in a
// reading glossary (lib/content/reading.ts) with the same list as the app.
export const NOUN_ARTICLES: Record<string, string[]> = {
  de: ['der', 'die', 'das'],
  es: ['el', 'la'],
}
