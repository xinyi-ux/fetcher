import { detectLanguage, extractRestaurants, payloadText } from '../src/lib/llm.js';
import { resolvePlace, searchUrl } from '../src/lib/places.js';
import { DEFAULTS, OUTPUT_LANGUAGES, SUGGESTED_MODELS, isLlmConfigured, languageLabel, requiresApiKey } from '../src/lib/settings.js';
import {
  addPlaces,
  clearPlaces,
  getPendingId,
  getSettings,
  listPlaces,
  markSavedToMaps,
  newPlaceId,
  removePlace,
  savePlaces,
  saveSettings,
  setPendingId,
  toCsv,
} from './lib/storage.js';
import { buildPayload, fetchLinkText, hasReadableText, parseInput } from './lib/capture.js';
import { toKml } from './lib/export.js';
import { MAX_IMAGE_COUNT, fileToScaledDataUrl, imageFiles } from '../src/lib/images.js';
import { CATEGORIES, REGION_GROUPS, categoryLabel, classifyPlace, effectiveCategory, effectiveRegion, searchPlaces } from '../src/lib/search.js';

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
let categoryFilter = 'all';
let regionFilter = 'all';
let attachedImages = [];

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

function renderCategoryChips(counts) {
  const box = el('category-chips');
  if (!box) return;
  box.textContent = '';
  el('category-filter')?.classList.toggle('hidden', places.length === 0);

  const makeChip = (id, label, count) => {
    const chip = node('button', `chip${categoryFilter === id ? ' active' : ''}`, `${label} ${count}`);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(categoryFilter === id));
    chip.addEventListener('click', () => {
      categoryFilter = categoryFilter === id ? 'all' : id;
      render();
    });
    box.appendChild(chip);
  };

  makeChip('all', 'All', places.length);
  for (const category of CATEGORIES) {
    const count = counts.get(category.id);
    if (count) makeChip(category.id, category.label, count);
  }
}

// Regions that cannot be resolved to a known city/country get this chip id.
const UNKNOWN_REGION = 'unknown';

function regionOf(place) {
  const region = effectiveRegion(place);
  return { id: region.id || UNKNOWN_REGION, label: region.label || 'Unknown' };
}

function renderRegionChips(counts) {
  const box = el('region-chips');
  if (!box) return;
  box.textContent = '';
  el('region-filter')?.classList.toggle('hidden', places.length === 0);

  const makeChip = (id, label, count) => {
    const chip = node('button', `chip${regionFilter === id ? ' active' : ''}`, `${label} ${count}`);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(regionFilter === id));
    chip.addEventListener('click', () => {
      regionFilter = regionFilter === id ? 'all' : id;
      render();
    });
    box.appendChild(chip);
  };

  makeChip('all', 'All regions', places.length);
  // Known cities/countries keep the canonical group order; raw regions follow.
  for (const group of REGION_GROUPS) {
    const entry = counts.get(group.id);
    if (entry) makeChip(group.id, entry.label, entry.count);
  }
  const rawIds = [...counts.keys()]
    .filter((id) => id.startsWith('raw:'))
    .sort((a, b) => counts.get(a).label.localeCompare(counts.get(b).label));
  for (const id of rawIds) {
    const entry = counts.get(id);
    makeChip(id, entry.label, entry.count);
  }
  if (counts.has(UNKNOWN_REGION)) {
    makeChip(UNKNOWN_REGION, counts.get(UNKNOWN_REGION).label, counts.get(UNKNOWN_REGION).count);
  }
}

