import { detectPlatform } from './lib/platform.js';
import { listPlaces, removePlace, clearPlaces, savePlaces, toCsv } from './lib/store.js';
import { getSettings, isLlmConfigured } from './lib/settings.js';
import { categoryLabel, classifyPlace, effectiveCategory } from './lib/search.js';
import { MAX_IMAGE_COUNT, fileToScaledDataUrl, imageFiles } from './lib/images.js';

const el = (id) => document.getElementById(id);
const node = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

let activeTab = null;
let places = [];
let hasPlacesKey = false;
let attachedImages = [];

function setStatus(message, tone = 'info') {
  const box = el('status');
  box.textContent = message || '';
  box.className = `status ${tone}`;
}

function iconButton(href, title, pathData) {
  const a = document.createElement('a');
  a.className = 'icon-btn';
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

const EXTERNAL_PATH =
  'M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3zM5 5h6v2H7v10h10v-4h2v6H5V5z';

function render() {
  const list = el('list');
  list.textContent = '';

  const has = places.length > 0;
  el('empty').classList.toggle('hidden', has);
  el('count').textContent = String(places.length);
  el('export').disabled = !has;
  el('clear').disabled = !has;
  el('save-maps').disabled = !has;

  for (const place of places) {
    const li = node('li', 'item');

    const main = node('div', 'item-main');
    const nameRow = node('div', 'item-name');
    nameRow.appendChild(document.createTextNode(place.name));
    if (place.savedToMaps) nameRow.appendChild(node('span', 'badge', 'SAVED'));

    const ratingText =
      typeof place.rating === 'number' ? `${place.rating.toFixed(1)}★` : '';
    const metaBits = [place.cuisine, place.city || place.area, ratingText]
      .filter(Boolean)
      .join(' · ');
    const meta = node('div', 'item-meta');
    const catId = effectiveCategory(place);
    if (catId) meta.appendChild(node('span', 'cat-tag', categoryLabel(catId)));
    meta.appendChild(document.createTextNode(metaBits || place.address || 'Location not confirmed'));

    main.append(nameRow, meta);
    if (place.note) main.appendChild(node('div', 'item-note', place.note));

    const actions = node('div', 'item-actions');
    actions.appendChild(iconButton(place.mapsUrl, 'Open in Google Maps', EXTERNAL_PATH));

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
  // Backfill canonical categories for records saved before this feature.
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

async function initContext() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;
  const context = el('page-context');
  const fetchBtn = el('fetch');

  const platform = activeTab ? detectPlatform(activeTab.url || '') : null;

  if (platform) {
    context.textContent = `${platform.label} detected — ready to read its caption and transcript.`;
    context.classList.add('supported');
    fetchBtn.disabled = false;
  } else {
    context.textContent =
      'Open an Instagram Reel or a YouTube video in this tab. Then hit fetch.';
    context.classList.remove('supported');
    fetchBtn.disabled = true;
  }

  const settings = await getSettings();
  hasPlacesKey = Boolean(settings.placesKey);

  if (!isLlmConfigured(settings)) {
    fetchBtn.disabled = true;
    setStatus('Add a model API key in settings before fetching.', 'error');
  }
}

async function runFetch() {
  if (!activeTab) return;
  const button = el('fetch');
  button.disabled = true;
  button.textContent = 'Reading the video…';
  setStatus('Extracting caption and transcript…', 'info');

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'FETCH',
      tabId: activeTab.id,
      url: activeTab.url,
    });

    if (!response?.ok) {
      if (response?.error === 'NO_LLM_KEY') {
        setStatus('Add a model API key in settings before fetching.', 'error');
        return;
      }
      throw new Error(response?.error || 'Unknown error');
    }

    const { found, added, duplicates, warnings } = response.data;
    await refresh();

    if (!found) {
      setStatus('No named restaurants found in this video.', 'info');
    } else if (!added.length) {
      setStatus(`Found ${found}, all already in your library.`, 'info');
    } else {
      const dup = duplicates ? `, ${duplicates} already saved` : '';
      setStatus(`Added ${added.length} place${added.length === 1 ? '' : 's'}${dup}.`, 'success');
    }
    if (warnings?.length) {
      setStatus(`${el('status').textContent} ${warnings[0]}`, 'error');
    }
  } catch (err) {
    setStatus(err.message || 'Something went wrong.', 'error');
  } finally {
    button.textContent = 'Fetch restaurants from this page';
    button.disabled = false;
  }
}

