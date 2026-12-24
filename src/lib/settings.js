export const DEFAULTS = {
  llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  llmModel: 'gemini-2.5-flash',
  llmKey: '',
  placesKey: '',
  mapsListName: '',
  maxPlacesPerVideo: 15,
  outputLanguage: 'auto',
};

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
  return { ...DEFAULTS, ...(settings || {}) };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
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
