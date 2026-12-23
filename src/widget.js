export const TYPES = {
  note: { label: 'Not', icon: '✎', color: 'yellow', size: [4, 2] },
  todo: { label: 'Liste', icon: '☑', color: 'green', size: [4, 3] },
  countdown: { label: 'Geri sayım', icon: '◷', color: 'purple', size: [4, 2] },
  clock: { label: 'Saat', icon: '◴', color: 'blue', size: [4, 2] },
  weather: { label: 'Hava durumu', icon: '☀', color: 'blue', size: [4, 2] },
  link: { label: 'Bağlantı', icon: '↗', color: 'pink', size: [4, 2] },
  chart: { label: 'Grafik', icon: '▥', color: 'purple', size: [6, 3] },
};
export const COLORS = ['yellow', 'green', 'purple', 'blue', 'pink', 'white'];
const string = (value, max = 500) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
export function safeUrl(value) {
  try {
    const parsed = new URL(value);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : null;
  } catch { return null; }
}
export function validateWidget(widget) {
  if (!widget || !Object.hasOwn(TYPES, widget.type) || !string(widget.title, 80) ||
    !COLORS.includes(widget.color) || !integer(widget.w, 3, 12) || !integer(widget.h, 2, 6)) {
    throw new Error('Kutu tanımı geçersiz. İsteğini daha açık yazıp yeniden dene.');
  }
  const { type, data } = widget;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Kutu verisi eksik.');
  const validators = {
    note: () => string(data.text, 2000),
    todo: () => Array.isArray(data.items) && data.items.length <= 30 && data.items.every(item => item && string(item.text, 150) && typeof item.done === 'boolean'),
    countdown: () => string(data.target, 40) && Number.isFinite(Date.parse(data.target)) && typeof data.progress === 'boolean' && (!data.start || Number.isFinite(Date.parse(data.start))),
    clock: () => string(data.zone, 80) && validZone(data.zone),
    weather: () => string(data.city, 100),
    link: () => string(data.url, 1000) && safeUrl(data.url) && typeof data.description === 'string' && data.description.length <= 500,
    chart: () => Array.isArray(data.values) && data.values.length > 0 && data.values.length <= 15 && data.values.every(value => value && string(value.label, 40) && typeof value.value === 'number' && Number.isFinite(value.value) && value.value >= 0 && value.value <= 1e9),
  };
  if (!validators[type]()) throw new Error('Kutu verisi beklenen biçimde değil. İsteğini yeniden dene.');
  // Only known properties can reach the renderer.
  const fields = {
    note: () => ({ text: data.text }),
    todo: () => ({ items: data.items.map(item => ({ text: item.text, done: item.done })) }),
    countdown: () => ({ target: data.target, progress: data.progress, ...(data.start ? { start: data.start } : {}) }),
    clock: () => ({ zone: data.zone }),
    weather: () => ({ city: data.city }),
    link: () => ({ url: data.url, description: data.description }),
    chart: () => ({ values: data.values.map(value => ({ label: value.label, value: value.value })) }),
  };
  return { type, title: widget.title.trim(), color: widget.color, w: widget.w, h: widget.h, data: fields[type]() };
}
function validZone(zone) {
  try { new Intl.DateTimeFormat('tr-TR', { timeZone: zone }); return true; } catch { return false; }
}
export function makeWidget(type, title, data, options = {}) {
  const { color, size } = TYPES[type];
  return validateWidget({ type, title, data, color, w: size[0], h: size[1], ...options });
}
export function fits(box, items, columns = 12) {
  return box.x >= 0 && box.y >= 0 && box.x + box.w <= columns && !items.some(item =>
    item.id !== box.id && box.x < item.x + item.w && box.x + box.w > item.x &&
    box.y < item.y + item.h && box.y + box.h > item.y);
}
export function place(box, items, preferred = { x: 0, y: 0 }) {
  const candidate = { ...box, x: Math.min(preferred.x, 12 - box.w), y: preferred.y };
  if (fits(candidate, items)) return candidate;
  const bottom = Math.max(0, ...items.map(item => item.y + item.h));
  for (let y = 0; y <= bottom; y++) {
    for (let x = 0; x <= 12 - box.w; x++) {
      const next = { ...box, x, y };
      if (fits(next, items)) return next;
    }
  }
  return { ...box, x: 0, y: bottom };
}
