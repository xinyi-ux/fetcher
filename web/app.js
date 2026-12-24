import { extractRestaurants } from '../src/lib/llm.js';
import { resolvePlace, searchUrl } from '../src/lib/places.js';
import { DEFAULTS, OUTPUT_LANGUAGES, isLlmConfigured, requiresApiKey } from '../src/lib/settings.js';
import {
  addPlaces,
  clearPlaces,
  getPendingId,
  getSettings,
  listPlaces,
  markSavedToMaps,
  newPlaceId,
  removePlace,
  saveSettings,
  setPendingId,
  toCsv,
} from './lib/storage.js';
import { buildPayload, fetchLinkText, hasReadableText, parseInput } from './lib/capture.js';
import { toKml } from './lib/export.js';
import { searchPlaces } from '../src/lib/search.js';

const el = (id) => document.getElementById(id);
const node = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const EXTERNAL_PATH = 'M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3zM5 5h6v2H7v10h10v-4h2v6H5V5z';
let places = [];
let pendingId = null;
let searchQuery = '';

function setStatus(message, tone = 'info') {
  const box = el('status');
  box.textContent = message || '';
  box.className = `status ${tone}`;
}

function setSettingsStatus(message, tone = 'info') {
  const box = el('settings-status');
  box.textContent = message || '';
  box.className = `status ${tone}`;
}

function iconLink(href, title, pathData) {
  const a = node('a', 'icon-btn');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  a.title = title;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', pathData);
  svg.appendChild(path);
  a.appendChild(svg);
  return a;
}

function render() {
  const list = el('list');
  list.textContent = '';

  const has = places.length > 0;
  const query = searchQuery.trim();
  const visible = searchPlaces(places, query);
  const filtering = Boolean(query);

  el('empty').classList.toggle('hidden', has);
  el('no-results').classList.toggle('hidden', !(has && filtering && visible.length === 0));
  el('count').textContent = filtering ? `${visible.length}/${places.length}` : String(places.length);
  el('export').disabled = !has;
  el('export-maps').disabled = !has;
  el('save-to-maps').disabled = !has;
  el('clear').disabled = !has;

  const meta = el('search-meta');
  if (filtering) {
    meta.classList.remove('hidden');
    meta.textContent = visible.length
      ? `${visible.length} match${visible.length === 1 ? '' : 'es'} for “${query}”`
      : '';
  } else {
    meta.classList.add('hidden');
    meta.textContent = '';
  }
  el('search-clear').classList.toggle('hidden', !filtering);

  const pending = places.find((p) => p.id === pendingId) || null;
  if (!pending) pendingId = null;
  el('pending-bar').classList.toggle('hidden', !pending);
  el('pending-name').textContent = pending ? pending.name : '';
  document.body.classList.toggle('with-bar', Boolean(pending));

  for (const place of visible) {
    const li = node('li', 'item');

    const main = node('div', 'item-main');
    const nameRow = node('div', 'item-name');
    nameRow.appendChild(document.createTextNode(place.name));
    if (place.savedToMaps) nameRow.appendChild(node('span', 'badge', 'SAVED'));
    main.appendChild(nameRow);

    const ratingText = typeof place.rating === 'number' ? `${place.rating.toFixed(1)}★` : '';
    const typeLabel = place.mapsCategory && place.mapsCategory !== place.cuisine ? place.mapsCategory : '';
    const metaBits = [place.cuisine, typeLabel, place.city || place.area, ratingText]
      .filter(Boolean)
      .join(' · ');
    main.appendChild(node('div', 'item-meta', metaBits || place.address || 'Location not confirmed'));
    if (place.note) main.appendChild(node('div', 'item-note', place.note));

    const actions = node('div', 'item-actions');
    actions.appendChild(iconLink(place.mapsUrl, 'Open in Google Maps', EXTERNAL_PATH));

    const remove = node('button', 'icon-btn danger', '×');
    remove.type = 'button';
    remove.title = 'Remove';
    remove.addEventListener('click', async () => {
      places = await removePlace(place.id);
      render();
      setStatus(`Removed ${place.name}.`, 'info');
    });
    actions.appendChild(remove);

    li.append(main, actions);
    list.appendChild(li);
  }
}

async function refresh() {
  places = await listPlaces();
  render();
}

