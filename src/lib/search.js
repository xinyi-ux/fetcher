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

/**
 * Precise concepts. `id` is the stable canonical category stored on records
 * (`place.category`); `label` is the short English name used by category chips;
 * every `aliases` member is an equivalent word in any supported language.
 * The final "cities" entry is search-only and excluded from CATEGORIES.
 */
export const SYNONYM_GROUPS = [
  { id: 'tonkatsu', label: 'Tonkatsu', aliases: ['猪排', '炸猪排', '猪扒', 'pork cutlet', 'tonkatsu', 'katsu', 'とんかつ', 'トンカツ', 'とんカツ', 'カツ', 'かつ'] },
  { id: 'ramen', label: 'Ramen', aliases: ['拉面', '拉麵', 'ramen', 'ラーメン', 'らーめん'] },
  { id: 'tsukemen', label: 'Tsukemen', aliases: ['沾面', '蘸面', 'つけ麺', 'つけめん', 'tsukemen'] },
  { id: 'udon', label: 'Udon', aliases: ['乌冬', '烏冬', 'うどん', 'udon'] },
  { id: 'soba', label: 'Soba', aliases: ['荞麦', '蕎麦', '蕎麥', 'そば', 'soba'] },
  { id: 'sushi', label: 'Sushi', aliases: ['寿司', '鮨', 'sushi', 'すし', 'スシ'] },
  { id: 'kaiten-sushi', label: 'Conveyor sushi', aliases: ['回转寿司', '回転寿司', '回転鮨', 'kaiten sushi', 'kaiten', 'conveyor belt sushi', 'conveyor-belt sushi', 'belt sushi'] },
  { id: 'sashimi', label: 'Sashimi', aliases: ['刺身', 'sashimi', 'さしみ', '刺身盛り'] },
  { id: 'yakiniku', label: 'Yakiniku', aliases: ['烧肉', '焼肉', '烤肉', 'yakiniku', '焼き肉', 'barbecue', 'bbq', 'バーベキュー'] },
  { id: 'hotpot', label: 'Hotpot', aliases: ['火锅', '火鍋', 'hotpot', 'hot pot'] },
  { id: 'sukiyaki', label: 'Sukiyaki', aliases: ['寿喜烧', '壽喜燒', 'すき焼き', 'すきやき', 'sukiyaki'] },
  { id: 'shabu-shabu', label: 'Shabu-shabu', aliases: ['涮涮锅', 'しゃぶしゃぶ', 'shabu-shabu', 'shabu'] },
  { id: 'curry', label: 'Curry', aliases: ['咖喱', '咖哩', 'curry', 'カレー'] },
  { id: 'soup-curry', label: 'Soup curry', aliases: ['汤咖喱', '汤咖哩', '湯咖喱', '湯咖哩', 'スープカレー', 'soup curry'] },
  { id: 'tempura', label: 'Tempura', aliases: ['天妇罗', '天ぷら', 'tempura'] },
  { id: 'dumplings', label: 'Dumplings', aliases: ['饺子', '餃子', '小笼包', '小籠包', 'gyoza', 'dumpling', 'dumplings', 'xiaolongbao'] },
  { id: 'karaage', label: 'Karaage', aliases: ['炸鸡', '炸雞', '唐扬', '唐揚げ', 'karaage', 'fried chicken'] },
  { id: 'yakitori', label: 'Yakitori', aliases: ['烤鸡肉串', '烤雞肉串', '焼き鳥', '焼鳥', 'やきとり', 'yakitori', 'grilled chicken skewers', 'chicken skewers'] },
  { id: 'chicken', label: 'Chicken', aliases: ['鸡肉', '雞肉', '鸡', '雞', 'chicken', 'poultry', 'チキン'] },
  { id: 'beef', label: 'Beef', aliases: ['牛肉', 'beef', '牛'] },
  { id: 'pork', label: 'Pork', aliases: ['猪肉', '豬肉', 'pork'] },
  { id: 'burger', label: 'Burger', aliases: ['汉堡', '漢堡', 'burger', 'burgers', 'ハンバーガー'] },
  { id: 'pizza', label: 'Pizza', aliases: ['披萨', '披薩', 'pizza', 'pizzas', 'ピザ'] },
  { id: 'coffee', label: 'Coffee', aliases: ['咖啡', '珈琲', 'coffee', 'cafe', 'café', 'カフェ'] },
  { id: 'kissaten', label: 'Kissaten', aliases: ['喫茶店', 'きっさてん', 'kissaten'] },
  { id: 'bubble-tea', label: 'Bubble tea', aliases: ['奶茶', '珍珠奶茶', 'bubble tea', 'boba', 'milk tea', 'タピオカ', 'tapioca'] },
  { id: 'matcha', label: 'Matcha', aliases: ['抹茶', 'matcha'] },
  { id: 'dessert', label: 'Dessert', aliases: ['甜品', '甜点', '甜點', 'dessert', 'desserts', 'sweets', 'デザート', 'スイーツ', 'cake', 'cakes', '蛋糕', 'ケーキ', 'ice cream', '冰淇淋', '雪糕', 'gelato', 'アイス', 'taiyaki', 'たい焼き', 'たいやき', '鯛焼き', '鲷鱼烧', '鯛魚燒'] },
  { id: 'pancake', label: 'Pancakes', aliases: ['松饼', '鬆餅', 'pancake', 'pancakes', 'hotcake', 'hotcakes', 'パンケーキ'] },
  { id: 'waffle', label: 'Waffles', aliases: ['华夫', '窩夫', 'waffle', 'waffles', 'ワッフル'] },
  { id: 'sandwich', label: 'Sandwich', aliases: ['三明治', 'sandwich', 'sandwiches', 'サンドイッチ', 'katsu sando', 'カツサンド', '炸猪排三明治', '炸豬排三明治'] },
  { id: 'salad', label: 'Salad', aliases: ['沙拉', '沙律', 'salad', 'サラダ'] },
  { id: 'bakery', label: 'Bakery', aliases: ['面包', '麵包', 'bakery', 'bread', 'パン'] },
  { id: 'seafood', label: 'Seafood', aliases: ['海鲜', '海鮮', 'seafood', 'fish', '鱼', '魚', 'シーフード'] },
  { id: 'soup', label: 'Soup', aliases: ['汤', '湯', 'soup', 'soups'] },
  { id: 'egg', label: 'Egg dishes', aliases: ['鸡蛋', '雞蛋', '蛋', 'egg', 'eggs', 'tamago', '玉子'] },
  { id: 'rice', label: 'Rice bowls', aliases: ['米饭', '米飯', '饭', '飯', 'rice', 'rice bowl', 'donburi', '丼', '蓋飯', '盖饭', '丼飯', 'onigiri', 'おにぎり', 'おむすび', '饭团', '飯糰'] },
  { id: 'dim-sum', label: 'Dim sum', aliases: ['点心', '點心', '饮茶', '飲茶', 'dim sum'] },
  { id: 'breakfast', label: 'Breakfast', aliases: ['早餐', 'breakfast', 'brunch', 'lunch', '早午餐', '午餐', '午饭', '晚餐', 'dinner'] },
  // NOTE: no bare katakana "バー" — it is a substring of ハンバーグ (hamburg).
  { id: 'izakaya', label: 'Izakaya', aliases: ['居酒屋', 'izakaya', '酒馆', '酒館', 'bar', 'pub'] },
  { id: 'tachinomi', label: 'Standing bar', aliases: ['立饮', '立ち飲み', '立ち呑み', 'たちのみ', 'tachinomi', 'tachinomiya', 'standing bar', 'stand-up bar'] },
  { id: 'teishoku', label: 'Teishoku', aliases: ['定食', '定食屋', '食堂', 'ていしょく', 'teishoku', 'teishokuya', 'set meal', 'set meals', 'diner', 'daily set'] },
  { id: 'kaiseki', label: 'Kaiseki', aliases: ['怀石', '懷石', '懐石', '会席', '會席', 'かいせき', 'kaiseki', 'kaiseki ryori'] },
  { id: 'teppanyaki', label: 'Teppanyaki', aliases: ['铁板烧', '鐵板燒', '鉄板焼き', '鉄板焼', 'てっぱんやき', 'teppanyaki'] },
  { id: 'okonomiyaki', label: 'Okonomiyaki', aliases: ['大阪烧', '大阪燒', 'お好み焼き', 'お好み焼', 'おこのみやき', 'okonomiyaki', 'savory pancake'] },
  { id: 'yoshoku', label: 'Yoshoku', aliases: ['洋食', 'ようしょく', 'yoshoku', 'japanese western', 'western japanese', 'hayashi rice', 'ハヤシライス', 'hamburg steak', 'ハンバーグ', 'omurice', 'オムライス', 'omelette rice'] },
  { id: 'takoyaki', label: 'Takoyaki', aliases: ['takoyaki', 'たこ焼き', 'たこやき', 'タコ焼き', '章鱼烧', '章魚燒', '章鱼小丸子'] },
  { id: 'yakisoba', label: 'Yakisoba', aliases: ['yakisoba', '焼きそば', '焼そば', 'やきそば', '日式炒面', '日式炒麵'] },
  // ---- Thai concepts (longest alias wins over the generic curry/salad/bbq) ----
  { id: 'pad-thai', label: 'Pad Thai', aliases: ['pad thai', 'phad thai', 'padthai', 'ผัดไทย', '泰式炒河粉', '泰式炒粿条', '泰式炒米粉', '帕泰'] },
  { id: 'pad-krapao', label: 'Pad kra pao', aliases: ['pad kra pao', 'pad krapao', 'pad kaprao', 'pad ka prao', 'ผัดกะเพรา', 'กะเพรา', '打抛', '打抛猪', '打拋豬', '打抛鸡', '打拋雞', '泰式打抛', '嘎抛'] },
  { id: 'tom-yum', label: 'Tom yum', aliases: ['tom yum', 'tom yam', 'tom yum goong', 'ต้มยำ', 'ต้มยำกุ้ง', '冬阴功', '冬蔭功', '冬炎汤', '東炎湯', '酸辣虾汤', '酸辣蝦湯', '东阴功'] },
  { id: 'tom-kha', label: 'Tom kha', aliases: ['tom kha', 'tom kha gai', 'ต้มข่า', 'ต้มข่าไก่', '椰汁鸡汤', '椰汁雞湯', '南姜鸡汤', '南薑雞湯', '泰式椰鸡汤'] },
  { id: 'som-tam', label: 'Som tam', aliases: ['som tam', 'som tum', 'somtum', 'ส้มตำ', 'papaya salad', 'green papaya salad', '青木瓜沙拉', '青木瓜沙律', '青木瓜色拉', '青木瓜沙叻', '宋丹', '泰式木瓜沙拉'] },
  { id: 'khao-soi', label: 'Khao soi', aliases: ['khao soi', 'khao soi gai', 'ข้าวซอย', '考索', '泰北咖喱面', '泰北咖哩麵', '清迈咖喱面', '清邁咖哩麵', '金面'] },
  { id: 'boat-noodles', label: 'Boat noodles', aliases: ['boat noodle', 'boat noodles', 'kuay teow reua', 'ก๋วยเตี๋ยวเรือ', '泰式船面', '船面'] },
  { id: 'thai-fried-rice', label: 'Thai fried rice', aliases: ['thai fried rice', 'khao pad', 'khao phat', 'ข้าวผัด', '泰式炒饭', '泰式炒飯'] },
  { id: 'thai-curry', label: 'Thai curry', aliases: ['thai curry', 'green curry', 'red curry', 'yellow curry', 'massaman curry', 'massaman', 'panang curry', 'panang', 'แกงเขียวหวาน', 'แกงเผ็ด', 'แกงเหลือง', 'มัสมั่น', 'พะแนง', '泰式咖喱', '泰式咖哩', '绿咖喱', '綠咖哩', '青咖喱', '青咖哩', '红咖喱', '紅咖哩', '黄咖喱', '黃咖哩', '玛莎曼', '馬莎曼', '马沙文', '馬沙文', '帕南咖喱'] },
  { id: 'moo-kata', label: 'Moo Kata', aliases: ['moo kata', 'mookata', 'mu kratha', 'mu krata', 'หมูกระทะ', 'thai bbq', 'thai barbecue', 'thai grill', '泰式烤肉', '泰式燒肉', '泰式烧烤', '泰式燒烤', '泰式烤猪肉', '泰式火鍋烤肉'] },
  { id: 'satay', label: 'Satay', aliases: ['satay', 'sate', 'สะเต๊ะ', '沙爹', '沙嗲', '沙爹串', '沙嗲串'] },
  { id: 'mango-sticky-rice', label: 'Mango sticky rice', aliases: ['mango sticky rice', 'khao niao mamuang', 'ข้าวเหนียวมะม่วง', '芒果糯米饭', '芒果糯米飯', '芒果糯米'] },
  { id: 'thai-tea', label: 'Thai tea', aliases: ['thai tea', 'thai milk tea', 'cha yen', 'ชาเย็น', 'ชานมเย็น', '泰式奶茶', '泰奶', '泰国奶茶', '泰國奶茶'] },
  // Common food-travel cities, so an English query finds a record stored in
  // Chinese/Japanese characters. Search-only: not venue categories. Each city
  // is its own group so an exact city query cannot leak another city's aliases.
  { id: 'city-tokyo', label: 'Tokyo', cities: true, aliases: ['tokyo', '东京', '東京', 'とうきょう'] },
  { id: 'city-osaka', label: 'Osaka', cities: true, aliases: ['osaka', '大阪', 'おおさか'] },
  { id: 'city-kyoto', label: 'Kyoto', cities: true, aliases: ['kyoto', '京都', 'きょうと'] },
  { id: 'city-sapporo', label: 'Sapporo', cities: true, aliases: ['sapporo', '札幌', 'さっぽろ', 'hokkaido', '北海道', 'ほっかいどう'] },
  { id: 'city-fukuoka', label: 'Fukuoka', cities: true, aliases: ['fukuoka', '福岡', '福冈', 'ふくおか', '博多', 'はかた', 'hakata'] },
  { id: 'city-nagoya', label: 'Nagoya', cities: true, aliases: ['nagoya', '名古屋', 'なごや'] },
  { id: 'city-yokohama', label: 'Yokohama', cities: true, aliases: ['yokohama', '横浜', '横滨', 'よこはま'] },
  { id: 'city-singapore', label: 'Singapore', cities: true, aliases: ['singapore', '新加坡', 'シンガポール'] },
  { id: 'city-hongkong', label: 'Hong Kong', cities: true, aliases: ['hong kong', 'hongkong', '香港', 'ホンコン'] },
  { id: 'city-taipei', label: 'Taipei', cities: true, aliases: ['taipei', '台北', '臺北', 'タイペイ'] },
  { id: 'city-seoul', label: 'Seoul', cities: true, aliases: ['seoul', '首尔', '首爾', '서울', 'ソウル'] },
  { id: 'city-busan', label: 'Busan', cities: true, aliases: ['busan', '釜山', '부산', 'プサン'] },
  { id: 'city-bangkok', label: 'Bangkok', cities: true, aliases: ['bangkok', '曼谷', 'バンコク', 'กรุงเทพ'] },
  { id: 'city-chiangmai', label: 'Chiang Mai', cities: true, aliases: ['chiang mai', 'เชียงใหม่', '清迈', '清邁'] },
  { id: 'city-phuket', label: 'Phuket', cities: true, aliases: ['phuket', 'ภูเก็ต', '普吉', '普吉岛', '普吉島'] },
  { id: 'city-pattaya', label: 'Pattaya', cities: true, aliases: ['pattaya', 'พัทยา', '芭提雅', '芭堤雅', '芭達雅'] },
  { id: 'city-krabi', label: 'Krabi', cities: true, aliases: ['krabi', 'กระบี่', '甲米'] },
  { id: 'city-ayutthaya', label: 'Ayutthaya', cities: true, aliases: ['ayutthaya', 'อยุธยา', '阿瑜陀耶', '大城府'] },
  { id: 'city-okinawa', label: 'Okinawa', cities: true, aliases: ['okinawa', '沖縄', '冲绳', 'おきなわ', 'オキナワ', 'naha', '那覇', '那霸'] },
  { id: 'city-kl', label: 'Kuala Lumpur', cities: true, aliases: ['kuala lumpur', 'kl', '吉隆坡', 'クアラルンプール'] },
  { id: 'city-shanghai', label: 'Shanghai', cities: true, aliases: ['shanghai', '上海', 'シャンハイ'] },
  { id: 'city-beijing', label: 'Beijing', cities: true, aliases: ['beijing', '北京', 'ペキン'] },
  // Country-level fallbacks for records that only carry a country (or where the
  // city is an unmapped ward). Kept after every city group so a known city
  // always wins over its country. Also geo-only (`cities: true`).
  { id: 'country-japan', label: 'Japan', cities: true, aliases: ['japan', '日本', 'にほん', 'にっぽん'] },
  { id: 'country-taiwan', label: 'Taiwan', cities: true, aliases: ['taiwan', '台湾', '臺灣', 'タイワン'] },
  { id: 'country-korea', label: 'South Korea', cities: true, aliases: ['south korea', 'korea', '韩国', '韓國', 'かんこく'] },
  { id: 'country-thailand', label: 'Thailand', cities: true, aliases: ['thailand', '泰国', '泰國', 'タイ'] },
  { id: 'country-vietnam', label: 'Vietnam', cities: true, aliases: ['vietnam', '越南', 'ベトナム'] },
  { id: 'country-malaysia', label: 'Malaysia', cities: true, aliases: ['malaysia', '马来西亚', 'マレーシア'] },
  { id: 'country-indonesia', label: 'Indonesia', cities: true, aliases: ['indonesia', 'indonesian', '印度尼西亚', '印尼', 'インドネシア'] },
  { id: 'country-china', label: 'China', cities: true, aliases: ['china', '中国', '中國', 'ちゅうごく'] },
  { id: 'country-usa', label: 'United States', cities: true, aliases: ['usa', 'u.s.a', 'united states', 'america', '美国', '美國', 'アメリカ'] },
];

