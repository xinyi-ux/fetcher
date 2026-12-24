import { getSettings, saveSettings, DEFAULTS, OUTPUT_LANGUAGES, SUGGESTED_MODELS } from './lib/settings.js';

const el = (id) => document.getElementById(id);

const fields = {
  'llm-base': 'llmBaseUrl',
  'llm-model': 'llmModel',
  'llm-key': 'llmKey',
  'output-language': 'outputLanguage',
  'places-key': 'placesKey',
  'list-name': 'mapsListName',
  'max-places': 'maxPlacesPerVideo',
};

function populateLanguages() {
  const select = el('output-language');
  for (const lang of OUTPUT_LANGUAGES) {
    const option = document.createElement('option');
    option.value = lang.code;
    option.textContent = lang.label;
    select.appendChild(option);
  }
}

function populateModels() {
  const list = el('model-options');
  if (!list || list.childElementCount) return;
  for (const id of SUGGESTED_MODELS) {
    const option = document.createElement('option');
    option.value = id;
    list.appendChild(option);
  }
}

function setStatus(message, tone = '') {
  const box = el('status');
  box.textContent = message;
  box.className = `status ${tone}`.trim();
}

/** The model endpoint is user-supplied, so we ask for just that origin at save time. */
async function ensureOriginPermission(baseUrl) {
  let origin;
  try {
    origin = new URL(baseUrl).origin;
  } catch (e) {
    return true; // Let the request itself surface a bad URL.
  }

  const pattern = `${origin}/*`;
  const granted = await chrome.permissions.contains({ origins: [pattern] });
  if (granted) return true;

  try {
    return await chrome.permissions.request({ origins: [pattern] });
  } catch (e) {
    return false;
  }
}

async function load() {
  populateLanguages();
  populateModels();
  const settings = await getSettings();
  el('llm-base').value = settings.llmBaseUrl;
  el('llm-model').value = settings.llmModel;
  el('llm-key').value = settings.llmKey;
  el('output-language').value = settings.outputLanguage || DEFAULTS.outputLanguage;
  el('places-key').value = settings.placesKey;
  el('list-name').value = settings.mapsListName;
  el('max-places').value = settings.maxPlacesPerVideo;
}

async function save() {
  const button = el('save');
  button.disabled = true;

  const patch = {};
  for (const [id, key] of Object.entries(fields)) {
    const input = el(id);
    patch[key] = input.type === 'number' ? Number(input.value) || DEFAULTS[key] : input.value.trim();
  }

  if (!patch.llmBaseUrl) patch.llmBaseUrl = DEFAULTS.llmBaseUrl;
  if (!patch.llmModel) patch.llmModel = DEFAULTS.llmModel;
  if (!patch.maxPlacesPerVideo) patch.maxPlacesPerVideo = DEFAULTS.maxPlacesPerVideo;

  try {
    if (patch.llmKey) {
      const allowed = await ensureOriginPermission(patch.llmBaseUrl);
      if (!allowed) {
        setStatus('Chrome blocked access to that model endpoint, so requests will fail.', 'error');
        return;
      }
    }
    await saveSettings(patch);
    setStatus('Saved.', 'success');
  } catch (err) {
    setStatus(err.message || 'Could not save.', 'error');
  } finally {
    button.disabled = false;
  }
}

el('save').addEventListener('click', save);
load();
