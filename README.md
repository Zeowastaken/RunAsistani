# Rün Asistanı

League of Legends için rün ve eşya önerileri veren küçük bir Windows uygulaması.

- Şampiyon seçiminde oyun modunu, koridorunu ve şampiyonunu League istemcisinden algılar; sen yalnızca rakibi seçersin.
- Rakip takımın görünen şampiyonlarını listenin başına koyar.
- Rün ve eşya önerilerini OP.GG'nin maç istatistiklerinden, rankına ve rakibine göre hazırlar.
- Rün sayfasını ve eşya setini istemciye otomatik ekler. Yalnızca kendi eklediği `RA:` ile başlayan sayfa ve setleri değiştirir.
- Dereceli (Tek/Çift ve Esnek), normal maç ve ARAM desteklenir.

## Kullanım

[`dist/RunAsistani.exe`](dist/RunAsistani.exe) dosyasını indirip çalıştır. Kurulum gerekmez; Windows 10/11 ve Edge ya da Chrome yeterlidir.

Exe dijital imzalı olmadığı için Windows uyarı gösterebilir: **Ek bilgi → Yine de çalıştır**.

## Derleme

`build.bat`, Windows ile gelen .NET Framework derleyicisini kullanır ve `public/` klasörünü exe'nin içine gömer. `kur.bat` masaüstüne kısayol koyar.

## Not

Bu uygulama Riot Games veya OP.GG tarafından onaylanmamıştır ve onlarla bağlantılı değildir. League of Legends, Riot Games, Inc. şirketinin ticari markasıdır.