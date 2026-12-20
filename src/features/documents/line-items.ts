import { z } from "zod";

const itemSchema = z.object({
  kind: z.enum(["SERVICE", "ADDON", "CUSTOM"]).default("CUSTOM"),
  description: z.string().trim().min(1, "validation.itemDescription").max(300),
  quantity: z.number().positive("validation.positive").max(10000),
  unitPriceCents: z.number().int().min(-100_000_000).max(100_000_000),
});

export type ParsedItem = z.infer<typeof itemSchema>;

/** Parses the JSON line-item list submitted by quote/invoice forms. */
export function parseItems(raw: FormDataEntryValue | null): { ok: true; items: ParsedItem[] } | { ok: false; error: string } {
  try {
    const arr = JSON.parse(String(raw || "[]"));
    // At most 200 lines: a quote or invoice never needs more, and it bounds the rows one request creates.
    if (!Array.isArray(arr)) return { ok: false, error: "validation.items" };
    if (arr.length > 200) return { ok: false, error: "validation.tooManyItems" };
    const items: ParsedItem[] = [];
    for (const it of arr) {
      const r = itemSchema.safeParse(it);
      if (!r.success) return { ok: false, error: r.error.issues[0]?.message.startsWith("validation.") ? r.error.issues[0].message : "validation.items" };
      items.push(r.data);
    }
    if (!items.length) return { ok: false, error: "validation.items" };
    // Database integers stop at about 2.1 billion cents.
    if (items.reduce((s, i) => s + Math.abs(i.quantity * i.unitPriceCents), 0) > 1_000_000_000) return { ok: false, error: "validation.items" };
    return { ok: true, items };
  } catch {
    return { ok: false, error: "validation.items" };
  }
}
