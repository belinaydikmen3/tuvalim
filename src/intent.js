import { makeWidget, validateWidget, TYPES, COLORS } from './widget.js';

export const MODEL = 'gemini-3.1-flash-lite';
const normalize = text => text.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('ı', 'i');
const months = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const splitItems = value => value.split(/[,;\n]|\s+ve\s+/i).map(item => item.trim()).filter(Boolean);
const colorFor = text => Object.entries({ sari: 'yellow', yesil: 'green', mor: 'purple', mavi: 'blue', pembe: 'pink', beyaz: 'white' }).find(([word]) => text.includes(word))?.[1];

export function parseDate(input, now = new Date()) {
  const text = normalize(input);
  const time = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const hour = time ? +time[1] : 9;
  const minute = time ? +time[2] : 0;
  const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  const numeric = text.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](20\d{2}))?\b/);
  const named = text.match(new RegExp('\\b(\\d{1,2})\\s+(' + months.join('|') + ')(?:\\s+(20\\d{2}))?\\b'));
  const relative = text.match(/\b(\d+)\s*(gun|hafta|saat)\s*sonra/);
  if (relative) {
    const multiplier = { gun: 86400000, hafta: 604800000, saat: 3600000 };
    return new Date(now.getTime() + +relative[1] * multiplier[relative[2]]).toISOString();
  }
  if (text.includes('yarin') || text.includes('bugun')) {
    const date = new Date(now);
    if (text.includes('yarin')) date.setDate(date.getDate() + 1);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  }
  let date;
  let explicitYear = false;
  if (iso) { date = new Date(+iso[1], +iso[2] - 1, +iso[3], hour, minute); explicitYear = true; }
  if (numeric) { date = new Date(+(numeric[3] || now.getFullYear()), +numeric[2] - 1, +numeric[1], hour, minute); explicitYear = Boolean(numeric[3]); }
  if (named) { date = new Date(+(named[3] || now.getFullYear()), months.indexOf(named[2]), +named[1], hour, minute); explicitYear = Boolean(named[3]); }
  if (!date) return null;
  if (!explicitYear && date < now) date.setFullYear(date.getFullYear() + 1);
  return date.toISOString();
}

export function findTarget(input, widgets, selectedId) {
  const text = normalize(input);
  const selected = widgets.find(widget => widget.id === selectedId);
  if (selected) return selected;
  const matches = widgets.filter(widget => text.includes(normalize(widget.title)) || text.includes(normalize(TYPES[widget.type].label)));
  if (matches.length === 1) return matches[0];
  if (widgets.length === 1 && /kutu|bunu|onu/.test(text)) return widgets[0];
  return null;
}