function render() {
  const list = el('list');
  list.textContent = '';

  const has = places.length > 0;
  const query = searchQuery.trim();
  let visible = searchPlaces(places, query);

  // Category + region chips are AND filters on top of the text search.
  const categoryCounts = new Map();
  const regionCounts = new Map();
  for (const place of places) {
    const id = effectiveCategory(place);
    if (id) categoryCounts.set(id, (categoryCounts.get(id) || 0) + 1);
    const region = regionOf(place);
    const entry = regionCounts.get(region.id) || { label: region.label, count: 0 };
    entry.count += 1;
    regionCounts.set(region.id, entry);
  }
  if (categoryFilter !== 'all' && !categoryCounts.has(categoryFilter)) categoryFilter = 'all';
  if (categoryFilter !== 'all') {
    visible = visible.filter((place) => effectiveCategory(place) === categoryFilter);
  }
  if (regionFilter !== 'all' && !regionCounts.has(regionFilter)) regionFilter = 'all';
  if (regionFilter !== 'all') {
    visible = visible.filter((place) => regionOf(place).id === regionFilter);
  }

  renderCategoryChips(categoryCounts);
  renderRegionChips(regionCounts);

  const filtering = Boolean(query) || categoryFilter !== 'all' || regionFilter !== 'all';
  const searching = Boolean(query);

  el('empty').classList.toggle('hidden', has);
  el('no-results').classList.toggle('hidden', !(has && filtering && visible.length === 0));
  el('count').textContent = filtering ? `${visible.length}/${places.length}` : String(places.length);
  el('export').disabled = !has;
  el('export-maps').disabled = !has;
  el('save-to-maps').disabled = !has;
  el('clear').disabled = !has;

  const meta = el('search-meta');
  if (searching) {
    meta.classList.remove('hidden');
    meta.textContent = visible.length
      ? `${visible.length} match${visible.length === 1 ? '' : 'es'} for “${query}”`
      : '';
  } else if (categoryFilter !== 'all' || regionFilter !== 'all') {
    const parts = [];
    if (regionFilter !== 'all') parts.push(regionCounts.get(regionFilter)?.label || 'Region');
    if (categoryFilter !== 'all') parts.push(categoryLabel(categoryFilter));
    meta.classList.remove('hidden');
    meta.textContent = `${visible.length} in ${parts.join(' · ')}`;
  } else {
    meta.classList.add('hidden');
    meta.textContent = '';
  }
  el('search-clear').classList.toggle('hidden', !searching);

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
    const metaLine = node('div', 'item-meta');
    const catId = effectiveCategory(place);
    if (catId) metaLine.appendChild(node('span', 'cat-tag', categoryLabel(catId)));
    metaLine.appendChild(document.createTextNode(metaBits || place.address || 'Location not confirmed'));
    main.appendChild(metaLine);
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
  // One-time backfill: libraries created before canonical categories existed.
  let migrated = false;
  for (const place of places) {
    if (!place.category) {
      const { primary } = classifyPlace(place);
      if (primary) {
        place.category = primary;
        migrated = true;
      }
    }
  }
  if (migrated) await savePlaces(places);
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

function populateModelOptions() {
  const list = el('model-options');
  if (!list || list.childElementCount) return;
  for (const id of SUGGESTED_MODELS) {
    const option = document.createElement('option');
    option.value = id;
    list.appendChild(option);
  }
}

async function openSettings(open = true) {
  const panel = el('settings');
  panel.classList.toggle('hidden', !open);
  el('toggle-settings').setAttribute('aria-expanded', String(open));
  if (!open) return;

  setSettingsStatus('');
  populateLanguageOptions();
  populateModelOptions();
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

/* Attached screenshots / photos (vision input) */

function renderImagePreviews() {
  const box = el('image-preview');
  if (!box) return;
  box.textContent = '';
  box.hidden = attachedImages.length === 0;

  attachedImages.forEach((dataUrl, index) => {
    const thumb = node('div', 'thumb');
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = `Attached frame ${index + 1}`;
    const remove = node('button', 'thumb-remove', '×');
    remove.type = 'button';
    remove.title = 'Remove image';
    remove.setAttribute('aria-label', `Remove image ${index + 1}`);
    remove.addEventListener('click', () => {
      attachedImages.splice(index, 1);
      renderImagePreviews();
    });
    thumb.append(img, remove);
    box.appendChild(thumb);
  });

  const addBtn = el('add-images');
  if (addBtn) addBtn.disabled = attachedImages.length >= MAX_IMAGE_COUNT;
}

async function addImageFiles(fileList) {
  const files = imageFiles(fileList);
  if (!files.length) return;
  const room = MAX_IMAGE_COUNT - attachedImages.length;
  if (room <= 0) {
    setStatus(`Up to ${MAX_IMAGE_COUNT} images per run — remove one to add another.`, 'error');
    return;
  }
  const picked = files.slice(0, room);
  if (files.length > room) {
    setStatus(`Only the first ${room} image${room === 1 ? '' : 's'} were added (max ${MAX_IMAGE_COUNT}).`, 'info');
  }
  for (const file of picked) {
    try {
      const dataUrl = await fileToScaledDataUrl(file);
      attachedImages.push(dataUrl);
    } catch (err) {
      setStatus(err.message || 'Could not read one of the images.', 'error');
    }
  }
  renderImagePreviews();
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
  const hasImages = attachedImages.length > 0;

  if (parsed.kind === 'empty' && !hasImages) {
    setStatus('Paste a link, the caption text, or add a screenshot first.', 'error');
    return;
  }
  if (parsed.kind === 'link-unsupported' && parsed.text.length < 20 && !hasImages) {
    setStatus('That link is not a Reel, post or YouTube video. Paste the caption text or add a screenshot instead.', 'error');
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
    let source;
    if (parsed.kind === 'empty') {
      // Images-only run: no link or caption text at all.
      source = { payload: { platform: 'screenshots' }, sourceUrl: '' };
    } else if (parsed.kind === 'link-unsupported') {
      source = { payload: buildPayload({ userText: parsed.text }), sourceUrl: '' };
    } else {
      source = await readSource(parsed);
    }
    if (hasImages) source.payload.images = attachedImages;

    const autoLang = (settings.outputLanguage || 'auto') === 'auto';
    const detected = autoLang ? detectLanguage(payloadText(source.payload)) : '';
    const imageNote = hasImages ? ` Reading ${attachedImages.length} image${attachedImages.length === 1 ? '' : 's'}…` : '';
    setStatus(
      detected
        ? `Detected ${languageLabel(detected)} — asking the model which places are named.${imageNote}`
        : `Asking the model which places are named.${imageNote}`
    );
    const found = await extractRestaurants(source.payload, settings);

    // The frames were consumed by a successful call; clear them so a retry
    // does not silently send the same images twice.
    attachedImages = [];
    renderImagePreviews();

    if (!found.length) {
      if (hasImages) {
        setStatus('No named restaurants found in those images. Try a clearer, closer frame of the sign or menu.', 'info');
      } else if (parsed.kind === 'link') {
        setStatus(
          'No named restaurants found. Instagram often hides the caption — paste the caption text above and try again.',
          'info'
        );
      } else {
        setStatus('No named restaurants found in that text.', 'info');
      }
      return;
    }

    const warnings = [];
    const records = [];
    for (let i = 0; i < found.length; i += 1) {
      const item = found[i];
      setStatus(`Matching place ${i + 1} of ${found.length}…`);
      const { resolved, warning } = await resolvePlace(item, settings);
      if (warning) warnings.push(`${item.name}: ${warning}`);
      const record = {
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
      };
      // Deterministic canonical category from the video text + Maps category,
      // so every venue is grouped even when the model's cuisine label varies.
      record.category = classifyPlace(record).primary;
      records.push(record);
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
  categoryFilter = 'all';
  regionFilter = 'all';
  el('search-input').value = '';
  render();
  setStatus('Library cleared.', 'info');
});
el('input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) runFetch();
});

/* Image picker / paste / drag-and-drop */

el('add-images').addEventListener('click', () => el('image-files').click());
el('image-files').addEventListener('change', async (event) => {
  await addImageFiles(event.target.files);
  event.target.value = '';
});

document.addEventListener('paste', (event) => {
  const files = imageFiles(event.clipboardData?.files);
  if (files.length) {
    event.preventDefault();
    addImageFiles(files);
  }
});

const inputBox = el('input');
['dragenter', 'dragover'].forEach((type) =>
  inputBox.addEventListener(type, (event) => {
    event.preventDefault();
    inputBox.classList.add('drag-over');
  })
);
['dragleave', 'drop'].forEach((type) =>
  inputBox.addEventListener(type, (event) => {
    event.preventDefault();
    inputBox.classList.remove('drag-over');
  })
);
inputBox.addEventListener('drop', (event) => {
  const files = imageFiles(event.dataTransfer?.files);
  if (files.length) addImageFiles(files);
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
