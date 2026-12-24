/**
 * Craving search over the local library.
 *
 * The same restaurant is described with different words depending on the
 * video's language and on Google Maps' own category: a user searching
 * "猪排" must find a place tagged "tonkatsu", "とんかつ" or "pork cutlet".
 *
 * Two levels:
 * - SYNONYM_GROUPS are precise concepts. Searching one alias (e.g. "sukiyaki")
 *   only returns that concept, not sibling hotpot styles.
 * - UMBRELLA_GROUPS are generic words ("noodle", "sushi", "hotpot", "chicken",
 *   "cafe") that should span several related precise concepts.
 *
 * Matching is substring based so partial typing ("猪排店", "katsu") works.
 */

/** Each inner array is one precise concept; every member is an alias. */
export const SYNONYM_GROUPS = [
  ['猪排', '炸猪排', '猪扒', 'pork cutlet', 'tonkatsu', 'katsu', 'とんかつ', 'トンカツ', 'とんカツ', 'カツ', 'かつ'],
  ['拉面', '拉麵', 'ramen', 'ラーメン', 'らーめん'],
  ['沾面', '蘸面', 'つけ麺', 'つけめん', 'tsukemen'],
  ['乌冬', '烏冬', 'うどん', 'udon'],
  ['荞麦', '蕎麦', '蕎麥', 'そば', 'soba'],
  ['寿司', '鮨', 'sushi', 'すし', 'スシ'],
  ['回转寿司', '回転寿司', '回転鮨', 'kaiten sushi', 'kaiten', 'conveyor belt sushi', 'conveyor-belt sushi', 'belt sushi'],
  ['刺身', 'sashimi', 'さしみ', '刺身盛り'],
  ['烧肉', '焼肉', '烤肉', 'yakiniku', '焼き肉', 'barbecue', 'bbq', 'バーベキュー'],
  ['火锅', '火鍋', 'hotpot', 'hot pot'],
  ['寿喜烧', '壽喜燒', 'すき焼き', 'すきやき', 'sukiyaki'],
  ['涮涮锅', 'しゃぶしゃぶ', 'shabu-shabu', 'shabu'],
  ['咖喱', '咖哩', 'curry', 'カレー'],
  ['汤咖喱', '汤咖哩', '湯咖喱', '湯咖哩', 'スープカレー', 'soup curry'],
  ['天妇罗', '天ぷら', 'tempura'],
  ['饺子', '餃子', '小笼包', '小籠包', 'gyoza', 'dumpling', 'dumplings', 'xiaolongbao'],
  ['炸鸡', '炸雞', '唐扬', '唐揚げ', 'karaage', 'fried chicken'],
  ['烤鸡肉串', '烤雞肉串', '焼き鳥', '焼鳥', 'やきとり', 'yakitori', 'grilled chicken skewers', 'chicken skewers'],
  ['鸡肉', '雞肉', '鸡', '雞', 'chicken', 'poultry'],
  ['牛肉', 'beef', '牛'],
  ['猪肉', '豬肉', 'pork'],
  ['汉堡', '漢堡', 'burger', 'burgers', 'ハンバーガー'],
  ['披萨', '披薩', 'pizza', 'pizzas', 'ピザ'],
  ['咖啡', '珈琲', 'coffee', 'cafe', 'café', 'カフェ'],
  ['喫茶店', 'きっさてん', 'kissaten'],
  ['奶茶', '珍珠奶茶', 'bubble tea', 'boba', 'milk tea', 'タピオカ', 'tapioca'],
  ['抹茶', 'matcha'],
  ['甜品', '甜点', '甜點', 'dessert', 'desserts', 'sweets', 'デザート', 'スイーツ', 'cake', 'cakes', '蛋糕', 'ケーキ', 'ice cream', '冰淇淋', '雪糕', 'gelato', 'アイス'],
  ['松饼', '鬆餅', 'pancake', 'pancakes', 'hotcake', 'hotcakes', 'パンケーキ'],
  ['华夫', '窩夫', 'waffle', 'waffles', 'ワッフル'],
  ['三明治', 'sandwich', 'sandwiches', 'サンドイッチ'],
  ['沙拉', '沙律', 'salad', 'サラダ'],
  ['面包', '麵包', 'bakery', 'bread', 'パン'],
  ['海鲜', '海鮮', 'seafood', 'fish', '鱼', '魚', 'シーフード'],
  ['汤', '湯', 'soup', 'soups'],
  ['鸡蛋', '雞蛋', '蛋', 'egg', 'eggs', 'tamago', '玉子'],
  ['米饭', '米飯', '饭', '飯', 'rice', 'rice bowl', 'donburi', '丼', '蓋飯', '盖饭', '丼飯'],
  ['点心', '點心', '饮茶', '飲茶', 'dim sum'],
  ['早餐', 'breakfast', 'brunch', 'lunch', '早午餐', '午餐', '午饭', '晚餐', 'dinner'],
  // NOTE: no bare katakana "バー" — it is a substring of ハンバーグ (hamburg).
  ['居酒屋', 'izakaya', '酒馆', '酒館', 'bar', 'pub'],
  ['立饮', '立ち飲み', '立ち呑み', 'たちのみ', 'tachinomi', 'tachinomiya', 'standing bar', 'stand-up bar'],
  ['定食', '定食屋', '食堂', 'ていしょく', 'teishoku', 'teishokuya', 'set meal', 'set meals', 'diner', 'daily set'],
  ['怀石', '懷石', '懐石', '会席', '會席', 'かいせき', 'kaiseki', 'kaiseki ryori'],
  ['铁板烧', '鐵板燒', '鉄板焼き', '鉄板焼', 'てっぱんやき', 'teppanyaki'],
  ['大阪烧', '大阪燒', 'お好み焼き', 'お好み焼', 'おこのみやき', 'okonomiyaki', 'savory pancake'],
  ['洋食', 'ようしょく', 'yoshoku', 'japanese western', 'western japanese', 'hayashi rice', 'ハヤシライス', 'hamburg steak', 'ハンバーグ', 'omurice', 'オムライス', 'omelette rice'],
  // Common food-travel cities, so an English query finds a record stored in
  // Chinese/Japanese characters.
  ['tokyo', '东京', '東京', 'とうきょう'],
  ['osaka', '大阪', 'おおさか'],
  ['kyoto', '京都', 'きょうと'],
  ['singapore', '新加坡', 'シンガポール'],
  ['hong kong', 'hongkong', '香港', 'ホンコン'],
  ['taipei', '台北', '臺北', 'タイペイ'],
  ['seoul', '首尔', '首爾', 'ソウル'],
  ['bangkok', '曼谷', 'バンコク'],
  ['kuala lumpur', 'kl', '吉隆坡', 'クアラルンプール'],
  ['shanghai', '上海', 'シャンハイ'],
  ['beijing', '北京', 'ペキン'],
];