/** Food concepts only (excludes the city search group). */
export const CATEGORIES = SYNONYM_GROUPS.filter((group) => !group.cities);

const CATEGORY_BY_ID = new Map(CATEGORIES.map((group) => [group.id, group]));

export function categoryLabel(id) {
  return CATEGORY_BY_ID.get(id)?.label || '';
}

/**
 * Deterministic classification of one extracted venue. The longest matching
 * alias wins, so "スープカレー" classifies as soup-curry rather than the generic
 * curry (whose カレー is a shorter substring), and "回転寿司" as kaiten-sushi
 * rather than sushi. Returns the primary id plus every matched concept.
 */
export function classifyPlace(place) {
  const text = placeHaystack(place);
  const all = [];
  let primary = '';
  let bestLength = 0;

  for (const group of CATEGORIES) {
    let longest = 0;
    for (const raw of group.aliases) {
      const alias = normalize(raw);
      if (alias && aliasInText(alias, text) && alias.length > longest) longest = alias.length;
    }
    if (longest > 0) {
      all.push(group.id);
      if (longest > bestLength) {
        bestLength = longest;
        primary = group.id;
      }
    }
  }

  return { primary, all };
}

/** Stored category wins; records written before classification fall back live. */
export function effectiveCategory(place) {
  if (place && typeof place.category === 'string' && place.category) return place.category;
  return classifyPlace(place).primary;
}

