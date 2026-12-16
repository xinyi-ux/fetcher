export const DEFAULTS = {
  llmBaseUrl: 'https://api.openai.com/v1',
  llmModel: 'gpt-4o-mini',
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

export async function hasLlmKey() {
  const s = await getSettings();
  return Boolean(s.llmKey && s.llmModel && s.llmBaseUrl);
}
