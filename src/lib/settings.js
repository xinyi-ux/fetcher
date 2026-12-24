export const DEFAULTS = {
  llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  llmModel: 'gemini-3.8-flash',
  llmKey: '',
  placesKey: '',
  mapsListName: '',
  maxPlacesPerVideo: 15,
  outputLanguage: 'auto',
};

/**
 * Exact model ids offered as autocomplete hints. The field stays free-text on
 * purpose because provider model lists change often; these only prevent
 * typos like "gemini-3.5-lite" (which is not a real id).
 */
export const SUGGESTED_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-2.5-flash',
];

/**
 * Repairs hand-typed Gemini ids that the API rejects with 404 NOT_FOUND.
 * The lite tier's real id always contains "-flash-lite" (e.g.
 * "gemini-3.5-lite" -> "gemini-3.5-flash-lite"). Also strips a pasted
 * "models/" prefix. Non-Gemini ids are returned unchanged.
 */
export function normalizeModelId(model) {
  let id = String(model || '').trim();
  if (!id) return id;
  id = id.replace(/^models\//i, '');
  id = id.replace(/^(gemini-\d+(?:\.\d+)?)-lite$/i, '$1-flash-lite');
  return id;
}

/**
 * Standard BCP-47-ish codes shared by both UIs. 'auto' means Fetcher detects
 * the caption language itself (script + wording) and matches it. Labels are
 * shown in their own language on purpose.
 */
export const OUTPUT_LANGUAGES = [
  { code: 'auto', label: 'Auto-detect from the video (recommended)' },
  { code: 'en', label: 'English' },
  { code: 'zh', label: '中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'th', label: 'ไทย' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'ms', label: 'Bahasa Melayu' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'it', label: 'Italiano' },
  { code: 'de', label: 'Deutsch' },
];

export function languageLabel(code) {
  const hit = OUTPUT_LANGUAGES.find((l) => l.code === code);
  return hit ? hit.label : OUTPUT_LANGUAGES[0].label;
}

export async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  const merged = { ...DEFAULTS, ...(settings || {}) };
  merged.llmModel = normalizeModelId(merged.llmModel || DEFAULTS.llmModel);
  return merged;
}

export async function saveSettings(patch) {
  const current = await getSettings();
  const cleanPatch = { ...patch };
  if (typeof cleanPatch.llmModel === 'string') {
    cleanPatch.llmModel = normalizeModelId(cleanPatch.llmModel);
  }
  const next = { ...current, ...cleanPatch };
  await chrome.storage.local.set({ settings: next });
  return next;
}

function isLocalEndpoint(baseUrl) {
  try {
    const host = new URL(baseUrl).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch (e) {
    return false;
  }
}

export function requiresApiKey(settings) {
  return !isLocalEndpoint(settings.llmBaseUrl);
}

export function isLlmConfigured(settings) {
  if (!settings.llmBaseUrl || !settings.llmModel) return false;
  return Boolean(settings.llmKey) || !requiresApiKey(settings);
}
