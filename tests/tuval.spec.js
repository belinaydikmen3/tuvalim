import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

async function send(page, intent) {
  await page.getByRole('textbox', { name: 'Ne yapmak istersin?' }).fill(intent);
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
}
async function create(page, intent) {
  await send(page, intent);
  await expect(page.getByText('Saklayayım mı?', { exact: true })).toBeVisible();
  await expect(page.locator('.widget.preview')).toHaveCount(1);
  await page.getByRole('button', { name: 'Evet, sabitle' }).click();
}
async function login(page, user) {
  await page.getByLabel('Kullanıcı adı').fill(user);
  await page.getByRole('button', { name: 'Tuvalime gir' }).click();
}
test('Z1–Z7: boş tuval, önizleme, reddetme, düzenleme, sürükleme, boyut, silme ve kullanıcı izolasyonu', async ({ page }) => {
  mkdirSync('screenshots', { recursive: true });
  await page.goto('/');
  await login(page, 'Belinay');
  await expect(page.locator('.widget')).toHaveCount(0);
  await expect(page.getByText('Boş bir tuval.')).toBeVisible();
  await page.screenshot({ path: 'screenshots/bos-tuval.png' });
  await create(page, 'Final sınavıma 15 Ocak 2027 09:00 geri sayım koy');
  await create(page, 'Yapılacaklarım: ders çalış, kitap oku, proje bitir');
  await create(page, 'Not ekle: Bugün küçük bir adım at.');
  await create(page, 'Grafik: Pazartesi 3, Salı 5, Çarşamba 2');
  await expect(page.locator('.widget')).toHaveCount(4);
  await page.screenshot({ path: 'screenshots/dolu-tuval.png' });
  await send(page, 'Londra saat göster');
  await expect(page.locator('.widget.preview')).toHaveCount(1);
  await page.getByRole('button', { name: 'Hayır', exact: true }).click();
  await expect(page.locator('.widget')).toHaveCount(4);
  const card = page.locator('.widget[data-type="countdown"]');
  const before = await card.boundingBox();
  const drag = await card.getByRole('button', { name: 'Taşı', exact: true }).boundingBox();
  await page.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2);
  await page.mouse.down();
  const cell = (await page.locator('#grid').boundingBox()).width / 12;
  await page.mouse.move(drag.x + drag.width / 2 + cell * 6, drag.y + drag.height / 2 + 264, { steps: 12 });
  await page.mouse.up();
  const moved = await card.boundingBox();
  expect(moved.y).toBeGreaterThan(before.y);
  const resize = await card.getByRole('button', { name: 'Boyutlandır' }).boundingBox();
  await page.mouse.move(resize.x + resize.width / 2, resize.y + resize.height / 2);
  await page.mouse.down();
  await page.mouse.move(resize.x + resize.width / 2 + 170, resize.y + resize.height / 2 + 88, { steps: 10 });
  await page.mouse.up();
  const resized = await card.boundingBox();
  expect(resized.width).toBeGreaterThan(moved.width);
  await card.getByRole('button', { name: 'Final sınavı düzenle' }).click();
  await send(page, 'İlerleme çubuğu ekle');
  await expect(page.locator('.widget.preview .progress-track')).toBeVisible();
  await page.getByRole('button', { name: 'Evet, sabitle' }).click();
  await expect(card.locator('.progress-track')).toBeVisible();
  await page.locator('.widget[data-type="note"]').getByRole('button', { name: 'Notum sil' }).click();
  await page.getByRole('button', { name: 'Evet, sil' }).click();
  await expect(page.locator('.widget')).toHaveCount(3);
  const saved = await card.evaluate(node => [node.style.gridColumn, node.style.gridRow]);
  await page.reload();
  await expect(page.locator('.widget')).toHaveCount(3);
  expect(await card.evaluate(node => [node.style.gridColumn, node.style.gridRow])).toEqual(saved);
  await page.getByRole('button', { name: 'Çıkış', exact: true }).click();
  await login(page, 'Başka kullanıcı');
  await expect(page.locator('.widget')).toHaveCount(0);
  await page.getByRole('button', { name: 'Çıkış', exact: true }).click();
  await login(page, 'Belinay');
  await expect(page.locator('.widget')).toHaveCount(3);
});
test('Z9: bozuk API sonucu ve bağlantı hatası tuvali korur', async ({ page }) => {
  await page.goto('/');
  await login(page, 'Hata testi');
  await create(page, 'Not ekle: korunacak veri');
  await page.getByRole('button', { name: 'Ayarlar' }).click();
  await page.getByLabel('Gemini API anahtarı').fill('test-key');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await page.route('https://generativelanguage.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'bozuk json' }] } }] }) }));
  await send(page, 'Yeni kutu');
  await expect(page.getByRole('alert')).toContainText('JSON');
  await expect(page.locator('.widget')).toHaveCount(1);
  await page.unroute('https://generativelanguage.googleapis.com/**');
  await page.route('https://generativelanguage.googleapis.com/**', route => route.fulfill({ status: 429, body: '{}' }));
  await send(page, 'Yeni kutu');
  await expect(page.getByRole('alert')).toContainText('kullanım sınırına');
  await expect(page.locator('.widget')).toHaveCount(1);
});
test('Eksik tarih isteği sohbet içinde tamamlanır', async ({ page }) => {
  await page.goto('/');
  await login(page, 'Sohbet testi');
  await send(page, 'Final sınavıma geri sayım koy');
  await expect(page.getByText('Geri sayım hangi tarih ve saate kadar olsun?', { exact: false })).toBeVisible();
  await expect(page.locator('.widget')).toHaveCount(0);
  await send(page, '15 Ocak 2027 09:00');
  await expect(page.locator('.widget.preview')).toHaveCount(1);
  await page.getByRole('button', { name: 'Evet, sabitle' }).click();
  await expect(page.locator('.widget-title')).toHaveText('Final sınavı');
});
test('Mobil tuvalde dokunarak taşıma ve boyutlandırma çalışır', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await login(page, 'Mobil test');
  await create(page, 'Not ekle: mobil tuval');
  const card = page.locator('.widget');
  const drag = card.getByRole('button', { name: 'Taşı', exact: true });
  const resize = card.getByRole('button', { name: 'Boyutlandır' });
  await expect(drag).toBeVisible();
  await expect(resize).toBeVisible();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  async function touchDrag(handle) {
    await handle.scrollIntoViewIfNeeded();
    const rect = await handle.boundingBox();
    const x = Math.round(rect.x + rect.width / 2);
    const y = Math.round(rect.y + rect.height / 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let dy = 11; dy <= 88; dy += 11) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await touchDrag(drag);
  await expect(card).toHaveCSS('grid-row-start', '2');
  await touchDrag(resize);
  await expect(card).toHaveCSS('grid-row-end', 'span 3');
});
test('Sabit tuval görsel snapshot testi', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tuvalim.v1.session', JSON.stringify({ name: 'Görsel test', id: 'snapshot' }));
    localStorage.setItem('tuvalim.v1.canvas.snapshot', JSON.stringify([
      { id: '1', type: 'note', title: 'Günün notu', color: 'yellow', w: 4, h: 2, x: 0, y: 0, data: { text: 'Bugün küçük bir adım at.' } },
      { id: '2', type: 'todo', title: 'Yapılacaklarım', color: 'green', w: 4, h: 3, x: 4, y: 0, data: { items: [{ text: 'Proje bitir', done: true }, { text: 'Kitap oku', done: false }] } },
      { id: '3', type: 'chart', title: 'Haftalık çalışma', color: 'purple', w: 4, h: 3, x: 8, y: 0, data: { values: [{ label: 'Pzt', value: 3 }, { label: 'Sal', value: 5 }, { label: 'Çar', value: 2 }] } },
      { id: '4', type: 'link', title: 'GitHub', color: 'pink', w: 4, h: 2, x: 0, y: 2, data: { url: 'https://github.com', description: 'Hızlı erişim' } }
    ]));
  });
  await page.goto('/');
  await expect(page.locator('.widget')).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#grid')).toHaveScreenshot('tuval.png', { animations: 'disabled' });
});
