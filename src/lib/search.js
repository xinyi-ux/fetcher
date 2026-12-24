/**
 * Craving search over the local library.
 *
 * The same restaurant is described with different words depending on the
 * video's language and on Google Maps' own category: a user searching
 * "猪排" must find a place tagged "tonkatsu", "とんかつ" or "pork cutlet".
 * Synonym groups bridge those scripts. Matching is deliberately substring
 * based so partial typing ("猪排店", "katsu") works.
 */

/** Each inner array is one concept; every member is an alias of the others. */
export const SYNONYM_GROUPS = [
  ['猪排', '炸猪排', '猪扒', 'pork cutlet', 'tonkatsu', 'katsu', 'とんかつ', 'トンカツ', 'とんカツ', 'カツ', 'かつ'],
  ['拉面', '拉麺', 'ramen', 'ラーメン', 'らーめん'],
  ['寿司', '鮨', 'sushi', 'すし', 'スシ'],
  ['刺身', 'sashimi', 'さしみ', '刺身盛り'],
  ['烧肉', '焼肉', '烤肉', 'yakiniku', '焼き肉', 'barbecue', 'bbq', 'バーベキュー'],
  ['火锅', '火鍋', 'hotpot', 'hot pot', 'しゃぶしゃぶ', 'shabu'],
  ['咖喱', '咖哩', 'curry', 'カレー'],
  ['天妇罗', '天ぷら', 'tempura'],
  ['乌冬', 'うどん', 'udon', '荞麦', 'そば', 'soba'],
  ['饺子', '餃子', '小笼包', '小籠包', 'gyoza', 'dumpling', 'xiaolongbao'],
  ['炸鸡', '炸雞', '唐扬', '唐揚げ', 'karaage', 'fried chicken'],
  ['汉堡', '漢堡', 'burger', 'ハンバーガー'],
  ['披萨', '披薩', 'pizza', 'ピザ'],
  ['咖啡', '珈琲', 'coffee', 'cafe', 'café', 'カフェ'],
  ['奶茶', '珍珠奶茶', 'bubble tea', 'boba', 'milk tea', 'タピオカ', 'tapioca'],
  ['抹茶', 'matcha'],
  ['甜品', '甜点', '甜點', 'dessert', 'sweets', 'デザート', 'スイーツ', 'cake', '蛋糕', 'ケーキ', 'ice cream', '冰淇淋', '雪糕', 'gelato', 'アイス'],
  ['面包', '麵包', 'bakery', 'bread', 'パン'],
  ['海鲜', '海鮮', 'seafood', 'シーフード'],
  ['点心', '飲茶', 'dim sum', 'dim sum'],
  ['居酒屋', 'izakaya', '酒馆', 'bar', 'バー', 'pub'],
];

function normalize(value) {
  return String(value === null || value === undefined ? '' : value)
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
    const namesConcept = aliases.some(
      (alias) => seg.includes(alias) || (alias.length >= 2 && alias.includes(seg))
    );
    if (namesConcept && aliases.some((alias) => haystack.includes(alias))) return true;
  }

  // Latin fallback: every whitespace word must appear.
  const words = seg.split(' ').filter((w) => w.length > 1);
  return words.length > 0 && words.every((w) => haystack.includes(w));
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
    return segments.every((segment) => segmentMatches(segment, haystack));
  });
}
