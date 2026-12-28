<div align="center">

<img src="public/icon.png" width="110" alt="Rün Asistanı simgesi">

# Rün Asistanı

**Rakibini seç, rünlerin ve eşya setin League of Legends istemcine kendiliğinden eklensin.**

![Windows 10/11](https://img.shields.io/badge/Windows-10%20%2F%2011-0a7e86?style=for-the-badge)
![Kurulum gerekmez](https://img.shields.io/badge/kurulum-gerekmez-c8aa6e?style=for-the-badge)
![Türkçe](https://img.shields.io/badge/dil-T%C3%BCrk%C3%A7e-1e2328?style=for-the-badge)

### [⬇️ RunAsistani.exe dosyasını indir](https://github.com/Zeowastaken/RunAsistani/raw/main/dist/RunAsistani.exe)

<img src="docs/sonuc.jpg" width="820" alt="Ahri ile Yasuo eşleşmesi için rün sayfası ve sıralı eşya dizilimi">

</div>

## Neler yapar?

| | |
|---|---|
| 🎯 **Otomatik algılama** | Şampiyon seçimi başlayınca oyun modunu, koridorunu ve şampiyonunu istemciden okur. |
| ⚔️ **Rakibe göre öneri** | O eşleşmede yeterli maç varsa doğrudan o maçların istatistiklerini kullanır. |
| 🏆 **Rankına göre veri** | Yeterli veri varsa kendi rankındaki oyuncuların maçlarına bakar. |
| 🔮 **Otomatik rün sayfası** | Rün sayfasını istemciye ekler ve seçili hale getirir. |
| 🛡️ **Sıralı eşya seti** | Eşyaları alım sırasıyla oyun içi mağazaya ekler. |
| ❄️ **ARAM desteği** | Şampiyonun belli olduğu anda rünler ve eşyalar hazırdır. |
| 🎨 **Kostüm arka planı** | Arka planda şampiyonunun en değerli kostümü görünür. |

## Nasıl kullanılır?

### 1. Uygulamayı aç

League istemcisi açıkken `RunAsistani.exe` dosyasını çalıştır. Lobideki modun ve rankın kendiliğinden görünür. İstersen modu elle de seçebilirsin.

<img src="docs/mod.jpg" width="820" alt="Oyun modu ekranı: Dereceli Tek/Çift, Dereceli Esnek ve ARAM">

### 2. Rakibini seç

Şampiyon seçiminde uygulama doğrudan bu ekrana geçer. Rakip takımın görünen şampiyonları en başta, kırmızı çerçeveyle durur. ADC ve destek oynarken alt koridordaki iki rakibi de seçersin.

<img src="docs/rakip.jpg" width="820" alt="Rakip seçme ekranı: rakip takımın seçtikleri listenin başında">

### 3. Oyuna gir

Rünler ve eşya seti istemcine eklenir. Her önerinin altında kaç maça ve hangi kazanma oranına dayandığı yazar. Eşya setini oyunda mağazayı açınca şampiyonunun setleri arasında bulursun.

## ARAM

ARAM'da rakip seçmen gerekmez. Şampiyonun değişirse rünler ve eşyalar da yenilenir.

<img src="docs/aram.jpg" width="820" alt="ARAM için Jinx rünleri ve eşya dizilimi">

## Sık sorulanlar

<details>
<summary><b>Windows neden uyarı gösteriyor?</b></summary>

Exe dijital imzalı olmadığı için "Windows kişisel bilgisayarınızı korudu" uyarısı çıkabilir. **Ek bilgi → Yine de çalıştır** ile açabilirsin. Kaynak kodu bu depoda; istersen exe'yi kendin de derleyebilirsin.
</details>

<details>
<summary><b>Kendi rün sayfalarıma ve eşya setlerime dokunur mu?</b></summary>

Hayır. Yalnızca kendi eklediği, adı `RA:` ya da `RA ARAM:` ile başlayan sayfa ve setleri değiştirir. Eşya setlerini yazmadan önce yedek alır.
</details>

<details>
<summary><b>Benim yerime şampiyon seçer mi?</b></summary>

Hayır. Yalnızca senin seçtiğin şampiyonu okur; seçme, yasaklama ya da kilitleme yapmaz.
</details>

<details>
<summary><b>Hangi modlar destekleniyor?</b></summary>

Dereceli Tek/Çift, Dereceli Esnek, normal maçlar ve ARAM. Normal maçlarda Tek/Çift istatistikleri kullanılır. TFT ve Arena desteklenmez.
</details>

<details>
<summary><b>Öneriler nereden geliyor?</b></summary>

Rünler ve eşyalar OP.GG'nin maç istatistiklerinden gelir, sonuçlar 6 saat saklanır. OP.GG'ye ulaşılamazsa uygulama kendi kurallarıyla öneri hazırlar ve bunu ekranda belirtir. Az maçlı eşleşmelerde öneriler daha az güvenilirdir; maç sayısına bakmakta fayda var.
</details>

<details>
<summary><b>Verilerim nereye gidiyor?</b></summary>

Riot hesabın ve oyuncu adın hiçbir yere gönderilmez. OP.GG'ye yalnızca şampiyonlar, koridor, oyun modu ve rank kademesi gider. Ayarlar ve yedekler bilgisayarında, `%LOCALAPPDATA%\RunAsistani` klasöründe durur.
</details>

<details>
<summary><b>"Port 7777 kullanılıyor" diyor, ne yapmalıyım?</b></summary>

Başka bir program aynı bağlantı noktasını kullanıyor. O programı kapatıp uygulamayı yeniden aç.
</details>

## Gereksinimler

- Windows 10 ya da 11
- Microsoft Edge ya da Google Chrome
- Açık bir League of Legends istemcisi ve internet bağlantısı

## Kendin derle

Ek bir program gerekmez; Windows ile gelen .NET Framework derleyicisi kullanılır.

```bat
git clone https://github.com/Zeowastaken/RunAsistani.git
cd RunAsistani
build.bat
```

Yeni exe `dist` klasöründe oluşur. Masaüstüne kısayol eklemek için `kur.bat` dosyasını çalıştır.

| Dosya | Görevi |
|---|---|
| `src/Program.cs` | Yerel sunucu, istemci bağlantısı ve uygulama penceresi |
| `public/app.js` | Ekranlar ve canlı takip |
| `public/opgg.js` | OP.GG verisinin işlenmesi |
| `public/engine.js`, `public/build.js` | OP.GG'ye ulaşılamadığında kullanılan yerel kurallar |

---

<sub>Rün Asistanı, Riot Games tarafından onaylanmamıştır ve Riot Games'in ya da League of Legends'ın yapımında veya yönetiminde resmi olarak yer alan kişilerin görüşlerini yansıtmaz. League of Legends ve Riot Games, Riot Games, Inc. şirketinin ticari markaları ya da tescilli ticari markalarıdır. Uygulamanın OP.GG ile bağlantısı yoktur. Ekran görüntülerindeki oyun görselleri Riot Games'e aittir.</sub>