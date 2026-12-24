import { getSettings, isLlmConfigured } from './lib/settings.js';
import { extractRestaurants } from './lib/llm.js';
import { resolvePlace, searchUrl } from './lib/places.js';
import { addPlaces, listPlaces, markSavedToMaps, newPlaceId } from './lib/store.js';
import { detectPlatform } from './lib/platform.js';
import { classifyPlace } from './lib/search.js';
import { scrapePageInPage, scrapeYouTubeInPage } from './lib/page-scrape.js';

const MAX_BATCH = 15;

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

async function fetchTranscript(captionsUrl) {
  if (!captionsUrl) return '';
  try {
    const res = await fetch(captionsUrl);
    if (!res.ok) return '';
    const xml = await res.text();
    const chunks = [];
    for (const match of xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)) {
      chunks.push(decodeEntities(match[1]).replace(/\s+/g, ' ').trim());
    }
    return chunks.join(' ').slice(0, 12000);
  } catch (e) {
    return '';
  }
}

async function scrapeTab(tabId, platform) {
  const [dom] = await chrome.scripting.executeScript({
    target: { tabId },
    func: scrapePageInPage,
  });

  let extra = {};
  if (platform === 'youtube') {
    try {
      const [yt] = await chrome.scripting.executeScript({
        target: { tabId },
        func: scrapeYouTubeInPage,
        world: 'MAIN',
      });
      extra = yt?.result || {};
    } catch (e) {
      extra = {};
    }
  }

  const domResult = dom?.result || {};
  const transcript = platform === 'youtube' ? await fetchTranscript(extra.captionsUrl) : '';

  return {
    platform,
    pageTitle: extra.title || domResult.ogTitle || domResult.pageTitle || '',
    description: extra.description || domResult.ogDescription || '',
    transcript,
    visibleText: domResult.visibleText || '',
    altText: domResult.altText || '',
    url: domResult.url || '',
  };
}

async function handleFetch(tabId, url) {
  const platform = detectPlatform(url);
  if (!platform) {
    throw new Error('Open an Instagram Reel or a YouTube video, then try again.');
  }

  const settings = await getSettings();
  if (!isLlmConfigured(settings)) {
    throw new Error('NO_LLM_KEY');
  }

  const payload = await scrapeTab(tabId, platform.id);
  if (!payload.description && !payload.transcript && !payload.visibleText) {
    throw new Error('Could not read any text from this page. Try scrolling so the caption loads.');
  }

  const extracted = await extractRestaurants(payload, settings);

  const warnings = [];
  const records = [];
  for (const item of extracted) {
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
        url,
        platform: platform.id,
        title: payload.pageTitle,
      },
    };
    record.category = classifyPlace(record).primary;
    records.push(record);
  }

  const { added, duplicates } = await addPlaces(records);
  return {
    found: extracted.length,
    added,
    duplicates,
    warnings,
    source: { url, platform: platform.id, title: payload.pageTitle },
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Waits for a navigation to finish. A tab that already reads "complete" from the
 * previous page would otherwise let us act on stale content, so we require
 * either an observed loading state or a short settling floor.
 */
async function waitForTabComplete(tabId, timeoutMs = 20000) {
  const started = Date.now();
  let sawLoading = false;
  while (Date.now() - started < timeoutMs) {
    let tab;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch (e) {
      return false;
    }
    if (tab.status === 'loading') sawLoading = true;
    if (tab.status === 'complete' && (sawLoading || Date.now() - started > 1500)) return true;
    await sleep(300);
  }
  return false;
}

async function askSaverTab(tabId, listName) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      const reply = await chrome.tabs.sendMessage(tabId, {
        type: 'FETCHER_SAVE_PLACE',
        listName,
      });
      if (reply) return reply;
    } catch (e) {
      /* content script not ready yet */
    }
    await sleep(800);
  }
  return { ok: false, reason: 'The Maps page did not respond.' };
}

function placeBrief(place) {
  return { id: place.id, name: place.name };
}

async function handleSaveToMaps(ids) {
  const settings = await getSettings();
  const all = await listPlaces();
  const wanted = ids && ids.length ? all.filter((p) => ids.includes(p.id)) : all;
  const batch = wanted.slice(0, MAX_BATCH);

  if (!batch.length) return { results: [], saved: [], manual: [] };

  const results = [];
  const saved = [];
  const manual = [];
  let tabId = null;

  try {
    // Background tab on purpose: focusing a new tab would dismiss the popup and
    // cut the progress report short.
    const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
    tabId = tab.id;

    for (const place of batch) {
      await chrome.tabs.update(tabId, { url: place.mapsUrl });
      const ready = await waitForTabComplete(tabId);

      let landedOn = '';
      try {
        landedOn = (await chrome.tabs.get(tabId)).url || '';
      } catch (e) {
        landedOn = '';
      }

      if (!ready) {
        manual.push({ ...placeBrief(place), url: landedOn || place.mapsUrl, reason: 'The page never finished loading.' });
        continue;
      }

      // The saver decides from the page itself whether a Save control exists,
      // which is more reliable than guessing from the URL shape.
      await sleep(900);
      const reply = await askSaverTab(tabId, settings.mapsListName);
      results.push({ id: place.id, name: place.name, ...reply });
      if (reply.ok) saved.push(place.id);
      else manual.push({ ...placeBrief(place), url: landedOn || place.mapsUrl, reason: reply.reason });

      await sleep(500);
    }
  } finally {
    if (tabId !== null) {
      if (manual.length) {
        // Leave the user on the first place that still needs a click.
        try {
          await chrome.tabs.update(tabId, { url: manual[0].url, active: true });
        } catch (e) {
          /* tab already gone */
        }
      } else {
        try {
          await chrome.tabs.remove(tabId);
        } catch (e) {
          /* tab already gone */
        }
      }
    }
  }

  if (saved.length) await markSavedToMaps(saved, true);
  return { results, saved, manual };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const reply = (promise) => {
    promise
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  };

  switch (message?.type) {
    case 'FETCH':
      return reply(handleFetch(message.tabId, message.url));
    case 'SAVE_TO_MAPS':
      return reply(handleSaveToMaps(message.ids || []));
    default:
      return false;
  }
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  const current = await getSettings();
  await chrome.storage.local.set({ settings: current });
});
