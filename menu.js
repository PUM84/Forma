import { FOODS, RECIPES } from './food-data.js';
export const slots = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
export const bans = {
  'Мясо и птица': 'chicken turkey lean_beef pork chicken_liver',
  Рыба: 'salmon cod tuna pollock hake mackerel',
  Морепродукты: 'shrimp',
  Яйца: 'egg',
  'Молочные продукты':
    'cottage_5 yogurt greek_yogurt kefir milk cheese feta cottage_0 sour_cream ricotta mozzarella',
  Орехи: 'nuts granola',
  Арахис: 'peanut_butter granola',
  Соя: 'tofu',
  Кунжут: 'hummus',
  'Злаки с глютеном и овёс': 'oats bulgur pasta bread couscous semolina flour barley rye_bread granola',
};
export function eligible(prefs) {
  if (!prefs) return [];
  const excluded = new Set([...prefs.excluded, ...prefs.groups.flatMap((g) => bans[g]?.split(' ') || [])]);
  const blocked = new Set(prefs.dislikedDishes || []);
  return RECIPES.filter((r) => !blocked.has(r.id) && Object.keys(r.items).every((id) => !excluded.has(id)));
}
export function preferences(groups, excluded, favorites, likedDishes = [], dislikedDishes = []) {
  const recipes = new Set(RECIPES.map((r) => r.id));
  const ids = FOODS.map((f) => f.id);
  return {
    likedDishes: likedDishes.filter((id) => recipes.has(id) && !dislikedDishes.includes(id)),
    dislikedDishes: dislikedDishes.filter((id) => recipes.has(id)),
    groups: groups.filter((g) => Object.hasOwn(bans, g)),
    excluded: excluded.filter((id) => ids.includes(id)),
    favorites: favorites.filter((id) => ids.includes(id) && !excluded.includes(id)),
  };
}
export function dailyMenu(prefs, day, goal, target, nutrition, shift = 0, sizes = {}, selected = {}) {
  const all = eligible(prefs);
  const ordinal = Date.parse(day + 'T00:00:00Z') / 86400000;
  const portions = { breakfast: 0.25, lunch: 0.35, dinner: 0.28, snack: 0.12 };
  const used = new Set();
  return Object.entries(portions).map(([slot, part], index) => {
    const budget = target * part;
    const pool = all
      .filter((r) => r.slot === slot)
      .map((r) => {
        const n = nutrition(r.id);
        const fit = budget ? Math.abs(Math.log(n.kcal / budget)) : 0;
        // Сравниваем долю белка, чтобы размер блюда не давал преимуществ.
        const fraction = (n.p * 4) / n.kcal;
        const proteinGap = Math.abs(fraction - (goal === 'gain' ? 0.23 : goal === 'loss' ? 0.21 : 0.18));
        const liked = Object.keys(r.items).filter((k) => prefs.favorites.includes(k)).length;
        const vegetables = [
          'broccoli',
          'tomato',
          'cucumber',
          'carrot',
          'cabbage',
          'pepper',
          'spinach',
          'zucchini',
          'lettuce',
          'cauliflower',
          'pumpkin',
          'beet',
          'green_beans',
        ];
        const veg = Object.keys(r.items).some((id) => vegetables.includes(id));
        const focus =
          goal === 'restore'
            ? -Math.min(n.kcal / 700, 1) - Math.min(n.p / 45, 0.5)
            : goal === 'balanced'
              ? -(veg ? 0.7 : 0) - Math.min(n.p / 50, 0.5)
              : 0;
        const repeats = Object.keys(r.items).filter((k) => used.has(k) && !k.endsWith('_oil')).length;
        const rotation = Math.sin(
          (ordinal + 1) * 0.719 + (index + 1) * 8.23 + Number(r.id.replace(/.*?(\d+)$/, '$1')) * 43.91,
        );
        return {
          r,
          n,
          repeats,
          score:
            rotation * 0.32 +
            focus +
            fit +
            proteinGap * 3 -
            liked * 0.45 -
            (prefs.likedDishes?.includes(r.id) ? 0.8 : 0),
        };
      })
      .sort((a, b) => a.score - b.score);
    if (!pool.length) return { slot };
    const min = Math.min(...pool.map((i) => i.repeats));
    const candidates = pool.filter((x) => x.repeats === min);
    const offset = typeof shift === 'number' ? shift : shift[slot] || 0;
    // Сохраняем выбор только среди блюд, разрешённых текущими предпочтениями.
    const chosen = sizes[slot]?.id || selected[slot];
    const item =
      pool.find(({ r }) => r.id === chosen) ||
      candidates[(Math.abs(ordinal) * (2 * index + 1) + offset) % Math.min(17 + index, candidates.length)];
    Object.keys(item.r.items).forEach((k) => used.add(k));
    const count =
      sizes[slot]?.id === item.r.id &&
      Number.isFinite(sizes[slot].value) &&
      sizes[slot].value >= 0.1 &&
      sizes[slot].value <= 2
        ? sizes[slot].value
        : budget
          ? Math.min(2, Math.max(0.5, Math.round((10 * budget) / item.n.kcal) / 10))
          : 1;
    return { slot, recipe: item.r, count, macros: nutrition(item.r.id, count) };
  });
}
