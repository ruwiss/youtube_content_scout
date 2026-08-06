# YouTube Hot Subs

Abone olduğun YouTube kanallarında son **1 / 3 / 5 / 7 gün** içinde yüklenen videoları **izlenme sayısına göre** listeler.

- **API key yok** (Google Cloud gerekmez)
- **RSS yok** — Innertube browse + continuation ile tarih penceresindeki videolar
- **300–500 kanal** için cache-first + kanal bazlı TTL
- Veriler yalnızca tarayıcında (IndexedDB)

## Kurulum

```bash
pnpm install
pnpm icons
pnpm build
```

1. Chrome’da `chrome://extensions` aç  
2. **Geliştirici modu**nu aç  
3. **Paketlenmemiş öğe yükle** → `dist/` klasörünü seç  
4. YouTube’da giriş yap  
5. Eklenti ikonu → **Dashboard’u aç** → **Abonelikleri tara**

## Kullanım

1. **Abonelikleri tara** — `/feed/channels` üzerinden tüm abonelikleri toplar  
2. **Kanallar** sekmesi — istemediğin kanalların işaretini kaldır (senkron sadece **aktif** kanallarda)  
3. Otomatik / **Yenile** — aktif kanalların videolarını Innertube browse ile çeker  
4. **Hataları yeniden dene** — başarısız kanalları tekrar dener (otomatik 2. tur da var)  
5. **1g / 3g / 5g / 7g** — yalnızca listeyi filtreler (ağ yok)  
6. **Shorts** — varsayılan kapalı  

## Senkron (700+ kanal)

- Sadece **enabled** kanallar çekilir  
- Varsayılan **14 paralel** worker, 429’da otomatik düşer  
- Önce Innertube JSON browse (HTML’den hızlı); boşsa HTML yedek  
- 30 dk kanal TTL + cache-first açılış  
- Hata sonrası **Hataları yeniden dene** butonu  

## Önbellek

| Veri | Süre |
|------|------|
| Abonelik listesi | ~7 gün (enabled tercihleri korunur) |
| Kanal videoları | ~30 dk (sadece bayat / hata kanallar) |

Dashboard açılışında taze cache varsa **ağ isteği atılmaz**.

## Geliştirme

```bash
pnpm dev
```

`chrome://extensions` içinde eklentiyi yenile; HMR CRX eklentisi ile çalışır.

## Gizlilik

Harici sunucu yok. İstekler yalnızca `youtube.com` adresine gider. Analitik yok.
