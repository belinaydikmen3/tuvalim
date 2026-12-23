import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localIntent, generateIntent, validateDecision, MODEL } from '../src/intent.js';
import { validateWidget, place, fits } from '../src/widget.js';

process.env.TZ = 'Europe/Istanbul';
const golden = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url), 'utf8'));
const now = new Date('2026-12-23T08:00:00.000Z');
for (const { intent, expected } of golden) {
  test('Golden: ' + intent, () => {
    const result = localIntent(intent, [], null, now);
    assert.equal(result.action, 'create');
    assert.equal(result.widget.type, expected.type);
    assert.deepEqual(validateWidget(result.widget), expected);
    assert.deepEqual(localIntent(intent, [], null, now), result);
  });
}
test('Şema bozuk ve tehlikeli URL verisini reddeder', () => {
  assert.throws(() => validateWidget({ ...golden[0].expected, data: { target: 'invalid', progress: true } }));
  assert.throws(() => validateWidget({ ...golden[5].expected, data: { url: 'javascript:alert(1)', description: '' } }));
  assert.throws(() => validateDecision({ action: 'delete', targetId: 'yok' }, []));
});
test('Sabit model, sıfır temperature ve doğrulanmış Gemini çıktısı', async () => {
  const mock = async (url, request) => {
    assert.ok(url.includes(MODEL));
    const body = JSON.parse(request.body);
    assert.equal(body.generationConfig.temperature, 0);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.ok(body.generationConfig.responseJsonSchema);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ action: 'create', widget: golden[3].expected }) }] } }] }) };
  };
  const result = await generateIntent('Not ekle', [], null, 'test-key', mock);
  assert.deepEqual(result.widget, golden[3].expected);
});
test('API hatası, bozuk çıktı ve zaman aşımı anlamlı hata üretir', async () => {
  await assert.rejects(generateIntent('Not', [], null, 'test-key', async () => ({ ok: false, status: 429 })), /kullanım sınırı/);
  await assert.rejects(generateIntent('Not', [], null, 'test-key', async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '<script>' }] } }] }) })), /JSON/);
  await assert.rejects(generateIntent('Not', [], null, 'test-key', async () => { throw new DOMException('aborted', 'AbortError'); }), /zaman aşımı/);
});
test('Düzenleme, silme, yerleştirme ve çakışma', () => {
  const existing = { ...golden[0].expected, id: 'a', x: 0, y: 0 };
  const update = localIntent('Geri sayıma ilerleme çubuğu ekle', [existing], null, now);
  assert.equal(update.action, 'update');
  assert.equal(update.widget.data.progress, true);
  assert.equal(localIntent('Final sınavı sil', [existing]).action, 'delete');
  const placed = place({ ...golden[3].expected, id: 'b' }, [existing]);
  assert.equal(placed.x, 4);
  assert.equal(fits(placed, [existing]), true);
  assert.equal(fits({ ...placed, x: 1 }, [existing]), false);
  const note = { ...golden[3].expected, id: 'not', x: 0, y: 2 };
  assert.equal(localIntent('Not ekle: Yeni bir fikir', [note]).action, 'create');
});
test('Eksik zorunlu bilgiler için açıklama kararı', () => {
  assert.equal(localIntent('Final sınavıma geri sayım koy', [], null, now).action, 'clarify');
  assert.equal(localIntent('Grafik oluştur', [], null, now).action, 'clarify');
  assert.equal(localIntent('Bağlantı ekle', [], null, now).action, 'clarify');
});
