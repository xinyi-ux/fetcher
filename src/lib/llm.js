/**
 * Turns the raw text scraped off a video page into a list of named
 * establishments, using any OpenAI-compatible chat completions endpoint.
 */

import { isLlmConfigured, normalizeModelId } from './settings.js';

export const SYSTEM_PROMPT = `You extract named food and drink establishments from the captions, titles and transcripts of short-form social videos, so a human can save them to a map.

The source text may be written in ANY language (English, Chinese, Japanese, Korean, Thai, Vietnamese, Indonesian, Malay, French, Spanish, etc.) or mix languages. Understand it fully in its original language and extract venues the same way regardless of language.

Return ONLY valid JSON, no markdown fences, no commentary:
{"restaurants":[{"name":"","city":"","area":"","country":"","cuisine":"","dishes":[""],"note":"","confidence":0.0}]}

Rules:
- Include restaurants, cafes, bars, bakeries, dessert shops, food stalls, food courts and markets that have a specific name.
- Exclude: packaged grocery products, grocery chains, recipes, dishes without a venue, generic references ("a great sushi spot"), people, hotels unless the venue itself is named, and anything only mentioned in passing without a name.
- "name": the establishment name exactly as written in the source, in its original script. Never translate or transliterate it.
- "city" / "area" / "country": infer only from evidence in the text (hashtags, location tags, spoken context, currency, language). Use "" when unknown. Never guess a city you cannot support.
- "cuisine": short label, e.g. "ramen", "tsukemen", "soup curry", "tonkatsu", "tempura", "udon", "soba", "sushi", "kaiten sushi", "takoyaki", "yakisoba", "yakitori", "yakiniku", "sukiyaki", "shabu-shabu", "okonomiyaki", "teppanyaki", "teishoku", "kaiseki", "izakaya", "tachinomi", "yoshoku", "kissaten", "pad thai", "pad kra pao", "tom yum", "tom kha", "som tam", "khao soi", "boat noodles", "thai fried rice", "thai curry", "moo kata", "satay", "mango sticky rice", "thai tea", "kopitiam", "bakery". Use these canonical English labels when the dish matches; keep the local name in "dishes". Empty if unclear.
- "dishes": specific dishes or items the video praises. Empty array if none.
- "note": one short sentence on why it is worth visiting. Follow the output-language instruction appended below.
- "confidence": 0 to 1, how sure you are this is a real, named, visitable establishment the video recommends.
- Deduplicate: one entry per venue even if mentioned repeatedly.
- Images may be video frames, storyboard contact sheets, screenshots or photos (storefront signs, menus, receipts, location stickers, burned-in captions). Read venue names and any city/cuisine evidence from text visible in the images and apply the same rules. A name only visible in a frame is just as valid as one in the caption. Contact-sheet tiles contain many small frames: inspect every cell.
- If nothing qualifies, return {"restaurants":[]}.`;

/** Maximum images sent in one request (cost/latency guard). */
export const MAX_IMAGES = 6;

const IMAGE_DATA_RE = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i;

/** Accepts data-URL strings or {dataUrl}/{url} objects; drops anything unusable. */
export function normalizeImages(images) {
  if (!Array.isArray(images)) return [];
  return images
    .map((img) => {
      if (typeof img === 'string') return img;
      return img?.dataUrl || img?.url || '';
    })
    .filter((url) => typeof url === 'string' && IMAGE_DATA_RE.test(url))
    .slice(0, MAX_IMAGES);
}

/**
 * Human-readable names for every output code. Shared by directives and the
 * UI's detected-language hint.
 */
export const LANGUAGE_NAMES = {
  en: 'English',
  zh: 'Simplified Chinese (简体中文)',
  ja: 'Japanese (日本語)',
  ko: 'Korean (한국어)',
  th: 'Thai (ไทย)',
  vi: 'Vietnamese (Tiếng Việt)',
  id: 'Indonesian (Bahasa Indonesia)',
  ms: 'Malay (Bahasa Melayu)',
  fr: 'French (Français)',
  es: 'Spanish (Español)',
  it: 'Italian (Italiano)',
  de: 'German (Deutsch)',
};