function titleFrom(input, fallback) {
  const quoted = input.match(/["“]([^"”]+)["”]/);
  return quoted ? quoted[1].slice(0, 80) : fallback;
}

export function localIntent(input, widgets = [], selectedId = null, now = new Date()) {
  const text = normalize(input);
  const explicitCreate = /^(?:bir\s+)?(?:yeni|baska|ikinci)\b/.test(text) ||
    /^(?:bir\s+)?(?:not|liste|gorev listesi|alisveris listesi|grafik|saat|baglanti|geri sayim)\s+(?:ekle|olustur|koy|yaz)\b/.test(text);
  const target = !selectedId && explicitCreate ? null : findTarget(input, widgets, selectedId);
  const edit = target && (/duzenle|iyilestir|degistir|ilerleme|ekle|buyut|kucult|reng|yap|tas[iı]|sil|kaldir/.test(text) || selectedId);
  if (target && /\b(sil|kaldir)\b/.test(text)) return { action: 'delete', targetId: target.id };
  if (!target && /\b(sil|kaldir|duzenle|iyilestir|buyut|kucult|tasi)\b/.test(text)) throw new Error('Önce değiştirmek istediğin kutuyu seç veya adını yaz.');
  if (edit) {
    let widget = { ...target, data: structuredClone(target.data) };
    const color = colorFor(text);
    if (color) widget.color = color;
    if (/buyut|genislet/.test(text)) { widget.w = Math.min(12, widget.w + 2); widget.h = Math.min(6, widget.h + 1); }
    if (/kucult|daralt/.test(text)) { widget.w = Math.max(3, widget.w - 1); widget.h = Math.max(2, widget.h - 1); }
    const title = input.match(/(?:başlığını|adını)\s+["“]?(.+?)["”]?\s+(?:yap|değiştir)/i);
    if (title) widget.title = title[1].slice(0, 80);
    if (widget.type === 'countdown') {
      if (/ilerleme/.test(text)) { widget.data.progress = true; widget.data.start ||= now.toISOString(); }
      if (parseDate(input, now)) widget.data.target = parseDate(input, now);
    }
    if (widget.type === 'todo') {
      const add = input.match(/(?:listeye|listesine|ekle:)\s*(.+?)(?:\s+ekle)?$/i) || input.match(/:\s*(.+)$/);
      if (add) widget.data.items.push(...splitItems(add[1]).map(item => ({ text: item, done: false })));
    }
    if (widget.type === 'note') {
      const content = input.match(/(?:notu|metni|içeriği)\s*[:=]\s*(.+)/is) || input.match(/:\s*(.+)$/s);
      if (content) widget.data.text = content[1];
    }
    if (widget.type === 'weather' && /sehri|sehir|icin/.test(text)) {
      const city = input.match(/(?:şehri|şehir|için)\s*[:=]?\s*([^,]+?)(?:\s+yap|\s+olarak|$)/i);
      if (city) widget.data.city = city[1];
    }
    const position = /saga/.test(text) ? { x: 12 - widget.w, y: target.y } : /sola/.test(text) ? { x: 0, y: target.y } : /asagi/.test(text) ? { x: target.x, y: target.y + 2 } : /yukari/.test(text) ? { x: target.x, y: Math.max(0, target.y - 2) } : undefined;
    const definition = validateWidget(widget);
    if (!position && JSON.stringify(definition) === JSON.stringify(validateWidget(target))) throw new Error('Bu değişikliği anlayamadım. Örneğin rengini değiştir, büyüt, ilerleme çubuğu ekle veya metni güncelle.');
    return { action: 'update', targetId: target.id, widget: definition, position };
  }
  let widget;
  if (/geri say|kalan sure|kac gun|sayac|countdown/.test(text)) {
    const date = parseDate(input, now);
    if (!date) return { action: 'clarify', message: 'Geri sayım hangi tarih ve saate kadar olsun? Örneğin 15 Ocak 2027, 09:00.' };
    const title = /final/.test(text) ? 'Final sınavı' : /dogum/.test(text) ? 'Doğum günü' : /sinav/.test(text) ? 'Sınav' : 'Geri sayım';
    widget = makeWidget('countdown', titleFrom(input, title), { target: date, progress: /ilerleme/.test(text), start: now.toISOString() });
  } else if (/yapilacak|gorev|todo|alisveris|liste/.test(text)) {
    const content = input.split(':').slice(1).join(':').trim();
    const items = content ? splitItems(content).map(item => ({ text: item, done: false })) : [];
    widget = makeWidget('todo', titleFrom(input, /alisveris/.test(text) ? 'Alışveriş listem' : 'Yapılacaklarım'), { items });
  } else if (/hava durumu|sicaklik|weather/.test(text)) {
    const city = input.replace(/hava durumu|sıcaklık|weather|göster|ekle|koy|kutusu|widget|için|[?]/gi, '').trim() || 'İstanbul';
    widget = makeWidget('weather', city + ' hava durumu', { city });
  } else if (/grafik|chart|istatistik/.test(text)) {
    const values = [...input.matchAll(/([\p{L}\s]+?)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/gu)].map(match => ({ label: match[1].replace(/grafik|oluştur|göster|ekle/gi, '').trim().slice(0, 40) || 'Değer', value: Number(match[2].replace(',', '.')) }));
    if (!values.length) return { action: 'clarify', message: 'Grafikte hangi değerleri göstereyim? Örneğin Pazartesi 3, Salı 5, Çarşamba 2.' };
    widget = makeWidget('chart', titleFrom(input, 'Veri grafiği'), { values });
  } else if (/https?:\/\/|baglanti|link/.test(text)) {
    const url = input.match(/https?:\/\/[^\s]+/i)?.[0];
    if (!url) return { action: 'clarify', message: 'Bağlantının https:// ile başlayan adresi nedir?' };
    widget = makeWidget('link', titleFrom(input, new URL(url).hostname), { url, description: 'Hızlı erişim bağlantısı' });
  } else if (/\bsaat\b|dunya saati|clock/.test(text)) {
    const zones = { londra: 'Europe/London', istanbul: 'Europe/Istanbul', ankara: 'Europe/Istanbul', tokyo: 'Asia/Tokyo', 'new york': 'America/New_York', paris: 'Europe/Paris', berlin: 'Europe/Berlin' };
    const city = Object.keys(zones).find(city => text.includes(city));
    widget = makeWidget('clock', city ? city.charAt(0).toUpperCase() + city.slice(1) + ' saati' : 'Yerel saat', { zone: city ? zones[city] : 'Europe/Istanbul' });
  } else if (/\bnot\b|hatirlat|yaz|notum/.test(text)) {
    const content = input.includes(':') ? input.slice(input.indexOf(':') + 1).trim() : input.replace(/^(bir )?not (ekle|yaz|oluştur)\s*/i, '').trim();
    widget = makeWidget('note', titleFrom(input, 'Notum'), { text: content || 'Notunu buraya yazabilirsin.' });
  } else {
    throw new Error('Bir not, liste, geri sayım, saat, hava durumu, bağlantı veya grafik isteyebilirsin. Daha ayrıntılı istekler için Ayarlar’dan Gemini anahtarı ekle.');
  }
  const color = colorFor(text);
  if (color) widget.color = color;
  return { action: 'create', widget: validateWidget(widget) };
}

const schema = {
  type: 'object', properties: {
    action: { type: 'string', enum: ['create', 'update', 'delete', 'clarify'] },
    message: { type: 'string' },
    targetId: { type: 'string' },
    widget: { type: 'object', properties: {
      type: { type: 'string', enum: Object.keys(TYPES) }, title: { type: 'string' },
      color: { type: 'string', enum: COLORS }, w: { type: 'integer' }, h: { type: 'integer' },
      data: { type: 'object', properties: {
        text: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, done: { type: 'boolean' } }, required: ['text', 'done'] } },
        target: { type: 'string' }, start: { type: 'string' }, progress: { type: 'boolean' }, zone: { type: 'string' }, city: { type: 'string' }, url: { type: 'string' }, description: { type: 'string' },
        values: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'number' } }, required: ['label', 'value'] } }
      } }
    }, required: ['type', 'title', 'color', 'w', 'h', 'data'] },
    position: { type: 'object', properties: { x: { type: 'integer' }, y: { type: 'integer' } }, required: ['x', 'y'] }
  }, required: ['action']
};

