// Address autocomplete & validation. Uses the Mapbox Geocoding API when MAPBOX_TOKEN is set;
// otherwise the address form still works with manual entry and format validation.

export type AddressSuggestion = {
  label: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  lat: number;
  lng: number;
};

export function geocodingAvailable() {
  return !!process.env.MAPBOX_TOKEN;
}

type MapboxFeature = {
  place_name: string;
  text: string;
  address?: string;
  center: [number, number];
  context?: { id: string; text: string; short_code?: string }[];
};

export async function suggestAddresses(q: string, country = "us"): Promise<AddressSuggestion[]> {
  const token = process.env.MAPBOX_TOKEN;
  if (!token || q.trim().length < 4) return [];
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json` +
    `?autocomplete=true&types=address&limit=5&country=${encodeURIComponent(country.toLowerCase())}&access_token=${token}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return [];
  const json = (await res.json()) as { features?: MapboxFeature[] };
  return (json.features ?? []).map((f) => {
    const ctx = (prefix: string) => f.context?.find((c) => c.id.startsWith(prefix));
    const region = ctx("region.");
    return {
      label: f.place_name,
      street: [f.address, f.text].filter(Boolean).join(" "),
      city: ctx("place.")?.text ?? ctx("locality.")?.text ?? "",
      state: region?.short_code?.split("-")[1] ?? region?.text ?? "",
      zip: ctx("postcode.")?.text ?? "",
      country: (ctx("country.")?.short_code ?? country).toUpperCase(),
      lat: f.center[1],
      lng: f.center[0],
    };
  });
}

/** Map coordinates for a full address (Mapbox), or null when no provider is configured / no match. */
export async function geocodeAddress(address: string, country = "us"): Promise<{ lat: number; lng: number } | null> {
  const token = process.env.MAPBOX_TOKEN;
  if (!token) return null;
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(address)}.json` +
    `?types=address&limit=1&country=${encodeURIComponent(country.toLowerCase())}&access_token=${token}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: MapboxFeature[] };
    const f = json.features?.[0];
    return f ? { lat: f.center[1], lng: f.center[0] } : null;
  } catch {
    return null;
  }
}

export function mapsLink(a: { street: string; unit?: string | null; city: string; state: string; zip: string }) {
  const q = [a.street, a.city, a.state, a.zip].join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function formatAddress(a: {
  street: string;
  unit?: string | null;
  city: string;
  state: string;
  zip: string;
  country?: string | null;
}) {
  const line1 = a.unit ? `${a.street}, ${a.unit}` : a.street;
  return `${line1}, ${a.city}, ${a.state} ${a.zip}`;
}
