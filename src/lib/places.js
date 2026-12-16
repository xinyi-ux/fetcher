/**
 * Resolves an extracted name to a real Google Maps place.
 * Uses Places API (New) when a key is configured, and degrades to a plain
 * Maps search URL when it isn't.
 */

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.googleMapsUri',
  'places.rating',
  'places.userRatingCount',
  'places.primaryTypeDisplayName',
  'places.location',
  'places.websiteUri',
].join(',');

export function buildQuery(item) {
  return [item.name, item.area, item.city, item.country].filter(Boolean).join(', ');
}

export function searchUrl(item) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(buildQuery(item))}`;
}

export function placeUrl(placeId) {
  return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
}

async function lookup(item, apiKey) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': FIELD_MASK,
    },
    body: JSON.stringify({ textQuery: buildQuery(item), maxResultCount: 1 }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Places lookup failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const place = data.places?.[0];
  if (!place) return null;

  return {
    placeId: place.id || '',
    address: place.formattedAddress || '',
    mapsUrl: place.googleMapsUri || (place.id ? placeUrl(place.id) : searchUrl(item)),
    rating: typeof place.rating === 'number' ? place.rating : null,
    ratingCount: place.userRatingCount || null,
    lat: place.location?.latitude ?? null,
    lng: place.location?.longitude ?? null,
    category: place.primaryTypeDisplayName?.text || '',
    website: place.websiteUri || '',
    verified: true,
  };
}

/**
 * @returns {{resolved: object, warning: string|null}}
 */
export async function resolvePlace(item, settings) {
  const fallback = {
    placeId: '',
    address: '',
    mapsUrl: searchUrl(item),
    rating: null,
    ratingCount: null,
    lat: null,
    lng: null,
    category: '',
    website: '',
    verified: false,
  };

  if (!settings.placesKey) return { resolved: fallback, warning: null };

  try {
    const hit = await lookup(item, settings.placesKey);
    if (!hit) return { resolved: fallback, warning: 'No Google Maps match found.' };
    // Keep the caller's search URL if the API returned nothing usable.
    return { resolved: hit, warning: null };
  } catch (e) {
    return { resolved: fallback, warning: e.message };
  }
}
