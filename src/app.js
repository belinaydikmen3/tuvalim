import { TYPES, validateWidget, place, fits, safeUrl } from './widget.js';
import { generateIntent, MODEL } from './intent.js';

const app = document.querySelector('#app');
const prefix = 'tuvalim.v1.';
const previousPrefix = 'niyet.v1.';
const read = (key, fallback) => {
  try {
    const current = localStorage.getItem(prefix + key);
    if (current !== null) return JSON.parse(current) ?? fallback;
    const previous = localStorage.getItem(previousPrefix + key);
    if (previous !== null) {
      localStorage.setItem(prefix + key, previous);
      return JSON.parse(previous) ?? fallback;
    }
    return fallback;
  } catch { return fallback; }
};
const write = (key, value) => localStorage.setItem(prefix + key, JSON.stringify(value));
let user = read('session', null);
let widgets = [];
let pending = null;
let selected = null;
let busy = false;
let generation = 0;
let messages = [];
let key = '';
let lastError = '';
let clarification = '';
const weatherCache = new Map();
const examples = [
  'Final sınavıma 15 Ocak 2027 09:00 geri sayım koy',
  'Yapılacaklarım: ders çalış, kitap oku, proje bitir',
  'İstanbul hava durumu',
  'Not ekle: Bugün küçük bir adım at.',
];

