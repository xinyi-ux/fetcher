const KEY = 'library';

function makeId() {
  if (self.crypto && typeof self.crypto.randomUUID === 'function') return self.crypto.randomUUID();
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function listPlaces() {
  const stored = await chrome.storage.local.get(KEY);
  return Array.isArray(stored[KEY]) ? stored[KEY] : [];
}

async function writeAll(items) {
  await chrome.storage.local.set({ [KEY]: items });
  return items;
}

/** Persists the whole library (used by one-off migrations such as category backfill). */
export async function savePlaces(items) {
  return writeAll(Array.isArray(items) ? items : []);
}

/** Two entries are the same venue if they share a place id, or the same name in the same city. */
function sameVenue(a, b) {
  if (a.placeId && b.placeId) return a.placeId === b.placeId;
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
  return norm(a.name) === norm(b.name) && norm(a.city) === norm(b.city);
}

/**
 * Adds new places, skipping ones already in the library.
 * @returns {{items: object[], added: object[], duplicates: number}}
 */
export async function addPlaces(candidates) {
  const existing = await listPlaces();
  const added = [];
  let duplicates = 0;

  for (const candidate of candidates) {
    if (existing.some((e) => sameVenue(e, candidate))) {
      duplicates += 1;
      continue;
    }
    existing.unshift(candidate);
    added.push(candidate);
  }

  await writeAll(existing);
  return { items: existing, added, duplicates };
}

export async function removePlace(id) {
  const existing = await listPlaces();
  return writeAll(existing.filter((p) => p.id !== id));
}

export async function clearPlaces() {
  return writeAll([]);
}

export async function markSavedToMaps(ids, flag = true) {
  const wanted = new Set(ids);
  const existing = await listPlaces();
  for (const p of existing) {
    if (wanted.has(p.id)) p.savedToMaps = flag;
  }
  return writeAll(existing);
}

export function newPlaceId() {
  return makeId();
}

export function toCsv(items) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Name', 'City', 'Address', 'Cuisine', 'Rating', 'Note', 'Google Maps URL', 'Source'];
  const rows = items.map((p) =>
    [
      p.name,
      p.city,
      p.address,
      p.cuisine,
      p.rating ?? '',
      p.note,
      p.mapsUrl,
      p.source?.url || '',
    ]
      .map(esc)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}