/**
 * Generic umbrella words. `terms` activate the broad match; `aliases` are the
 * union of the precise concepts the generic word should cover.
 */
export const UMBRELLA_GROUPS = [
  {
    terms: ['noodle', 'noodles', 'noodle soup', '面', '面条', '麵條', '麺'],
    aliases: SYNONYM_GROUPS.filter((g) =>
      ['ramen', 'tsukemen', 'udon', 'soba'].some((id) => g.includes(id))
    ).flat(),
  },
  {
    terms: ['sushi'],
    aliases: SYNONYM_GROUPS.filter((g) => g.includes('sushi') || g.includes('kaiten')).flat(),
  },
  {
    terms: ['hotpot', 'hot pot', '火锅', '火鍋'],
    aliases: SYNONYM_GROUPS.filter((g) =>
      ['hotpot', 'sukiyaki', 'shabu'].some((id) => g.includes(id))
    ).flat(),
  },
  {
    terms: ['chicken', '鸡肉', '雞肉', '鸡', '雞'],
    aliases: SYNONYM_GROUPS.filter((g) =>
      ['chicken', 'yakitori', 'fried chicken'].some((id) => g.includes(id))
    ).flat(),
  },
  {
    // Generic ingredient spans its specific preparations: "pork" finds tonkatsu.
    terms: ['pork', '猪肉', '豬肉', '豚肉'],
    aliases: SYNONYM_GROUPS.filter((g) => g.includes('pork') || g.includes('tonkatsu')).flat(),
  },
  {
    terms: ['coffee', 'cafe', 'café', '咖啡', '珈琲'],
    aliases: SYNONYM_GROUPS.filter((g) => g.includes('coffee') || g.includes('kissaten')).flat(),
  },
];

