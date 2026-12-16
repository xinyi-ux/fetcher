export const DEFAULTS = {
  llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  llmModel: 'gemini-2.5-flash',
  llmKey: '',
  placesKey: '',
  mapsListName: '',
  maxPlacesPerVideo: 15,
};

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