/** Geo groups (cities + countries), in display/priority order. */
export const REGION_GROUPS = SYNONYM_GROUPS.filter((group) => group.cities);

const REGION_BY_ID = new Map(REGION_GROUPS.map((group) => [group.id, group]));

export function regionLabel(id) {
  return REGION_BY_ID.get(id)?.label || '';
}

/**
 * Canonical region of one venue for region chips. Only the structured geo
 * fields are inspected (never the name/note) so a restaurant whose name
 * mentions another city cannot be misfiled. Known cities/countries map to a
 * stable id; unknown places fall back to their raw city/area/country text.
 * Returns { id, label } — id is '' when no geo information exists.
 */
export function classifyRegion(place) {
  const p = place || {};
  const geoText = normalize([p.city, p.area, p.country].filter(Boolean).join(' '));
  if (geoText) {
    for (const group of REGION_GROUPS) {
      const hit = group.aliases.some((raw) => {
        const alias = normalize(raw);
        return Boolean(alias) && aliasInText(alias, geoText);
      });
      if (hit) return { id: group.id, label: group.label };
    }
  }
  const raw = String(p.city || p.area || p.country || '').trim();
  return raw ? { id: `raw:${normalize(raw)}`, label: raw } : { id: '', label: '' };
}

/** Regions are always derived live from geo fields; small libraries make that cheap. */
export function effectiveRegion(place) {
  return classifyRegion(place);
}

