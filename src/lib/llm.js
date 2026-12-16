/**
 * Turns the raw text scraped off a video page into a list of named
 * establishments, using any OpenAI-compatible chat completions endpoint.
 */

import { isLlmConfigured } from './settings.js';

export const SYSTEM_PROMPT = `You extract named food and drink establishments from the captions, titles and transcripts of short-form social videos, so a human can save them to a map.

Return ONLY valid JSON, no markdown fences, no commentary:
{"restaurants":[{"name":"","city":"","area":"","country":"","cuisine":"","dishes":[""],"note":"","confidence":0.0}]}

Rules:
- Include restaurants, cafes, bars, bakeries, dessert shops, food stalls, food courts and markets that have a specific name.
- Exclude: packaged grocery products, grocery chains, recipes, dishes without a venue, generic references ("a great sushi spot"), people, hotels unless the venue itself is named, and anything only mentioned in passing without a name.
- "name": the establishment name exactly as written in the source, in its original script. Never translate or transliterate it.
- "city" / "area" / "country": infer only from evidence in the text (hashtags, location tags, spoken context, currency, language). Use "" when unknown. Never guess a city you cannot support.
- "cuisine": short label, e.g. "ramen", "omakase", "kopitiam", "bakery". Empty if unclear.
- "dishes": specific dishes or items the video praises. Empty array if none.
- "note": one short sentence on why it is worth visiting, in English. Empty if nothing to say.
- "confidence": 0 to 1, how sure you are this is a real, named, visitable establishment the video recommends.
- Deduplicate: one entry per venue even if mentioned repeatedly.
- If nothing qualifies, return {"restaurants":[]}.`;

function buildUserPrompt(payload) {
  const { platform, pageTitle, description, transcript, visibleText, altText } = payload;
  const lines = [
    `Platform: ${platform || 'unknown'}`,
    pageTitle ? `Title: ${pageTitle.slice(0, 300)}` : '',
    description ? `Caption / description:\n${description.slice(0, 4000)}` : '',
    transcript ? `Transcript:\n${transcript.slice(0, 8000)}` : '',
    !transcript && visibleText ? `On-page text:\n${visibleText.slice(0, 3000)}` : '',
    altText ? `Image alt text:\n${altText.slice(0, 1500)}` : '',
  ].filter(Boolean);
  return lines.join('\n\n');
}

/** Pulls a JSON object out of a model reply that may be wrapped in prose or fences. */
export function parseModelJson(text) {
  if (!text) throw new Error('The model returned an empty response.');
  let s = String(text).trim();
  s = s.replace(/^\uFEFF/, '');

  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  try {
    return JSON.parse(s);
  } catch (e) {
    /* fall through to bracket extraction */
  }

  const start = s.search(/[{[]/);
  if (start === -1) throw new Error('The model did not return JSON.');

  const open = s[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < s.length; i += 1) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(s.slice(start, i + 1));
      }
    }
  }
  throw new Error('The model returned malformed JSON.');
}

function normalizeList(parsed) {
  const raw = Array.isArray(parsed) ? parsed : parsed && parsed.restaurants;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r) => r && typeof r.name === 'string' && r.name.trim())
    .map((r) => ({
      name: String(r.name).trim().slice(0, 160),
      city: String(r.city || '').trim().slice(0, 80),
      area: String(r.area || '').trim().slice(0, 80),
      country: String(r.country || '').trim().slice(0, 80),
      cuisine: String(r.cuisine || '').trim().slice(0, 60),
      dishes: Array.isArray(r.dishes) ? r.dishes.slice(0, 6).map((d) => String(d).slice(0, 80)) : [],
      note: String(r.note || '').trim().slice(0, 300),
      confidence: Number.isFinite(Number(r.confidence)) ? Math.max(0, Math.min(1, Number(r.confidence))) : 0.5,
    }));
}

export async function extractRestaurants(payload, settings) {
  if (!isLlmConfigured(settings)) {
    throw new Error('No model API key set. Open Fetcher settings to add one.');
  }

  const base = String(settings.llmBaseUrl || '').replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (settings.llmKey) headers.Authorization = `Bearer ${settings.llmKey}`;

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: settings.llmModel,
      temperature: 0,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(payload) },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    let detail = body.slice(0, 300);
    try {
      const j = JSON.parse(body);
      detail = j.error?.message || j.message || detail;
    } catch (e) {
      /* keep raw text */
    }
    throw new Error(`Model request failed (${res.status}): ${detail}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? '';
  const list = normalizeList(parseModelJson(content));
  const cap = Number(settings.maxPlacesPerVideo) || 15;
  return list.slice(0, cap);
}