function download(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function exportCsv() {
  if (!places.length) return;
  download(toCsv(places), `fetcher-places-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
}

function exportForMaps() {
  if (!places.length) return;
  const kml = toKml(places, {
    title: `Fetcher ${new Date().toISOString().slice(0, 10)}`,
    description: `${places.length} place${places.length === 1 ? '' : 's'} saved from Reels and videos.`,
  });
  download(kml, `fetcher-maps-${new Date().toISOString().slice(0, 10)}.kml`, 'application/vnd.google-earth.kml+xml');
  setStatus('Downloaded the list. Import it at mymaps.google.com on a computer (Create a new map → Import).', 'success');
}

/* Saving into the Google Maps app, one place at a time */

function openInMaps(place) {
  // A universal link hands over to the Maps app; on a phone the page stays put.
  window.location.href = place.mapsUrl;
}

async function startSaving() {
  const next = places.find((p) => !p.savedToMaps);
  if (!next) {
    setStatus('Every place is already marked as saved.', 'info');
    return;
  }
  pendingId = next.id;
  await setPendingId(next.id);
  render();
  setStatus(`Opening ${next.name}. Tap Save in Google Maps, then come back here.`, 'info');
  openInMaps(next);
}

async function confirmSaved(place) {
  try {
    await markSavedToMaps([place.id]);
  } catch (err) {
    setStatus(err.message || 'Could not update the list.', 'error');
    return;
  }

  place.savedToMaps = true;
  const next = places.find((p) => !p.savedToMaps);
  pendingId = next ? next.id : null;
  await setPendingId(pendingId);
  render();

  if (!next) {
    setStatus('Done — every place is marked as saved.', 'success');
    return;
  }
  setStatus(`Saved ${place.name}. Opening ${next.name}…`, 'success');
  openInMaps(next);
}

/* Settings */

function populateLanguageOptions() {
  const select = el('output-language');
  if (select.options.length) return;
  for (const lang of OUTPUT_LANGUAGES) {
    const option = document.createElement('option');
    option.value = lang.code;
    option.textContent = lang.label;
    select.appendChild(option);
  }
}

async function openSettings(open = true) {
  const panel = el('settings');
  panel.classList.toggle('hidden', !open);
  el('toggle-settings').setAttribute('aria-expanded', String(open));
  if (!open) return;

  setSettingsStatus('');
  populateLanguageOptions();
  const settings = await getSettings();
  el('llm-key').value = settings.llmKey || '';
  el('llm-model').value = settings.llmModel || '';
  el('llm-base').value = settings.llmBaseUrl || '';
  el('output-language').value = settings.outputLanguage || DEFAULTS.outputLanguage;
  el('places-key').value = settings.placesKey || '';
}

async function saveSettingsForm() {
  const button = el('save-settings');
  button.disabled = true;

  const patch = {
    llmKey: el('llm-key').value.trim(),
    llmModel: el('llm-model').value.trim() || DEFAULTS.llmModel,
    llmBaseUrl: (el('llm-base').value.trim() || DEFAULTS.llmBaseUrl).replace(/\/+$/, ''),
    outputLanguage: el('output-language').value || DEFAULTS.outputLanguage,
    placesKey: el('places-key').value.trim(),
  };

  try {
    if (requiresApiKey(patch) && !patch.llmKey) {
      setSettingsStatus('This endpoint needs an API key. Add one, or point the base URL at a local model.', 'error');
      return;
    }
    await saveSettings(patch);
    setSettingsStatus('Saved.', 'success');
  } catch (err) {
    setSettingsStatus(err.message || 'Could not save settings.', 'error');
  } finally {
    button.disabled = false;
  }
}

/* Fetch */

/** Builds the model payload from a link, falling back to any pasted caption. */
async function readSource(parsed) {
  if (parsed.kind === 'text') {
    return { payload: buildPayload({ userText: parsed.text }), sourceUrl: '' };
  }

  setStatus('Opening the link through the reader…');
  try {
    const page = await fetchLinkText(parsed.url);
    const payload = buildPayload({
      platform: parsed.platform,
      url: parsed.url,
      userText: parsed.text,
      title: page.title,
      body: page.body,
    });
    if (!hasReadableText(payload)) throw new Error('the reader returned no text');
    return { payload, sourceUrl: parsed.url };
  } catch (err) {
    if (!parsed.text) {
      throw new Error(`Could not read that link (${err.message}). Paste the caption text above instead.`);
    }
    // The pasted caption is enough on its own.
    return { payload: buildPayload({ platform: parsed.platform, url: parsed.url, userText: parsed.text }), sourceUrl: parsed.url };
  }
}

async function runFetch() {
  const parsed = parseInput(el('input').value);

  if (parsed.kind === 'empty') {
    setStatus('Paste a link or the caption text first.', 'error');
    return;
  }
  if (parsed.kind === 'link-unsupported' && parsed.text.length < 20) {
    setStatus('That link is not a Reel, post or YouTube video. Paste the caption text instead.', 'error');
    return;
  }

  const settings = await getSettings();
  if (!isLlmConfigured(settings)) {
    await openSettings(true);
    el('llm-key').focus();
    setStatus('Add a model API key first — the free Gemini key works.', 'error');
    return;
  }

  const button = el('fetch');
  button.disabled = true;
  button.textContent = 'Working…';

  try {
    const source =
      parsed.kind === 'link-unsupported'
        ? { payload: buildPayload({ userText: parsed.text }), sourceUrl: '' }
        : await readSource(parsed);

    setStatus('Asking the model which places are named…');
    const found = await extractRestaurants(source.payload, settings);

    if (!found.length) {
      setStatus(
        parsed.kind === 'link'
          ? 'No named restaurants found. Instagram often hides the caption — paste the caption text above and try again.'
          : 'No named restaurants found in that text.',
        'info'
      );
      return;
    }

    const warnings = [];
    const records = [];
    for (let i = 0; i < found.length; i += 1) {
      const item = found[i];
      setStatus(`Matching place ${i + 1} of ${found.length}…`);
      const { resolved, warning } = await resolvePlace(item, settings);
      if (warning) warnings.push(`${item.name}: ${warning}`);
      records.push({
        id: newPlaceId(),
        name: item.name,
        city: item.city,
        area: item.area,
        country: item.country,
        address: resolved.address,
        cuisine: item.cuisine || resolved.category,
        mapsCategory: resolved.category || '',
        dishes: item.dishes,
        note: item.note,
        confidence: item.confidence,
        placeId: resolved.placeId,
        mapsUrl: resolved.mapsUrl || searchUrl(item),
        rating: resolved.rating,
        ratingCount: resolved.ratingCount,
        website: resolved.website,
        verified: resolved.verified,
        savedToMaps: false,
        createdAt: new Date().toISOString(),
        source: {
          url: source.sourceUrl,
          platform: source.payload.platform,
          title: source.payload.pageTitle,
        },
      });
    }

    const { added, duplicates } = await addPlaces(records);
    await refresh();

    if (!added.length) {
      setStatus(`Found ${found.length}, all already in your library.`, 'info');
    } else {
      const dup = duplicates ? `, ${duplicates} already saved` : '';
      setStatus(`Added ${added.length} place${added.length === 1 ? '' : 's'}${dup}.`, 'success');
    }
    if (warnings.length) setStatus(`${el('status').textContent} ${warnings[0]}`, 'error');
  } catch (err) {
    setStatus(err.message || 'Something went wrong.', 'error');
  } finally {
    button.textContent = 'Find restaurants';
    button.disabled = false;
  }
}

/* Wiring */

el('fetch').addEventListener('click', runFetch);
el('toggle-settings').addEventListener('click', () =>
  openSettings(el('settings').classList.contains('hidden'))
);
el('save-settings').addEventListener('click', saveSettingsForm);
el('export').addEventListener('click', exportCsv);
el('export-maps').addEventListener('click', exportForMaps);
el('save-to-maps').addEventListener('click', startSaving);
el('search-input').addEventListener('input', (event) => {
  searchQuery = event.target.value;
  render();
});
el('search-clear').addEventListener('click', () => {
  searchQuery = '';
  el('search-input').value = '';
  render();
  el('search-input').focus();
});
el('confirm-saved').addEventListener('click', () => {
  const place = places.find((p) => p.id === pendingId);
  if (place) confirmSaved(place);
});
el('clear').addEventListener('click', async () => {
  if (!confirm('Remove every place from Fetcher? Google Maps lists are untouched.')) return;
  places = await clearPlaces();
  searchQuery = '';
  el('search-input').value = '';
  render();
  setStatus('Library cleared.', 'info');
});
el('input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) runFetch();
});

async function init() {
  pendingId = await getPendingId();
  await refresh();
  const settings = await getSettings();
  if (!isLlmConfigured(settings)) {
    await openSettings(true);
    setStatus('Add a model API key to start — a free Gemini key works.', 'info');
  }
}

init();