/**
 * Substring test with token boundaries for pure-latin aliases so "bar" does
 * not match inside unrelated latin words. CJK / mixed aliases keep plain
 * substring semantics (カツ inside とんかつ must still match).
 */
function aliasInText(alias, text) {
  if (!text.includes(alias)) return false;
  if (!/^[\x00-\x7f]+$/.test(alias)) return true;
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}(?![a-z0-9])`).test(text);
}

/**
 * Generic umbrella words. `terms` activate the broad match; `aliases` are the
 * union of the precise concepts the generic word should cover.
 */
export const UMBRELLA_GROUPS = [
  {
    terms: ['noodle', 'noodles', 'noodle soup', '面', '面条', '麵條', '麺'],
    aliases: SYNONYM_GROUPS.filter((g) =>
      ['ramen', 'tsukemen', 'udon', 'soba'].some((id) => g.aliases.includes(id))
    ).flatMap((g) => g.aliases),
  },
  {
    terms: ['sushi'],
    aliases: SYNONYM_GROUPS.filter((g) => g.aliases.includes('sushi') || g.aliases.includes('kaiten')).flatMap((g) => g.aliases),
  },
  {
    terms: ['hotpot', 'hot pot', '火锅', '火鍋'],
    aliases: SYNONYM_GROUPS.filter((g) =>
      ['hotpot', 'sukiyaki', 'shabu'].some((id) => g.aliases.includes(id))
    ).flatMap((g) => g.aliases),
  },
  {
    terms: ['chicken', '鸡肉', '雞肉', '鸡', '雞', 'チキン'],
    aliases: SYNONYM_GROUPS.filter((g) =>
      ['chicken', 'yakitori', 'fried chicken'].some((id) => g.aliases.includes(id))
    ).flatMap((g) => g.aliases),
  },
  {
    // Generic ingredient spans its specific preparations: "pork" finds tonkatsu.
    terms: ['pork', '猪肉', '豬肉', '豚肉'],
    aliases: SYNONYM_GROUPS.filter((g) => g.aliases.includes('pork') || g.aliases.includes('tonkatsu')).flatMap((g) => g.aliases),
  },
  {
    terms: ['coffee', 'cafe', 'café', '咖啡', '珈琲'],
    aliases: SYNONYM_GROUPS.filter((g) => g.aliases.includes('coffee') || g.aliases.includes('kissaten')).flatMap((g) => g.aliases),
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
    const aliases = group.aliases.map(normalize).filter(Boolean);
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
    const norm = group.aliases.map(normalize);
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
