/**
 * localStorage adapter for the web build. It mirrors the extension's
 * chrome.storage helpers so the UI and the shared libs keep the same shape,
 * and re-exports the pure helpers those libs already provide.
 */

import { DEFAULTS, normalizeModelId } from '../../src/lib/settings.js';
import { toCsv, newPlaceId } from '../../src/lib/store.js';

export { DEFAULTS, normalizeModelId, toCsv, newPlaceId };

const SETTINGS_KEY = 'fetcher.settings';
const LIBRARY_KEY = 'fetcher.library';
const PENDING_KEY = 'fetcher.pending';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const value = JSON.parse(raw);
    return value === null || value === undefined ? fallback : value;
  } catch (e) {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export async function getSettings() {
  const stored = read(SETTINGS_KEY, {});
  const base = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const merged = { ...DEFAULTS, ...base };
  merged.llmModel = normalizeModelId(merged.llmModel || DEFAULTS.llmModel);
  return merged;
}

export async function saveSettings(patch) {
  const cleanPatch = { ...patch };
  if (typeof cleanPatch.llmModel === 'string') {
    cleanPatch.llmModel = normalizeModelId(cleanPatch.llmModel);
  }
  const next = { ...(await getSettings()), ...cleanPatch };
  write(SETTINGS_KEY, next);
  return next;
}

export async function listPlaces() {
  const stored = read(LIBRARY_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

async function writeAll(items) {
  write(LIBRARY_KEY, items);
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

export async function markSavedToMaps(ids, flag = true) {
  const wanted = new Set(ids);
  const existing = await listPlaces();
  for (const p of existing) {
    if (wanted.has(p.id)) p.savedToMaps = flag;
  }
  return writeAll(existing);
}

/** Remembers which place is waiting for the user to come back from Google Maps. */
export async function getPendingId() {
  const id = read(PENDING_KEY, null);
  return typeof id === 'string' && id ? id : null;
}

export async function setPendingId(id) {
  write(PENDING_KEY, id || null);
}

export async function clearPlaces() {
  return writeAll([]);
}
