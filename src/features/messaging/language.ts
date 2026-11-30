// Recognizes whether a message is written in English, Spanish or Portuguese — locally, for free.
// It is deliberately conservative: when the words don't clearly point to one language it answers
// null, and the translation service decides (it can also recognize any other language).
// Pure module: safe on the server and in the browser.
import type { Locale } from "@/lib/i18n/config";

// Common words that belong to only one of the three languages. Left out on purpose:
//   • words shared by two of them (de, que, se, no, para, por, casa, todo, dos…);
//   • words that are also common in French or Italian (la, le, les, con, un, una, al, del, son, y, e,
//     da, in, on, come, quando, posso…), so a French or Italian message doesn't look Spanish,
//     Portuguese or English — it stays "unclear" and Claude recognizes it.
const WORDS: Record<Locale, string[]> = {
  en: [
    "the", "and", "is", "are", "was", "were", "you", "your", "to", "of", "it", "it's", "this", "that", "with", "for", "have",
    "has", "will", "can", "could", "would", "should", "please", "thanks", "thank", "hello", "hi", "hey", "what", "when", "where",
    "we", "i", "i'm", "i'll", "my", "be", "not", "at", "if", "don't", "does", "did", "just", "need", "there",
    "here", "they", "our", "from", "but", "see", "know", "good", "morning", "afternoon", "great", "sorry",
    "tomorrow", "today", "time", "clean", "cleaning", "house", "home", "kitchen", "bathroom", "yes", "coming", "arrive",
    "late", "door", "key", "keys", "dog", "who", "how", "why", "about", "after", "before", "also", "only", "very",
  ],
  es: [
    "el", "los", "las", "unos", "unas", "pero", "muy", "más", "gracias",
    "hola", "usted", "ustedes", "yo", "estoy", "estás", "soy", "eres", "hoy", "mañana", "cuando", "dónde",
    "donde", "qué", "cómo", "también", "aquí", "eso", "esto", "hacer", "puede", "puedo", "quiero", "necesito",
    "limpieza", "baño", "baños", "cocina", "llave", "llaves", "perro", "nosotros", "ellos", "hay", "tengo", "tiene",
    "bueno", "buenos", "buenas", "días", "tardes", "noches", "sí", "llegar", "voy", "después",
    "porfavor", "ahora", "hasta", "pues", "entonces", "ya",
  ],
  pt: [
    "os", "um", "uma", "uns", "umas", "das", "na", "nas", "ao", "é", "com",
    "muito", "obrigado", "obrigada", "olá", "oi", "você", "vocês", "eu", "meu", "minha", "estou", "sou", "hoje", "amanhã",
    "onde", "também", "aqui", "isso", "isto", "fazer", "pode", "quero",
    "limpeza", "banheiro", "banheiros", "cozinha", "chave", "chaves", "cachorro", "nós", "eles", "tem", "tenho", "têm",
    "bom", "boa", "noite", "sim", "não", "chegar", "vou", "depois", "agora",
    "até", "então", "já", "lhe", "pra", "pro", "tá", "estão", "foi",
  ],
};

// A word listed for two languages would only add noise: drop it from both.
const SETS: Record<Locale, Set<string>> = (() => {
  const count = new Map<string, number>();
  for (const list of Object.values(WORDS)) for (const w of new Set(list)) count.set(w, (count.get(w) ?? 0) + 1);
  return Object.fromEntries(Object.entries(WORDS).map(([l, list]) => [l, new Set(list.filter((w) => count.get(w) === 1))])) as Record<Locale, Set<string>>;
})();

export type Detection = { lang: Locale | null; words: number };

/** Best guess of the language of `text` among en/es/pt, or null when it isn't clear. */
export function detectLanguage(text: string): Detection {
  const lower = text.toLowerCase().normalize("NFC");
  const tokens = lower.match(/[\p{L}']+/gu) ?? [];
  const words = tokens.length;
  if (!words) return { lang: null, words: 0 };
  const score: Record<Locale, number> = { en: 0, es: 0, pt: 0 };
  for (const tok of tokens) {
    for (const l of ["en", "es", "pt"] as const) if (SETS[l].has(tok)) score[l] += 1;
    // Spelling that only one of the languages uses.
    if (/[ãõç]/.test(tok) || /(nh|lh)/.test(tok)) score.pt += 1;
    if (/ñ/.test(tok) || /ción$|ciones$/.test(tok)) score.es += 1;
  }
  if (/[¿¡]/.test(lower)) score.es += 2;
  const ranked = (Object.entries(score) as [Locale, number][]).sort((a, b) => b[1] - a[1]);
  const [[best, top], [, second]] = ranked;
  const clear = top >= 2 ? top >= second * 2 && top > second : top === 1 && second === 0 && words <= 4;
  return { lang: clear ? best : null, words };
}

/** Language stored on a new message: the local guess, or null when unclear. */
export function messageLang(body: string): string | null {
  return detectLanguage(body).lang;
}

/** Whether a message is worth sending to the translation service for this reader. */
export function needsTranslation(body: string, lang: string | null, reader: string): boolean {
  if (!/\p{L}/u.test(body)) return false; // emoji, numbers, "📷"
  if (lang) return lang !== reader;
  const d = detectLanguage(body);
  if (d.lang) return d.lang !== reader;
  // Unclear (could be another language entirely): only longer texts are worth a translation call.
  return d.words >= 3;
}

/** Display model for one message body in the reader's language. */
export type MessageTranslation = {
  /** Translated text, or null while it is still being prepared. */
  text: string | null;
  /** Language code the message was written in (e.g. "es", "fr"), when known. */
  from: string | null;
};

/** Parses the stored `translations` JSON ({ [locale]: text }, "" = already in that language). */
export function parseTranslations(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}
