# Tuvalim — AI-native kişisel tuval

YZM301 18 Aralık dersi bonus ödevi, 2. kısım. Kullanıcı boş bir tuvalle başlar, doğal dilde ihtiyacını ifade eder ve önerilen kutuyu onaylayarak kişisel çalışma alanını oluşturur.

- **Canlı uygulama:** https://belinaydikmen3.github.io/tuvalim/
- **GitHub:** https://github.com/belinaydikmen3/tuvalim
- **Demo videosu:** YouTube liste dışı bağlantısı yayınlandıktan sonra eklenecek.

## Kullanım

1. Kullanıcı adınla giriş yap. İlk girişte tuval tamamen boştur.
2. Asistana bir niyet yaz. Örnek: `Final sınavıma 15 Ocak 2027 09:00 geri sayım koy`.
3. Önizlemeyi incele. **Evet, sabitle** kutuyu ekler, **Hayır** önizlemeyi kaldırır.
4. Kutunun üstündeki taşıma tutamacıyla sürükle ve sağ alt köşeden boyutunu değiştir. Telefon ekranında tuval yatay kaydırılabilir. Tutamaçlara odaklanıp ok tuşlarıyla da taşıma veya boyutlandırma yapılabilir.
5. Kalem simgesinden kutuyu seçip yeni istek yaz. Örnek: `İlerleme çubuğu ekle`. Silme simgesiyle veya doğal dil komutuyla kutuyu kaldır.
6. Yenile veya çıkış yapıp tekrar giriş yap. Kutular, konum ve boyut bilgileriyle aynı tarayıcıda kalır. Asistan gerekli bilgi eksikse soru sorar, sonraki yanıtınla kutuyu tamamlar.

### Gemini bağlantısı

