import i18n from "i18next";
import type { DomainConfig } from "../config/domain";
import { en } from "./locales/en";

type Terms = DomainConfig["terms"];
// i18next writes into the object it was given, so keep an untouched copy to work from
const original = structuredClone(en);

/** Texts that are not about this workspace's stock, or that name the standard word on purpose. */
const KEEP = /^(landing|templates|auth|settings|onboarding|team\.term)(\.|$)/;
const WORD = /(\b[Aa]n? )?\b(warehouse|resource|allocation|item)(s?)\b/gi;

// "Fulfillment centers" reads "fulfillment centers" inside a sentence, but SKU stays SKU.
const inSentence = (term: string) => term.replace(/\p{L}+/gu, (w) => (/^\p{Lu}{2,}/u.test(w) ? w : w.toLowerCase()));

/** One English text with the standard words swapped for the workspace's own. {{placeholders}} are left alone. */
export function withWords(text: string, terms: Terms): string {
  return text
    .split(/(\{\{[^}]*\}\})/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(WORD, (whole, article: string | undefined, noun: string, plural: string) => {
            const key = (noun.toLowerCase() + plural.toLowerCase()) as keyof Terms;
            const term = terms[key];
            // "Inventory items" still says items, so the short word stays
            if (term.toLowerCase().endsWith(key)) return whole;
            const word = /^\p{Lu}/u.test(noun) ? term : inSentence(term);
            if (!article) return word;
            const a = /^[aeiou]/i.test(term) ? "an " : "a ";
            return (article.startsWith("A") ? a.replace("a", "A") : a) + word;
          })
    )
    .join("");
}

function walk(node: object, terms: Terms, path = ""): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(node).map(([k, v]) => {
      const at = path ? `${path}.${k}` : k;
      if (KEEP.test(at)) return [k, v];
      return [k, typeof v === "string" ? withWords(v, terms) : v && typeof v === "object" && !Array.isArray(v) ? walk(v, terms, at) : v];
    })
  );
}

/**
 * Makes every button, title and message use the workspace's names, so the menu and the pages never disagree.
 * English only: Hindi nouns change the words around them, so Hindi keeps its standard sentences.
 */
export function applyWorkspaceWords(terms: Terms | null) {
  i18n.addResourceBundle("en", "translation", terms ? walk(original, terms) : original, true, true);
}
