# 🖱️ Cursor Studio

Animasyonlu imleç paketleri yap, paylaş ve tek tıkla Windows'a uygula.

- **Galeri:** paketler hareketli önizlemeyle; **Uygula** de, bütün sistem imleçlerin değişsin.
- **Paket Oluştur:** sprite sheet'ini (örn. PixelLab, Aseprite, Krita çıktısı) at, ızgarayı ve imleç türlerini seç, FPS'i ayarla, canlı önizle.
- **Otomatik temizlik:** soluk yazılar, AI pusu ve piksel kırıntıları silinir; titreyen kareler ok ucuna göre hizalanır; tıklama noktası kendiliğinden bulunur.
- **Paylaşım:** paketler tek bir `.cursorpack` dosyası olarak dışa/içe aktarılır.
- **Güvenli:** yönetici izni gerekmez; eski imleçlerin yedeklenir, **Varsayılana dön** ile geri gelir.

## İndir

[Actions](../../actions) sekmesinde en son başarılı **Windows build** çalışmasını aç, altta **Cursor-Studio-Windows** dosyasını indir, içindeki `Cursor Studio_..._x64-setup.exe` kurulum dosyasını çalıştır.

## Proje yapısı

| Klasör | İçerik |
|---|---|
| `crates/cursor-core` | Motor: sprite sheet → `.ani` / `.cur`, temizlik, hizalama, Windows'a uygulama |
| `app` | Masaüstü uygulaması (Tauri 2, arayüz `app/ui`) |
| `packs` | Uygulamayla gelen hazır paketler ([nasıl eklenir](packs/README.md)) |
| `art` | Maskot çizimi ve hazır paketi üreten betik |

## Kaynaktan derleme

Gerekenler: Rust (stable), Node.js 22.

```sh
cargo test -p cursor-core          # motor testleri
cd app && npm ci && npx tauri build # Windows kurulum dosyası
```

Komut satırından paket derlemek için:

```sh
cargo run -p cursor-core --bin cursor-pack -- packs/maskot cikti 64
```

`cikti/` içinde `.ani` dosyaları, sağ tıklayıp **Yükle** diyebileceğin `install.inf` ve teknik rapor oluşur.

## Notlar

- Windows imleçleri en fazla **60 FPS** oynatır.
- Linux ve macOS desteği planlanıyor.