/**
 * Deterministic language detection for raw source text, so "auto" does not
 * rely on the model guessing. Unicode script ranges give exact answers for
 * Thai / Japanese / Korean / Chinese; Latin-script languages are scored with
 * common words. Returns an OUTPUT_LANGUAGES code or '' when uncertain. The
 * model remains the final arbiter for mixed-language captions.
 */
const LATIN_STOPWORDS = {
  vi: ['và', 'của', 'là', 'không', 'có', 'ngon', 'quán', 'nhà', 'hàng', 'ở', 'một', 'những', 'được', 'ăn', 'uống', 'rất', 'này', 'đó', 'cho', 'với', 'trong', 'phở', 'bún', 'cơm', 'ngon'],
  fr: ['le', 'la', 'les', 'des', 'une', 'un', 'avec', 'est', 'pour', 'dans', 'qui', 'pas', 'sur', 'au', 'aux', 'ce', 'cette', 'ces', 'très', 'bon', 'bonne', 'restaurant', 'bien', 'mais', 'nous', 'vous', 'des'],
  es: ['el', 'la', 'los', 'las', 'una', 'uno', 'unos', 'unas', 'con', 'para', 'por', 'es', 'son', 'y', 'de', 'que', 'en', 'un', 'muy', 'del', 'al', 'como', 'pero', 'más', 'restaurante', 'comida', 'rico', 'rica'],
  id: ['yang', 'dan', 'ini', 'itu', 'untuk', 'dengan', 'ada', 'makan', 'enak', 'di', 'ke', 'dari', 'sangat', 'bisa', 'saja', 'tidak', 'warung', 'nasi', 'goreng', 'pak', 'bu'],
  ms: ['yang', 'dan', 'ini', 'itu', 'untuk', 'dengan', 'ada', 'makan', 'sedap', 'di', 'ke', 'dari', 'sangat', 'boleh', 'tidak', 'kena', 'lah', 'kedai', 'nasi', 'lemak', 'sedap'],
  en: ['the', 'and', 'you', 'with', 'for', 'this', 'that', 'are', 'was', 'we', 'our', 'best', 'food', 'restaurant', 'eat', 'eating', 'here', 'they', 'have', 'has', 'but', 'not', 'its', 'from', 'your', 'delicious'],
  it: ['il', 'lo', 'la', 'i', 'gli', 'un', 'una', 'con', 'per', 'che', 'non', 'è', 'ottimo', 'ristorante', 'molto', 'buono', 'buona', 'abbiamo', 'sono', 'della', 'degli', 'qui'],
  de: ['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'mit', 'für', 'nicht', 'sehr', 'lecker', 'essen', 'restaurant', 'wir', 'hat', 'auch', 'auf', 'im', 'den', 'einem'],
};

export function detectLanguage(input) {
  const text = String(input || '');
  if (!text.trim()) return '';

  // Script-based detection is unambiguous for these writing systems.
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  // Kana is decisive for Japanese even when kanji are present.
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text)) return 'ko';
  if (/[\u3400-\u9FFF\uF900-\uFAFF]/.test(text)) return 'zh';

  // Everything below is Latin script. Vietnamese has unique letters.
  if (!/[A-Za-z\u00C0-\u024F]/.test(text)) return '';
  if (/[ăđơư]/.test(text)) return 'vi';

  const words = text.toLowerCase().match(/[\p{L}]+/gu) || [];
  if (!words.length) return '';
  const tally = new Map();
  for (const [code, list] of Object.entries(LATIN_STOPWORDS)) {
    let score = 0;
    for (const word of words) if (list.includes(word)) score += 1;
    if (score) tally.set(code, score);
  }

  let best = '';
  let bestScore = 0;
  // Insertion order keeps id before ms on a tie (mutually intelligible enough).
  for (const [code, score] of tally) {
    if (score > bestScore) {
      best = code;
      bestScore = score;
    }
  }
  return best;
}