function normalize(value) {
  return String(value === null || value === undefined ? '' : value)
    // Fold diacritics so "Yōshoku" and "yoshoku", "café" and "cafe" match.
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** All searchable text of one record, including Google's own category label. */
export function placeHaystack(place) {
  const p = place || {};
  return normalize(
    [
      p.name,
      p.cuisine,
      p.mapsCategory,
      p.category,
      Array.isArray(p.dishes) ? p.dishes.join(' ') : '',
      p.note,
      p.city,
      p.area,
      p.country,
      p.address,
      p.website,
      p.source?.title,
    ].join(' ')
  );
}

/** Plural / inflection candidates so "noodles" matches "noodle". */
function wordForms(word) {
  const w = word.toLowerCase();
  const forms = new Set([w]);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) forms.add(w.slice(0, -1));
  if (w.length > 4 && w.endsWith('es')) forms.add(w.slice(0, -2));
  if (w.length > 4 && w.endsWith('ies')) forms.add(`${w.slice(0, -3)}y`);
  return forms;
}

function namesConcept(segment, aliases) {
  return aliases.some(
    (alias) => segment.includes(alias) || (alias.length >= 2 && alias.includes(segment))
  );
}

/**
 * One typed segment (e.g. "猪排店") matches if it appears directly, or if a
 * synonym concept it names appears anywhere in the record.
 */
function segmentMatches(segment, haystack) {
  const seg = normalize(segment);
  if (!seg) return true;
  if (haystack.includes(seg)) return true;

  for (const group of SYNONYM_GROUPS) {
    const aliases = group.map(normalize).filter(Boolean);
    if (namesConcept(seg, aliases) && aliases.some((alias) => haystack.includes(alias))) return true;
  }

  for (const umbrella of UMBRELLA_GROUPS) {
    const terms = umbrella.terms.map(normalize);
    const aliases = umbrella.aliases.map(normalize).filter(Boolean);
    const generic = terms.some((term) => seg.includes(term) || (term.length >= 3 && term.includes(seg)));
    if (generic && aliases.some((alias) => haystack.includes(alias))) return true;
  }

  // Latin fallback with light plural handling: every word must have a form
  // that occurs as a latin token in the record.
  const queryWords = seg.match(/[a-z]{2,}/g) || [];
  if (!queryWords.length) return false;

  const hayTokens = new Set(haystack.match(/[a-z]{2,}/g) || []);
  const hayForms = new Set();
  for (const token of hayTokens) for (const form of wordForms(token)) hayForms.add(form);

  return queryWords.every((word) => {
    const forms = wordForms(word);
    if ([...forms].some((form) => hayForms.has(form))) return true;
    // Prefix tolerance for longer words, e.g. "cafe" vs "cafeteria".
    return [...hayTokens].some((token) => token.length >= 4 && (token.startsWith(word) || word.startsWith(token)));
  });
}

/**
 * Exact-phrase fast path. When the whole query is itself a known alias (e.g.
 * "スープカレー", "soup curry", "rice bowl"), match only the concepts that own
 * that alias, so a specific term does not drag in a generic sibling
 * (searching スープカレー should not return plain カレー shops). Generic words
 * like "curry" still cover subtypes because the record side contains the
 * shared alias "カレー". Returns null when the query is not an exact alias.
 */
function exactPhraseMatch(q, haystack) {
  const aliases = new Set();
  let exact = false;

  for (const group of SYNONYM_GROUPS) {
    const norm = group.map(normalize);
    if (norm.includes(q)) {
      exact = true;
      norm.forEach((a) => aliases.add(a));
    }
  }
  for (const umbrella of UMBRELLA_GROUPS) {
    const terms = umbrella.terms.map(normalize);
    if (terms.includes(q)) {
      exact = true;
      umbrella.aliases.map(normalize).forEach((a) => aliases.add(a));
    }
  }

  if (!exact) return null;
  return [...aliases].some((alias) => alias && haystack.includes(alias));
}

/**
 * Filters places by a free-text query. Whitespace / comma separated segments
 * are AND-ed so "tokyo ramen" narrows correctly; a single CJK segment such as
 * "猪排店" is expanded through the synonym groups.
 */
export function searchPlaces(places, query) {
  const q = normalize(query);
  if (!q) return Array.isArray(places) ? places : [];

  const segments = q.split(/[\s,，、;；]+/).filter(Boolean);
  return (Array.isArray(places) ? places : []).filter((place) => {
    const haystack = placeHaystack(place);
    const exact = exactPhraseMatch(q, haystack);
    if (exact !== null) return exact;
    return segments.every((segment) => segmentMatches(segment, haystack));
  });
}
