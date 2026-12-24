export function policy(p, kg) {
  const h = Number(p.height) / 100;
  const bmi = p.age >= 20 && kg > 0 && h > 0 ? kg / (h * h) : null;
  const band = !bmi ? 'unknown' : bmi < 18.5 ? 'low' : bmi >= 25 ? 'high' : 'normal';
  const limited = !!p.caution || p.age >= 65 || !bmi;
  const choices = { keep: 'Поддержание веса', stamina: 'Выносливость' };
  if (bmi && band !== 'high')
    choices.gain = band === 'low' ? 'Постепенный набор веса' : 'Набор мышечной массы';
  if (bmi && band !== 'low') choices.loss = 'Снижение веса';
  const outside = band === 'low' || band === 'high';
  const numeric = band === 'normal' && !limited;
  const valid = Object.hasOwn(choices, p.goal);
  const goal = valid ? p.goal : 'keep';
  const notice = outside
    ? 'ИМТ ' +
      (band === 'low' ? 'ниже 18,5' : 'от 25') +
      '. ' +
      (band === 'low'
        ? 'Дальнейшее снижение веса может быть нежелательным.'
        : 'ИМТ не показывает, какую часть веса составляют мышцы.') +
      ' Обсуди с врачом питание и допустимые нагрузки. До возвращения ИМТ в диапазон от 18,5 до 25 доступны цели без целевого веса и срока.'
    : '';
  return { bmi, band, limited, choices, numeric, outside, valid, goal, notice };
}
export function normalizeProfile(p, kg) {
  const b = policy(p, kg);
  const out = { ...p };
  if (p.goal && !b.valid) out.goal = 'keep';
  if (!b.numeric || !b.valid || (p.target && policy(p, p.target).band !== 'normal')) {
    for (const key of ['until', 'target', 'weeks', 'start']) delete out[key];
  }
  return out;
}
