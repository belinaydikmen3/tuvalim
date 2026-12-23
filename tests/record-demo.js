import { chromium, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const url = process.argv[2] || 'https://belinaydikmen3.github.io/tuvalim/';
mkdirSync('artifacts', { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  timezoneId: 'Europe/Istanbul',
  recordVideo: { dir: 'artifacts', size: { width: 1440, height: 900 } },
});
await context.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const caption = document.createElement('div');
    caption.id = 'demo-caption';
    caption.style.cssText = 'position:fixed;z-index:1000;bottom:20px;left:50%;transform:translateX(-50%);background:#282437;color:#fff;padding:12px 22px;border-radius:10px;font:600 17px system-ui;box-shadow:0 5px 22px #2224;pointer-events:none;text-align:center;max-width:90%';
    document.body.append(caption);
    const cursor = document.createElement('div');
    cursor.style.cssText = 'position:fixed;z-index:1001;width:20px;height:20px;border:2px solid #5746d4;border-radius:50%;background:#9d8cfb44;pointer-events:none;transform:translate(-50%,-50%);display:none';
    document.body.append(cursor);
    document.addEventListener('mousemove', event => {
      cursor.style.display = 'block';
      cursor.style.left = event.clientX + 'px';
      cursor.style.top = event.clientY + 'px';
    });
  });
});
const page = await context.newPage();
const wait = ms => page.waitForTimeout(ms);
const caption = async text => page.locator('#demo-caption').evaluate((node, value) => node.textContent = value, text);
const click = async locator => { await locator.hover(); await wait(350); await locator.click(); };
const request = async text => {
  const input = page.getByRole('textbox', { name: 'Ne yapmak istersin?' });
  await input.click();
  await input.pressSequentially(text, { delay: 24 });
  await wait(800);
  await click(page.getByRole('button', { name: 'Gönder', exact: true }));
};
const create = async (text, explanation) => {
  await caption(explanation);
  await request(text);
  await expect(page.locator('.widget.preview')).toHaveCount(1);
  await wait(2300);
  await click(page.getByRole('button', { name: 'Evet, sabitle' }));
  await wait(2200);
};
try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await caption('Tuvalim · YZM301 AI-native kişisel tuval');
  await wait(3500);
  await page.getByLabel('Kullanıcı adı').pressSequentially('Belinay', { delay: 120 });
  await click(page.getByRole('button', { name: 'Tuvalime gir' }));
  await caption('Kullanıcıya özel, tamamen boş tuval');
  await expect(page.locator('.widget')).toHaveCount(0);
  await wait(3500);
  await caption('Eksik bilgi varsa asistan soru sorar');
  await request('Final sınavıma geri sayım koy');
  await expect(page.getByText('Geri sayım hangi tarih ve saate kadar olsun?', { exact: false })).toBeVisible();
  await wait(2500);
  await create('15 Ocak 2027 09:00', 'Niyetten JSON kutu: önce önizleme, sonra onay');
  await create('Yapılacaklarım: ders çalış, kitap oku, proje bitir', 'İkinci kutu: etkileşimli görev listesi');
  await click(page.getByRole('checkbox', { name: 'ders çalış' }));
  await wait(1200);
  await create('Not ekle: Bugün küçük bir adım at.', 'Üçüncü kutu: kişisel not');
  await create('Grafik: Pazartesi 3, Salı 5, Çarşamba 2', 'Dördüncü kutu: sayısal veri grafiği');
  await caption('Hayır seçildiğinde önizleme kaybolur');
  await request('Londra saat göster');
  await expect(page.locator('.widget.preview')).toHaveCount(1);
  await wait(2000);
  await click(page.getByRole('button', { name: 'Hayır', exact: true }));
  await expect(page.locator('.widget')).toHaveCount(4);
  await wait(2000);
  const card = page.locator('.widget[data-type="countdown"]');
  await caption('Taşıma tutamacıyla kutuyu yeni konuma sürükle');
  const drag = await card.getByRole('button', { name: 'Taşı', exact: true }).boundingBox();
  const cell = (await page.locator('#grid').boundingBox()).width / 12;
  await page.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2);
  await wait(600);
  await page.mouse.down();
  await page.mouse.move(drag.x + drag.width / 2 + cell * 6, drag.y + drag.height / 2 + 264, { steps: 45 });
  await page.mouse.up();
  await wait(2800);
  await caption('Sağ alt köşeden kutuyu büyüt');
  const resize = await card.getByRole('button', { name: 'Boyutlandır' }).boundingBox();
  await page.mouse.move(resize.x + resize.width / 2, resize.y + resize.height / 2);
  await wait(600);
  await page.mouse.down();
  await page.mouse.move(resize.x + resize.width / 2 + 170, resize.y + resize.height / 2 + 88, { steps: 35 });
  await page.mouse.up();
  await wait(2600);
  await caption('Var olan kutuyu doğal dilde iyileştir');
  await click(card.getByRole('button', { name: 'Final sınavı düzenle' }));
  await request('İlerleme çubuğu ekle');
  await expect(page.locator('.widget.preview .progress-track')).toBeVisible();
  await wait(2500);
  await click(page.getByRole('button', { name: 'Evet, sabitle' }));
  await wait(2300);
  await caption('Kutuyu silmek için onay ver');
  await click(page.locator('.widget[data-type="note"]').getByRole('button', { name: 'Notum sil' }));
  await wait(1800);
  await click(page.getByRole('button', { name: 'Evet, sil' }));
  await expect(page.locator('.widget')).toHaveCount(3);
  await wait(2500);
  const before = await card.evaluate(node => [node.style.gridColumn, node.style.gridRow]);
  await caption('Sayfayı yeniliyoruz…');
  await wait(2000);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.widget')).toHaveCount(3);
  expect(await card.evaluate(node => [node.style.gridColumn, node.style.gridRow])).toEqual(before);
  await caption('Kutu içerikleri, konum ve boyutları korundu.');
  await wait(4500);
  await caption('Tuvalim · ' + url);
  await wait(4500);
} finally {
  await context.close();
  await browser.close();
}
const recording = await page.video().path();
execFileSync('ffmpeg', ['-y', '-i', recording, '-t', '95', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'tuvalim-demo.mp4'], { stdio: 'ignore' });
console.log('Demo kaydı: tuvalim-demo.mp4');