/** Join every scraped text field for language detection. */
export function payloadText(payload) {
  const p = payload || {};
  return [p.pageTitle, p.description, p.transcript, p.visibleText, p.altText]
    .map((value) => String(value || ''))
    .filter(Boolean)
    .join('\n');
}

/**
 * Turns the user's output-language choice into a concrete instruction.
 * @param {string} code standard language code from OUTPUT_LANGUAGES, or 'auto'
 */
export function languageDirective(code) {
  if (!code || code === 'auto') {
    return 'Output language: write the "note" field and, when natural, the "cuisine" label in the SAME language as the source caption or transcript. Keep "name" in its original script.';
  }
  const language = LANGUAGE_NAMES[code] || code;
  return `Output language: write the "note" field and, when natural, the "cuisine" label in ${language}. Never translate or transliterate the "name" field — keep it exactly as in the source.`;
}

/**
 * Auto mode with a deterministic detection hint. The base "same language as
 * source" rule stays authoritative for mixed or ambiguous captions.
 */
export function autoLanguageDirective(detectedCode) {
  const base = languageDirective('auto');
  const name = LANGUAGE_NAMES[detectedCode];
  if (!name) return base;
  return `${base} The dominant language detected in the text is ${name}; prefer ${name} for the note unless the caption is clearly predominantly another language.`;
}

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

/**
 * OpenAI-style user message content: a plain string for text-only payloads,
 * or a multimodal content array when frames/screenshots are attached.
 */
export function buildUserContent(payload) {
  const text = buildUserPrompt(payload);
  const images = normalizeImages(payload?.images);
  if (!images.length) return text;

  const textPart =
    text ||
    'These are video frames or screenshots. Read restaurant names from signs, menus, receipts and on-screen tags.';
  const content = [{ type: 'text', text: textPart }];
  for (const url of images) {
    content.push({ type: 'image_url', image_url: { url } });
  }
  return content;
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
  const model = normalizeModelId(settings.llmModel || '');
  const headers = { 'Content-Type': 'application/json' };
  if (settings.llmKey) headers.Authorization = `Bearer ${settings.llmKey}`;

  // 'auto' (the default) detects the caption language locally and gives the
  // model an explicit hint; an explicit pick always overrides detection.
  const images = normalizeImages(payload.images);
  const configuredLanguage = settings.outputLanguage || 'auto';
  const detectedCode = configuredLanguage === 'auto' ? detectLanguage(payloadText(payload)) : '';
  let directive =
    configuredLanguage === 'auto'
      ? autoLanguageDirective(detectedCode)
      : languageDirective(configuredLanguage);
  // With no readable text at all (screenshots only), the language must come
  // from the lettering visible inside the images.
  if (configuredLanguage === 'auto' && !detectedCode && images.length) {
    directive +=
      ' No caption or transcript text is available: infer the note language from the language of the text visible in the images.';
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: `${SYSTEM_PROMPT}\n\n${directive}` },
        { role: 'user', content: buildUserContent(payload) },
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
    // A 404 NOT_FOUND almost always means the typed model id does not exist
    // (or cannot do generateContent). Point at exact, current ids instead of
    // just dumping the provider's internal error.
    if (res.status === 404 && /not\s*found|not\s*supported|NOT_FOUND/i.test(detail)) {
      const advice = /^gemini-/i.test(model)
        ? 'Open Settings and enter an exact Gemini id, e.g. "gemini-3.5-flash-lite" (cheap, reads photos) or "gemini-3.8-flash" (recommended).'
        : 'Open Settings and check the exact model id against your endpoint provider’s model list.';
      throw new Error(`Model "${model}" was not found or cannot generate content (404). ${advice} Server: ${detail}`);
    }
    throw new Error(`Model request failed (${res.status}): ${detail}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? '';
  const list = normalizeList(parseModelJson(content));
  const cap = Number(settings.maxPlacesPerVideo) || 15;
  return list.slice(0, cap);
}