function el(tag, className = '', content = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== '') element.textContent = content;
  return element;
}
function button(label, className, action, title = label) {
  const node = el('button', className, label);
  node.type = 'button';
  node.title = title;
  node.setAttribute('aria-label', title);
  node.addEventListener('click', action);
  return node;
}
function save(items = widgets) {
  try { write('canvas.' + user.id, items); widgets = items; return true; }
  catch { notify('Tarayıcı depolaması dolu veya kapalı. Değişiklik kaydedilemedi.', true); return false; }
}
function notify(text, error = false) {
  const status = document.querySelector('#toast');
  if (!status) return;
  status.textContent = text;
  status.className = 'toast visible' + (error ? ' error' : '');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => status.className = 'toast', 4200);
}
function load() {
  const stored = read('canvas.' + user.id, []);
  widgets = (Array.isArray(stored) ? stored : []).flatMap(item => {
    try {
      const clean = validateWidget(item);
      if (typeof item.id !== 'string' || !Number.isInteger(item.x) || !Number.isInteger(item.y) || item.x < 0 || item.y < 0 || item.x + clean.w > 12) return [];
      return [{ ...clean, id: item.id, x: item.x, y: item.y }];
    } catch { return []; }
  });
  key = read('key.' + user.id, '');
  pending = null; selected = null; busy = false; lastError = ''; clarification = '';
  messages = [{ role: 'assistant', text: 'Merhaba ' + user.name + '! Tuvaline ne eklemek istersin?' }];
}
function loginView() {
  app.innerHTML = `<main class="login-layout">
    <section class="login-illustration"><div class="brand"><span class="brand-mark">✳</span> tuvalim<span class="brand-dot">.</span></div>
      <div class="login-story"><span class="eyebrow">KENDİ ALANINI OLUŞTUR</span><h1>Bir fikirle<br>başlar<span>.</span></h1><p>Gününü, hedeflerini ve aklındakileri tek bir yerde bir araya getir. Söyle, önizle, sabitle.</p>
      <div class="illustration" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="illustration-card ic-one"><b>✳</b><span>Fikirlerin</span><i></i><i></i></div><div class="illustration-card ic-two"><b>◷</b><span>Hedeflerin</span><strong>12:30</strong></div><div class="illustration-card ic-three"><b>✓</b><span>Günün</span><i></i><i></i><i></i></div></div></div>
      <small>YZM301 · AI-native tuval</small>
    </section>
    <section class="login-form-area"><div class="login-form-wrap"><div class="mobile-brand brand"><span class="brand-mark">✳</span> tuvalim<span class="brand-dot">.</span></div>
      <span class="eyebrow">HOŞ GELDİN</span><h2>Tuvalin seni bekliyor.</h2><p>Kullanıcı adınla giriş yap ve kişisel alanını keşfet.</p>
      <form id="login-form"><label for="username">Kullanıcı adı</label><input id="username" autocomplete="username" placeholder="Örn. Belinay" required minlength="2" maxlength="40"><button class="primary login-submit" type="submit">Tuvalime gir <span>↗</span></button><p id="login-error" class="error-text" role="alert"></p></form>
      <div class="local-info"><span>⌁</span> Tuvalin bu tarayıcıda kullanıcı adına özel saklanır.</div>
    </div><footer>Kişisel çalışma alanın. Senin ritminle.</footer></section></main>`;
  document.querySelector('#login-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = document.querySelector('#username').value.trim();
    if (name.length < 2) { document.querySelector('#login-error').textContent = 'En az iki karakter gir.'; return; }
    try {
      user = { name, id: encodeURIComponent(name.normalize('NFKC').toLocaleLowerCase('tr-TR')) };
      write('session', user); load(); workspace();
    } catch { user = null; document.querySelector('#login-error').textContent = 'Tarayıcı depolaması kullanılamıyor.'; }
  });
}
function workspace() {
  app.innerHTML = `<header class="topbar"><a class="brand" href="#" aria-label="Tuvalim ana sayfa"><span class="brand-mark">✳</span> tuvalim<span class="brand-dot">.</span></a><div class="top-title">Çalışma alanım</div><div class="top-actions"><button id="settings" class="outline small">⚙ <span>Ayarlar</span></button><div id="avatar" class="avatar"></div><button id="logout" class="outline small">Çıkış</button></div></header>
    <main class="workspace"><section class="canvas-section"><div class="canvas-heading"><div><p class="eyebrow">KİŞİSEL ÇALIŞMA ALANI</p><h1>Benim tuvalim<span>.</span></h1><p class="subtitle" id="canvas-caption"></p></div><div class="canvas-meta"><span class="save-indicator"><i></i> Yerel kayıt</span><span id="widget-count"></span></div></div>
    <div class="canvas-scroll"><div id="grid" class="grid" aria-label="Kişisel tuval"></div></div><div class="canvas-footer">⌘ &nbsp; Kutuları sürükle, köşeden boyutlandır ve kendi düzenini oluştur.</div></section>
    <aside class="assistant-panel"><div class="assistant-header"><div class="assistant-logo">✳</div><div><h2>Tuval asistanı</h2><p id="engine"></p></div></div><div id="conversation" class="conversation" aria-live="polite"></div>
    <div id="approval" class="approval"></div><div id="composer" class="composer"><div id="selection" class="selection"></div><form id="intent-form"><label for="intent" class="sr-only">Ne yapmak istersin?</label><textarea id="intent" placeholder="Tuvaline ne eklemek istersin?" rows="3" maxlength="1000" required></textarea><div class="composer-actions"><button type="button" id="voice" class="icon-button" title="Sesle yaz" aria-label="Sesle yaz">♩</button><span>Enter ile gönder</span><button id="send" class="send" aria-label="Gönder" type="submit">↑</button></div></form><p class="composer-foot">Önizle, onayla, tuvaline sabitle.</p></div></aside></main>
    <div id="toast" class="toast" role="status"></div><dialog id="settings-dialog"><form method="dialog" class="dialog-inner"><div class="dialog-top"><h2>Asistan ayarları</h2><button value="cancel" class="icon-button" aria-label="Kapat">×</button></div><p>Gemini ile daha geniş doğal dil desteği kullan. Anahtarını yalnızca bu tarayıcıda saklarız.</p><label for="api-key">Gemini API anahtarı</label><input id="api-key" type="password" autocomplete="off" placeholder="API anahtarını gir"><p class="help">Model: <strong>${MODEL}</strong> · <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">API anahtarı al ↗</a></p><p class="help">Anahtar olmadan yerel komut motoru çalışır. Gemini açıkken isteğin ve tuvaldeki kutuların Google'a gönderilir.</p><button id="save-key" class="primary" value="save">Kaydet</button></form></dialog>`;
  document.querySelector('#avatar').textContent = user.name.slice(0, 1).toLocaleUpperCase('tr-TR');
  document.querySelector('#avatar').title = user.name;
  document.querySelector('#logout').onclick = () => {
    generation++; localStorage.removeItem(prefix + 'session'); localStorage.removeItem(previousPrefix + 'session'); user = null; loginView();
  };
  document.querySelector('#settings').onclick = () => { document.querySelector('#api-key').value = key; document.querySelector('#settings-dialog').showModal(); };
  document.querySelector('#save-key').onclick = event => {
    event.preventDefault();
    try { key = document.querySelector('#api-key').value.trim(); write('key.' + user.id, key); document.querySelector('#settings-dialog').close(); updateEngine(); notify(key ? 'Gemini bağlantısı ayarlandı.' : 'Yerel komut motoru etkin.'); }
    catch { notify('Ayar kaydedilemedi.', true); }
  };
  document.querySelector('#intent-form').onsubmit = event => { event.preventDefault(); submit(); };
  document.querySelector('#intent').onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (!busy && !pending) submit(); }
  };
  document.querySelector('#voice').onclick = voiceInput;
  updateEngine(); render();
}
function updateEngine() {
  document.querySelector('#engine').textContent = key ? '● Gemini bağlı' : '● Yerel komut motoru';
}
function voiceInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { notify('Tarayıcın sesli girişi desteklemiyor. Yazılı giriş kullanabilirsin.', true); return; }
  try {
    const recognition = new Recognition();
    recognition.lang = 'tr-TR';
    recognition.onresult = event => { document.querySelector('#intent').value = event.results[0][0].transcript; };
    recognition.onerror = () => notify('Ses algılanamadı. Mikrofon iznini kontrol et.', true);
    recognition.start(); notify('Dinliyorum…');
  } catch { notify('Mikrofon başlatılamadı.', true); }
}
function render() {
  renderGrid(); renderConversation(); renderApproval(); renderSelection();
  document.querySelector('#canvas-caption').textContent = widgets.length ? 'İhtiyaçlarınla şekillenen kişisel alanın.' : 'Her şey bir niyetle başlar.';
  document.querySelector('#widget-count').textContent = widgets.length + ' kutu';
}
function renderConversation() {
  const container = document.querySelector('#conversation');
  container.replaceChildren();
  for (const message of messages) {
    const row = el('div', 'message ' + message.role);
    if (message.role === 'assistant') row.append(el('span', 'message-icon', '✳'));
    row.append(el('p', '', message.text)); container.append(row);
  }
  if (messages.length === 1 && !widgets.length) {
    const box = el('div', 'examples');
    box.append(el('p', 'eyebrow', 'BİR FİKİRLE BAŞLA'));
    examples.forEach(example => box.append(button(example, 'example', () => { document.querySelector('#intent').value = example; document.querySelector('#intent').focus(); })));
    container.append(box);
  }
  if (busy) container.append(el('div', 'thinking', '✳  Kutu hazırlanıyor…'));
  if (lastError) { const error = el('p', 'inline-error', lastError); error.setAttribute('role', 'alert'); container.append(error); }
  container.scrollTop = container.scrollHeight;
}
function renderSelection() {
  const area = document.querySelector('#selection');
  area.replaceChildren();
  const widget = widgets.find(item => item.id === selected);
  if (clarification || widget) {
    area.append(el('span', '', clarification ? 'Ek bilgi bekleniyor' : 'Düzenleniyor: ' + widget.title), button('×', 'icon-button', () => { selected = null; clarification = ''; render(); }, 'Seçimi kaldır'));
    area.classList.add('active');
  } else area.classList.remove('active');
  document.querySelector('#send').disabled = busy || Boolean(pending);
  document.querySelector('#intent').disabled = busy || Boolean(pending);
}
async function submit() {
  const input = document.querySelector('#intent');
  const answer = input.value.trim();
  if (!answer || busy || pending) return;
  const request = clarification ? clarification + '\n' + answer : answer;
  const current = ++generation;
  messages.push({ role: 'user', text: answer });
  input.value = ''; busy = true; lastError = ''; render();
  try {
    const decision = await generateIntent(request, widgets, selected, key);
    if (current !== generation) return;
    if (decision.action === 'clarify') {
      clarification = request;
      messages.push({ role: 'assistant', text: decision.message });
    } else {
      clarification = '';
      preview(decision);
    }
  } catch (error) {
    if (current !== generation) return;
    lastError = error.message || 'Bir sorun oluştu. Yeniden dene.';
    input.value = answer;
  } finally {
    if (current === generation) { busy = false; render(); }
  }
}
function preview(decision) {
  const target = widgets.find(item => item.id === decision.targetId);
  if (decision.action === 'delete') {
    pending = { ...decision, title: target.title };
    messages.push({ role: 'assistant', text: '“' + target.title + '” kutusunu silebilirim. Onaylıyor musun?' });
  } else {
    const id = target?.id || crypto.randomUUID();
    const candidate = place({ ...decision.widget, id }, widgets, decision.position || target || { x: 0, y: 0 });
    pending = { ...decision, candidate };
    messages.push({ role: 'assistant', text: '“' + candidate.title + '” için bir önizleme hazırladım. Saklayayım mı?' });
  }
  render();
}
function renderApproval() {
  const area = document.querySelector('#approval');
  area.replaceChildren(); area.classList.toggle('active', Boolean(pending));
  if (!pending) return;
  area.append(el('p', '', pending.action === 'delete' ? 'Kutuyu silmek istiyor musun?' : 'Saklayayım mı?'));
  const actions = el('div', 'approval-actions');
  actions.append(button('Hayır', 'outline', () => decide(false)), button(pending.action === 'delete' ? 'Evet, sil' : 'Evet, sabitle', 'primary', () => decide(true)));
  area.append(actions);
}
function decide(accepted) {
  if (!pending) return;
  if (accepted) {
    let updated;
    if (pending.action === 'create') updated = [...widgets, pending.candidate];
    else if (pending.action === 'update') updated = widgets.map(item => item.id === pending.targetId ? pending.candidate : item);
    else updated = widgets.filter(item => item.id !== pending.targetId);
    if (!save(updated)) return;
    messages.push({ role: 'assistant', text: pending.action === 'delete' ? 'Kutu silindi.' : 'Kaydedildi! Tuvalin güncellendi.' });
  } else messages.push({ role: 'assistant', text: 'Tamam, önizlemeyi kaldırdım.' });
  selected = null; pending = null; render();
}
function renderGrid() {
  const grid = document.querySelector('#grid');
  grid.replaceChildren();
  const visible = widgets.filter(item => !(pending?.action === 'update' && item.id === pending.targetId));
  if (pending?.candidate) visible.push(pending.candidate);
  grid.style.setProperty('--rows', Math.max(7, ...visible.map(item => item.y + item.h)));
  if (!visible.length) {
    const empty = el('div', 'empty-state');
    empty.append(el('div', 'empty-symbol', '✳'), el('h2', '', 'Boş bir tuval.'), el('p', '', 'Asistana bir isteğini anlat. İlk kutunu birlikte oluşturalım.'));
    empty.append(button('İlk kutumu oluştur ↗', 'outline', () => document.querySelector('#intent').focus()));
    grid.append(empty);
  }
  for (const widget of visible) grid.append(renderWidget(widget, pending?.candidate?.id === widget.id));
}
function renderWidget(widget, isPreview) {
  const card = el('article', 'widget ' + widget.color + (isPreview ? ' preview' : '') + (selected === widget.id ? ' selected' : ''));
  card.dataset.id = widget.id; card.dataset.type = widget.type;
  card.style.gridColumn = (widget.x + 1) + ' / span ' + widget.w;
  card.style.gridRow = (widget.y + 1) + ' / span ' + widget.h;
  const header = el('div', 'widget-header');
  const tag = el('span', 'type-tag', TYPES[widget.type].icon + '  ' + TYPES[widget.type].label);
  header.append(tag);
  if (isPreview) header.append(el('span', 'preview-tag', 'Önizleme'));
  else {
    const actions = el('div', 'widget-actions');
    actions.append(button('⠿', 'icon-button drag-handle', () => {}, 'Taşı'), button('✎', 'icon-button', () => {
      if (busy || pending) return;
      selected = widget.id; clarification = ''; render(); document.querySelector('#intent').focus();
    }, widget.title + ' düzenle'), button('×', 'icon-button', () => { if (!busy && !pending) preview({ action: 'delete', targetId: widget.id }); }, widget.title + ' sil'));
    actions.querySelector('.drag-handle').onpointerdown = event => drag(event, widget, card, false);
    actions.querySelector('.drag-handle').onkeydown = event => keyboardMove(event, widget, false);
    header.append(actions);
  }
  card.append(header, el('h3', 'widget-title', widget.title));
  const body = el('div', 'widget-body');
  const data = widget.data;
  if (widget.type === 'note') body.append(el('p', 'note-text', data.text));
  if (widget.type === 'todo') {
    const total = data.items.length;
    const done = data.items.filter(item => item.done).length;
    body.append(el('p', 'task-status', done + ' / ' + total + ' tamamlandı'));
    data.items.forEach((item, index) => {
      const row = el('label', 'task' + (item.done ? ' done' : ''));
      const checkbox = el('input'); checkbox.type = 'checkbox'; checkbox.checked = item.done; checkbox.disabled = isPreview;
      checkbox.onchange = () => {
        const updated = widgets.map(box => box.id === widget.id ? { ...box, data: { items: box.data.items.map((task, i) => i === index ? { ...task, done: checkbox.checked } : task) } } : box);
        save(updated); render();
      };
      row.append(checkbox, el('span', '', item.text)); body.append(row);
    });
    if (!isPreview) {
      const form = el('form', 'task-add'); const input = el('input'); input.placeholder = 'Yeni görev…'; input.maxLength = 150; input.setAttribute('aria-label', 'Yeni görev');
      const add = el('button', 'icon-button', '+'); add.type = 'submit'; add.setAttribute('aria-label', 'Görev ekle');
      form.append(input, add); form.onsubmit = event => {
        event.preventDefault();
        if (!input.value.trim() || data.items.length >= 30) return;
        save(widgets.map(box => box.id === widget.id ? { ...box, data: { items: [...data.items, { text: input.value.trim(), done: false }] } } : box)); render();
      }; body.append(form);
    }
  }
  if (widget.type === 'countdown') {
    const time = el('div', 'countdown-value'); time.dataset.target = data.target; body.append(time);
    body.append(el('span', 'muted', new Date(data.target).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })));
    if (data.progress) {
      const track = el('div', 'progress-track'); const fill = el('div', 'progress-fill');
      fill.dataset.start = data.start || new Date().toISOString(); fill.dataset.end = data.target;
      track.append(fill); body.append(track);
    }
  }
  if (widget.type === 'clock') {
    const time = el('div', 'clock-value'); time.dataset.zone = data.zone;
    body.append(time, el('span', 'muted', data.zone.replaceAll('_', ' ')));
  }
  if (widget.type === 'weather') renderWeather(body, data.city);
  if (widget.type === 'link') {
    const link = el('a', 'widget-link', 'Bağlantıyı aç ↗'); link.href = safeUrl(data.url); link.target = '_blank'; link.rel = 'noopener noreferrer';
    body.append(el('p', 'note-text', data.description), link);
  }
  if (widget.type === 'chart') {
    const maximum = Math.max(1, ...data.values.map(item => item.value));
    const chart = el('div', 'bar-chart');
    data.values.forEach(item => {
      const column = el('div', 'bar-column');
      const bar = el('div', 'bar'); bar.style.height = Math.max(3, item.value / maximum * 100) + '%'; bar.title = item.label + ': ' + item.value;
      const track = el('div', 'bar-area'); track.append(bar);
      column.append(el('b', '', String(item.value)), track, el('span', '', item.label)); chart.append(column);
    });
    body.append(chart);
  }
  card.append(body);
  if (!isPreview) {
    const resize = button('⌟', 'resize-handle', () => {}, 'Boyutlandır');
    resize.onpointerdown = event => drag(event, widget, card, true);
    resize.onkeydown = event => keyboardMove(event, widget, true);
    card.append(resize);
  }
  queueMicrotask(tick);
  return card;
}
function keyboardMove(event, widget, resize) {
  const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!delta || pending || busy) return;
  event.preventDefault();
  const next = resize ? { ...widget, w: Math.min(12 - widget.x, Math.max(3, widget.w + delta[0])), h: Math.min(6, Math.max(2, widget.h + delta[1])) } : { ...widget, x: widget.x + delta[0], y: widget.y + delta[1] };
  if (fits(next, widgets)) { save(widgets.map(item => item.id === widget.id ? next : item)); render(); }
}
function drag(event, widget, card, resize) {
  if (busy || pending) return;
  event.preventDefault();
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  const grid = document.querySelector('#grid');
  const cellWidth = (grid.clientWidth + 12) / 12;
  const cellHeight = 88;
  const origin = { x: event.clientX, y: event.clientY };
  let next = widget;
  card.classList.add('dragging');
  const move = event => {
    const dx = Math.round((event.clientX - origin.x) / cellWidth);
    const dy = Math.round((event.clientY - origin.y) / cellHeight);
    const proposed = resize ? { ...widget, w: Math.min(12 - widget.x, Math.max(3, widget.w + dx)), h: Math.min(6, Math.max(2, widget.h + dy)) } : { ...widget, x: Math.min(12 - widget.w, Math.max(0, widget.x + dx)), y: Math.max(0, widget.y + dy) };
    if (!fits(proposed, widgets)) return;
    next = proposed;
    card.style.gridColumn = (next.x + 1) + ' / span ' + next.w;
    card.style.gridRow = (next.y + 1) + ' / span ' + next.h;
    grid.style.setProperty('--rows', Math.max(7, next.y + next.h, ...widgets.map(item => item.y + item.h)));
  };
  const finish = event => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', finish);
    handle.removeEventListener('pointercancel', finish);
    if (event.type === 'pointerup') save(widgets.map(item => item.id === widget.id ? next : item));
    render();
  };
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish);
}
async function renderWeather(container, city) {
  container.append(el('p', 'muted', 'Hava durumu yükleniyor…'));
  try {
    if (!weatherCache.has(city)) {
      weatherCache.set(city, (async () => {
        const geo = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=tr', { signal: AbortSignal.timeout(10000) });
        if (!geo.ok) throw new Error();
        const location = (await geo.json()).results?.[0];
        if (!location) throw new Error();
        const forecast = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + location.latitude + '&longitude=' + location.longitude + '&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto', { signal: AbortSignal.timeout(10000) });
        if (!forecast.ok) throw new Error();
        const current = (await forecast.json()).current;
        if (!current || !Number.isFinite(current.temperature_2m)) throw new Error();
        return current;
      })());
    }
    const data = await weatherCache.get(city);
    if (!container.isConnected) return;
    const condition = data.weather_code === 0 ? 'Açık' : data.weather_code <= 3 ? 'Bulutlu' : data.weather_code <= 48 ? 'Sisli' : data.weather_code <= 67 ? 'Yağışlı' : data.weather_code <= 77 ? 'Karlı' : 'Yağışlı';
    container.replaceChildren(el('div', 'weather-value', (data.weather_code === 0 ? '☀ ' : '☁ ') + Math.round(data.temperature_2m) + '°'), el('p', 'muted', condition + ' · Rüzgâr ' + data.wind_speed_10m + ' km/sa'));
  } catch {
    weatherCache.delete(city);
    if (container.isConnected) container.replaceChildren(el('p', 'muted', 'Hava durumu şu an alınamıyor.'), button('Tekrar dene', 'outline small', () => { container.replaceChildren(); renderWeather(container, city); }));
  }
}
function tick() {
  const now = Date.now();
  document.querySelectorAll('[data-target]').forEach(element => {
    const seconds = Math.max(0, Math.floor((Date.parse(element.dataset.target) - now) / 1000));
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds % 86400 / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    element.textContent = seconds ? days + 'g ' + String(hours).padStart(2, '0') + 's ' + String(minutes).padStart(2, '0') + 'dk' : 'Süre doldu!';
  });
  document.querySelectorAll('[data-zone]').forEach(element => {
    element.textContent = new Intl.DateTimeFormat('tr-TR', { timeZone: element.dataset.zone, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now);
  });
  document.querySelectorAll('[data-start][data-end]').forEach(element => {
    const start = Date.parse(element.dataset.start); const end = Date.parse(element.dataset.end);
    element.style.width = Math.min(100, Math.max(0, (now - start) / Math.max(1, end - start) * 100)) + '%';
  });
}
setInterval(tick, 1000);
if (user && typeof user.id === 'string' && typeof user.name === 'string') { load(); workspace(); }
else loginView();