export function validateDecision(result, widgets) {
  if (!result || !['create', 'update', 'delete', 'clarify'].includes(result.action)) throw new Error('Yapay zekâ geçerli bir işlem önermedi.');
  if (result.action === 'clarify') {
    if (typeof result.message !== 'string' || !result.message.trim() || result.message.length > 500) throw new Error('Yapay zekâ geçerli bir soru oluşturmadı.');
    return { action: 'clarify', message: result.message.trim() };
  }
  if (result.action !== 'create' && !widgets.some(widget => widget.id === result.targetId)) throw new Error('İşlem yapılacak kutu bulunamadı.');
  const output = { action: result.action, targetId: result.targetId };
  if (result.action !== 'delete') output.widget = validateWidget(result.widget);
  if (result.position && Number.isInteger(result.position.x) && Number.isInteger(result.position.y) && result.position.x >= 0 && result.position.x < 12 && result.position.y >= 0 && result.position.y < 100) output.position = result.position;
  return output;
}

export async function generateIntent(input, widgets, selectedId, key, fetcher = fetch) {
  if (!key) return validateDecision(localIntent(input, widgets, selectedId), widgets);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const instructions = 'Türkçe kişisel tuval için JSON karar üret. Kullanıcı isteğini mevcut katalogla eşleştir. HTML/JS üretme. Gerekli bilgi eksikse action=clarify ve Türkçe message alanıyla tek bir açıklayıcı soru sor; tarih veya veri uydurma. Tarihleri ISO 8601 olarak ver. note: text; todo: items[{text,done}]; countdown: target,start,progress; clock: zone (IANA); weather: city; link: url,description; chart: values[{label,value}]. w 3-12, h 2-6. Varsayılan 4x2, todo 4x3, chart 6x3. Renkler yellow,green,purple,blue,pink,white. Update için mevcut verileri koru; delete için targetId ver. Sadece gerçek kutu kimliği kullan. Seçili kutu varsa değişiklikler ona uygulanır.';
    const response = await fetcher('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: instructions }] }, contents: [{ parts: [{ text: JSON.stringify({ request: input, today: new Date().toISOString(), widgets, selectedId }) }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: schema } })
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'Gemini kullanım sınırına ulaşıldı. Biraz sonra tekrar dene.' : response.status === 401 || response.status === 403 ? 'Gemini anahtarı veya erişim izni geçersiz. Ayarları kontrol et.' : 'Gemini isteği başarısız oldu (HTTP ' + response.status + ').');
    const payload = await response.json();
    const raw = payload.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text).join('');
    if (!raw) throw new Error('Gemini boş çıktı döndürdü.');
    let decision;
    try { decision = JSON.parse(raw); } catch { throw new Error('Gemini çıktısı geçerli JSON değil. Tekrar dene.'); }
    return validateDecision(decision, widgets);
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Yapay zekâ yanıtı zaman aşımına uğradı. Tekrar dene.');
    if (error instanceof TypeError) throw new Error('Gemini bağlantısı kurulamadı. İnternet bağlantını kontrol et.');
    throw error;
  } finally { clearTimeout(timer); }
}