Uygulama doğrudan kullanılabilir. Anahtar olmadan deterministik yerel komut motoru katalogdaki 7 kutuyu destekler. Daha serbest doğal dil istekleri için **Ayarlar** ekranına kendi [Gemini API anahtarını](https://aistudio.google.com/apikey) gir. Anahtar ilgili kullanıcının tarayıcısında saklanır ve Gemini isteğinde kullanılır. Gemini modunda model `gemini-3.1-flash-lite` olarak sabitlenmiştir.

Gemini çağrısı JSON şeması ile yapılandırılmış çıktı ister, `temperature: 0` kullanır ve sonucu yerel şema doğrulamasından geçirir. Bu ayar değişkenliği azaltır. Model çıktısı geçersizse, erişim sorunu veya zaman aşımı yaşanırsa anlaşılır mesaj gösterilir.

**Maliyet:** Yerel modda sorgu başına 0 USD. Gemini ücretsiz katmanı hesabında kullanılabiliyorsa 0 USD. Ücretli katmanda 1 milyon girdi tokenı 0,25 USD, 1 milyon çıktı tokenı 1,50 USD. Örneğin 800 girdi ve 200 çıktı tokenı yaklaşık 0,0005 USD. Gerçek maliyet tuval büyüklüğüne ve düşünme tokenlarına bağlıdır. [Gemini fiyatlandırması](https://ai.google.dev/gemini-api/docs/pricing).

## Ekran görüntüleri

### İlk giriş — boş tuval

![Boş kişisel tuval](screenshots/bos-tuval.png)

### Dört kutulu tuval

![Geri sayım, görev listesi, not ve grafik](screenshots/dolu-tuval.png)

## Teknolojiler

- HTML5, CSS Grid, JavaScript ES Modules
- Tarayıcı localStorage ile kullanıcı adı bazında yerel oturum ve tuval saklama
- Google Gemini REST API, sabit model ve JSON Schema
- Open-Meteo geocoding ve güncel hava durumu API'si
- Web Speech API (destekleyen tarayıcılarda)
- Node.js test runner, Playwright, GitHub Pages

## Mimari

```mermaid
flowchart LR
  A[Kullanıcı niyeti] --> B{Gemini anahtarı var mı?}
  B -- Evet --> C[Gemini: JSON karar]
  B -- Hayır --> D[Yerel komut motoru]
  C --> E[Şema ve karar doğrulama]
  D --> E
  E --> F[Hazır kutu bileşenleri ile önizleme]
  E -- Geçersiz --> G[Anlaşılır hata mesajı]
  F --> H{Saklayayım mı?}
  H -- Evet --> I[CSS Grid tuval]
  I --> J[Kullanıcıya özel localStorage]
  J --> I
  H -- Hayır --> K[Önizlemeyi kaldır]
```

AI bir bileşen seçer ve parametrelerini doldurur. Uygulama yalnızca kendi bileşen kataloğunu işler. Metinler DOM `textContent` ile yazılır, bağlantılarda HTTP/HTTPS protokolü kontrol edilir. Modelden gelen HTML veya JavaScript çalıştırılmaz. Yerel kullanıcı adı oturumu, ödevde kabul edilen basit oturum türüdür ve aynı tarayıcıdaki farklı kullanıcı adı kayıtlarını ayırır.

### Kutu kataloğu

| Tür | Örnek niyet |
| --- | --- |
| Geri sayım | Final sınavıma 15 Ocak 2027 09:00 geri sayım koy |
| Yapılacaklar | Yapılacaklarım: ders çalış, kitap oku, proje bitir |
| Not | Not ekle: Bugün küçük bir adım at. |
| Saat | Tokyo saat göster |
| Hava durumu | İstanbul hava durumu |
| Bağlantı | GitHub bağlantısı https://github.com |
| Grafik | Grafik: Pazartesi 3, Salı 5, Çarşamba 2 |

## Kurulum

Node.js 20 veya üstü gerekir. Uygulamanın statik dosyaları doğrudan GitHub Pages üzerinde çalışır.

```bash
git clone https://github.com/belinaydikmen3/tuvalim.git
cd tuvalim
npm ci
npm run dev
```

Tarayıcıda http://localhost:4173 adresini aç.

## Testler

```bash
npm test
npx playwright install chromium
npm run test:e2e
```

23 Aralık 2026 sonuçları:

| Test | Sonuç |
| --- | --- |
| `tests/golden.json` — 10 sabit niyet ve tam beklenen JSON tanımı | 10/10 başarılı |
| Şema, güvenli URL, model/temperature, hatalar, yerleşim ve açıklayıcı sorular | 5/5 başarılı |
| Playwright — Z1–Z7 uçtan uca akış | Başarılı |
| Playwright — Z9 bozuk JSON ve API sınırı | Başarılı |
| Playwright — eksik bilgiyle başlayan çok adımlı sohbet | Başarılı |
| Playwright — mobil tuvalde dokunarak taşıma ve boyutlandırma | Başarılı |
| Playwright — görsel snapshot | Başarılı |

Toplam **20 test başarılı**. Gemini'nin gerçek ağ çağrısı için kişisel erişim anahtarı gerekir. Otomatik testler Gemini istek biçimini ve yanıt doğrulamasını kontrollü yanıtlarla, golden set ise yerel karar motorunu sabit tarih ve saat dilimiyle sınar. Görsel karşılaştırma Windows Chromium ortamında alınmıştır. Diğer platformda ilk referans gerekiyorsa `npm run test:e2e -- --update-snapshots` çalıştırılabilir.

## Zorunlu özellikler

| Kriter | Uygulama |
| --- | --- |
| Z1 | Yerel kullanıcı adı oturumu, kullanıcıya özel tuval |
| Z2 | İlk girişte boş tuval |
| Z3 | Gemini JSON kararı veya yerel niyet çözümleme |
| Z4 | Önizleme ve Saklayayım mı? onayı |
| Z5 | Pin, çakışma önleme, sürükleme ve boyutlandırma |
| Z6 | Doğal dil ile güncelleme ve onaylı silme |
| Z7 | localStorage ile konum, boyut ve içerik saklama |
| Z8 | GitHub Pages |
| Z9 | API hataları, bozuk JSON, şema hatası ve 15 saniye zaman aşımı |

## Kaynaklar

- YZM301 18 Aralık bonus ödev metni.
- [Gemini yapılandırılmış çıktı](https://ai.google.dev/gemini-api/docs/structured-output)
- [Gemini API modelleri](https://ai.google.dev/gemini-api/docs/models)
- [Open-Meteo](https://open-meteo.com/)
- [GitHub Pages](https://docs.github.com/en/pages)
