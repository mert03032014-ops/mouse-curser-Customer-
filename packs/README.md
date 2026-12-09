# Hazır paketler (`packs/`)

Bu klasördeki her paket uygulamayla birlikte gelir ve herkesin galerisinde **Hazır paket** olarak görünür.

## Klasör yapısı

```
packs/
  paket-adi/
    pack.json   ← paket ayarları
    sheet.png   ← sprite sheet (şeffaf arka planlı PNG)
```

## Yeni paket eklemek

1. Uygulamada **Paket Oluştur** sekmesinden paketini hazırla ve kaydet.
2. Galeride paketin kartındaki **📤 Dışa aktar** ile `.cursorpack` dosyasını al.
   Ya da paket klasörünü doğrudan kopyala:
   Windows'ta `%APPDATA%\app.cursorstudio\packs\paket-adi\`
3. `pack.json` ve `sheet.png` dosyalarını buraya yeni bir klasör olarak koy: `packs/paket-adi/`
4. GitHub'a gönder. Bir sonraki sürümde herkeste hazır gelir.

Kendi çizmediğin ya da paylaşma hakkın olmayan çizimleri buraya koyma: ana projede telifli içerik, bütün reponun kaldırılmasına yol açabilir.

## `pack.json`

```json
{
  "name": "Maskot",
  "author": "Cursor Studio",
  "version": "1.0",
  "description": "Galeride kartın altında görünen kısa açıklama (isteğe bağlı)",
  "sheet": "sheet.png",
  "grid": { "cols": 24, "rows": 2 },
  "states": [
    { "roles": ["normal", "working"], "row": 0, "frames": 24, "fps": 12, "pingpong": false, "hotspot": "auto" },
    { "roles": ["text"], "row": 1, "frames": 24, "fps": 12, "hotspot": [12, 64] }
  ],
  "alpha_threshold": 96,
  "min_island": 6
}
```

| Alan | Anlamı |
|---|---|
| `description` | İsteğe bağlı. Galeride paket kartında görünen kısa açıklama. |
| `grid` | Sprite sheet kaç sütun ve satır. Bütün kareler eşit boyutta olmalı. |
| `states[].roles` | Bu animasyonun kullanılacağı imleçler (aşağıdaki tablo). |
| `states[].row` | Hangi satır (0'dan başlar). |
| `states[].start`, `frames` | Satırdaki ilk kare (0'dan) ve kare sayısı. |
| `states[].fps` | 1–120. Windows en fazla 60 FPS oynatır. |
| `states[].pingpong` | `true` ise 1→N→1 oynar; az kareyle daha akıcı. |
| `states[].hotspot` | Tıklama noktası. `"auto"`: en sol üstteki piksel (ok ucu). Ya da kare içinde `[x, y]`. |
| `alpha_threshold` | Bu değerin altındaki saydamlık tamamen silinir (AI pusu, soluk yazılar). |
| `min_island` | Bundan küçük kopuk piksel kırıntıları silinir. |

### İmleç türleri (`roles`)

| Değer | Windows'ta |
|---|---|
| `normal` | Normal seçim |
| `working` | Arka planda çalışıyor |
| `busy` | Meşgul |
| `link` | Bağlantı seçimi (el) |
| `text` | Metin seçimi |
| `help` | Yardım seçimi |
| `precision` | Hassas seçim |
| `handwriting` | El yazısı |
| `unavailable` | Kullanılamaz |
| `move` | Taşı |
| `resize_ns` / `resize_we` | Dikey / yatay boyutlandır |
| `resize_nwse` / `resize_nesw` | Çapraz boyutlandır |
| `alternate` | Alternatif seçim |

Paketin kullanmadığı türlerde kişinin mevcut imleci kalır.