function renderImagePreviews() {
  const box = el('image-preview');
  if (!box) return;
  box.textContent = '';
  box.hidden = attachedImages.length === 0;

  attachedImages.forEach((dataUrl, index) => {
    const thumb = node('div', 'thumb');
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = `Attached image ${index + 1}`;
    const remove = node('button', 'thumb-remove', '×');
    remove.type = 'button';
    remove.title = 'Remove image';
    remove.addEventListener('click', () => {
      attachedImages.splice(index, 1);
      renderImagePreviews();
    });
    thumb.append(img, remove);
    box.appendChild(thumb);
  });

  el('fetch-images').disabled = attachedImages.length === 0;
  el('add-images').disabled = attachedImages.length >= MAX_IMAGE_COUNT;
}

async function addImageFiles(fileList) {
  const files = imageFiles(fileList);
  if (!files.length) return;
  const room = MAX_IMAGE_COUNT - attachedImages.length;
  if (room <= 0) {
    setStatus(`Up to ${MAX_IMAGE_COUNT} images per run.`, 'error');
    return;
  }
  for (const file of files.slice(0, room)) {
    try {
      attachedImages.push(await fileToScaledDataUrl(file));
    } catch (err) {
      setStatus(err.message || 'Could not read one of the images.', 'error');
    }
  }
  renderImagePreviews();
}

async function runFetchImages() {
  if (!attachedImages.length) return;
  const button = el('fetch-images');
  button.disabled = true;
  button.textContent = 'Reading images…';
  setStatus('Sending images to the vision model…', 'info');

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'FETCH_IMAGES',
      images: attachedImages,
      text: '',
    });

    if (!response?.ok) {
      if (response?.error === 'NO_LLM_KEY') {
        setStatus('Add a model API key in settings before fetching.', 'error');
        return;
      }
      throw new Error(response?.error || 'Unknown error');
    }

    const { found, added, duplicates, warnings } = response.data;
    attachedImages = [];
    renderImagePreviews();
    await refresh();

    if (!found) {
      setStatus('No named restaurants found in those images. Try a clearer frame of the sign or menu.', 'info');
    } else if (!added.length) {
      setStatus(`Found ${found}, all already in your library.`, 'info');
    } else {
      const dup = duplicates ? `, ${duplicates} already saved` : '';
      setStatus(`Added ${added.length} place${added.length === 1 ? '' : 's'}${dup}.`, 'success');
    }
    if (warnings?.length) {
      setStatus(`${el('status').textContent} ${warnings[0]}`, 'error');
    }
  } catch (err) {
    setStatus(err.message || 'Something went wrong.', 'error');
  } finally {
    button.textContent = 'Identify attached images';
    button.disabled = attachedImages.length === 0;
  }
}

async function saveToMaps() {
  const button = el('save-maps');
  button.disabled = true;
  button.textContent = 'Saving…';
  setStatus('Driving Google Maps in a tab — leave it alone for a moment.', 'info');

  try {
    const response = await chrome.runtime.sendMessage({ type: 'SAVE_TO_MAPS', ids: [] });
    if (!response?.ok) throw new Error(response?.error || 'Unknown error');

    const { saved, manual } = response.data;
    await refresh();

    if (saved.length && !manual.length) {
      setStatus(`Saved ${saved.length} place${saved.length === 1 ? '' : 's'} to Google Maps.`, 'success');
    } else if (saved.length && manual.length) {
      setStatus(
        `Saved ${saved.length}. ${manual.length} need a manual click — one is open for you.`,
        'info'
      );
    } else if (!hasPlacesKey) {
      setStatus(
        'Without a Places API key Maps opens search results, so saving needs a click. Add a key to automate it.',
        'info'
      );
    } else {
      setStatus(
        'Google Maps changed its save panel, so the places are open in a tab — click Save on each.',
        'error'
      );
    }
  } catch (err) {
    setStatus(err.message || 'Could not save to Google Maps.', 'error');
  } finally {
    button.textContent = 'Save to Google Maps';
    button.disabled = false;
  }
}

function exportCsv() {
  if (!places.length) return;
  const blob = new Blob([toCsv(places)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fetcher-places-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

el('fetch').addEventListener('click', runFetch);
el('add-images').addEventListener('click', () => el('image-files').click());
el('image-files').addEventListener('change', async (event) => {
  await addImageFiles(event.target.files);
  event.target.value = '';
});
el('fetch-images').addEventListener('click', runFetchImages);
el('save-maps').addEventListener('click', saveToMaps);
el('export').addEventListener('click', exportCsv);
el('open-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
el('clear').addEventListener('click', async () => {
  if (!confirm('Remove every saved place from Fetcher? Google Maps lists are untouched.')) return;
  places = await clearPlaces();
  render();
  setStatus('Library cleared.', 'info');
});

refresh();
initContext();
