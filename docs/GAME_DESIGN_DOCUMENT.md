# KEYWHISKAZE FOOTBALL MANAGER
## Oyun Tasarım Belgesi (GDD) — Sürüm 0.1

**Belge durumu:** Tasarım temeli ve uygulama hedefleri.  
**Ürün hedefi:** Mobil ve masaüstünde çalışan, çevrim içi ortak futbol dünyasına doğru büyüyen, özgün futbol menajerliği simülasyonu.  
**Önemli not:** Bu belge özellik hedeflerini ve kararları tanımlar. Bir özelliğin burada yazması, kodda tamamlandığı anlamına gelmez. Gerçekleşme durumu uygulama yol haritasında ayrıca izlenir.

---

## 1. Ürün vizyonu

Oyuncu yalnızca bir futbol takımını yönetmez; futbol ekosisteminin istediği noktasında kariyer kurabilir. Teknik direktör, kulüp başkanı, kulüp sahibi veya federasyon yöneticisi olabilir. Futbol dünyası oyuncu oyunda olmasa da yaşamaya devam eder: kulüpler maç yapar, transfer görüşür, borçlanır, yatırım yapar, teknik direktör değiştirir, genç oyuncu yetiştirir ve taraftarlarıyla ilişki kurar.

Oyun, tek bir kulübün etrafında dönen statik bir menajerlik ekranı değil, birbirine bağlı sistemlerden oluşan yaşayan bir futbol dünyası olmalıdır.

### Tasarım ilkeleri

1. **Dünya oyuncudan bağımsız yaşar:** Yapay zekâ kulüpleri ve kurumları kendi kararlarını verir.
2. **Her kararın sonucu olur:** Para, itibar, taraftar, oyuncu morali ve sportif sonuçlar birbirini etkiler.
3. **Gerçekçilik, oynanabilirliği boğmaz:** Derin sistemler sade ekranlar ve otomasyonla yönetilebilir.
4. **Mobilde hafif, masaüstünde kapsamlı:** Aynı kariyer iki platformda da erişilebilir olmalıdır.
5. **Veri uydurulmaz:** Bilinmeyen tarih, oyuncu veya istatistik gerçekmiş gibi sunulmaz.
6. **Zorluk doğal oluşur:** Ayrı bir kolay/normal/zor seçeneği yoktur. Kulübün büyüklüğü, borcu, lig seviyesi ve hedefleri zorluğu belirler.
7. **Oyuncu kontrolü korunur:** Kullanıcı otomasyona görev devredebilir ama yetkisi dâhilinde son kararı kendisi verebilir.

---

## 2. Platform ve ürün kapsamı

- Mobil telefon ve tablet: duyarlı arayüz, dokunmatik kullanım, düşük kaynak tüketimi.
- Masaüstü: geniş ekran, daha yoğun tablolar ve çoklu panel düzenleri.
- Çevrim dışı kariyer: yerel kayıtla oynanabilmeli.
- Çevrim içi kariyer: ortak dünya ve çok oyunculu kulüp yönetimi hedeflenir.
- Aynı kariyerin desteklenen cihazlar arasında devam ettirilmesi hedeflenir.
- Oyun arayüzü Türkçe öncelikli hazırlanır; diğer diller eklenebilir.
- Marka, kulüp arması, lig logosu, oyuncu fotoğrafı ve gerçek oyuncu verileri ayrı lisans incelemesine tabidir. İsimleri küçük değiştirerek gerçek kişiyi taklit etmek lisans sorununu çözmez.

### Kapsam dışı olmayan ama aşamalı hedefler

Dünya çapında bütün profesyonel ve amatör liglerin, millî takımların ve tarihî sezonların eksiksiz bulunması uzun vadeli hedeftir. İlk sürümde yalnızca doğrulanmış ve gerçekten veri tabanına eklenmiş ligler oynanabilir olarak gösterilir.

---

## 3. Kariyer başlangıcı ve roller

Oyuncu kariyere farklı konumlardan başlayabilir:

- **İşsiz teknik direktör:** Kulüplere başvurur, görüşmeye çağrılır, teklif alır veya reddedilir.
- **Kulüp başkanı:** Seçimlere girer, yönetim kurar ve kulübün idari yönünü yönetir.
- **Başkan ve teknik direktör:** İki görevi aynı anda üstlenebilir veya teknik direktör atayabilir.
- **Kulüp sahibi:** Kulübü satın alabilir, yatırım yapabilir, hisseleri yönetebilir ve kulübü satabilir.
- **Federasyon başkanı:** Federasyon seçimleri, bütçe, lig organizasyonu ve futbol politikalarını yönetir.
- **Millî takım teknik direktörü:** Millî takım kadrosu, eleme grupları, turnuvalar ve oyuncu çağrılarıyla ilgilenir.
- Kulüp teknik direktörlüğü ve millî takım görevi birlikte yürütülebilir.

### Görevden ayrılma ve seçimler

- Teknik direktör; sportif sonuç, hedefler, oyuncu ilişkileri, yönetim çatışması ve taraftar baskısı nedeniyle görevden alınabilir.
- Başkan seçim kaybedebilir, istifa edebilir veya kulüp içi süreçlerle görevden ayrılabilir.
- Başkan seçimi kaybeden kişinin teknik direktörlük görevi otomatik olarak bitmez. Yeni yönetim teknik direktörü tutabilir veya sözleşmesini feshedebilir.
- Başkan ayrıldığında yönetim kurulu geçici idareyi üstlenir ve seçim süreci başlatılır.
- Teknik direktör daha sonra başkanlık seçimine girebilir.

---

## 4. Dünya simülasyonu

### 4.1 Ülkeler ve futbol kurumları

Uzun vadeli hedef bütün kıtalardaki ülkeleri, futbol federasyonlarını, ligleri, kupaları ve millî takımları kapsamaktır.

Her ülkenin federasyonu bulunur. Federasyon yapısı:
- Başkan ve yönetim kurulu
- Lig organizasyonu
- Hakem kurulu
- Disiplin ve itiraz kurulları
- Oyuncu lisansı ve transfer tescili
- Kulüp lisanslama ve mali denetim
- Millî takım organizasyonu

Federasyonlar günlük kararlarında özerktir. Kullanıcının yetkisi varsa müdahale edebilir; bu müdahaleler itibar, ilişkiler, soruşturmalar ve seçim sonuçları üzerinde etkili olur.

### 4.2 Lig piramitleri

- Birinci ligden alt profesyonel liglere, bölgesel ve amatör seviyelere kadar lig yapısı hedeflenir.
- Yükselme, düşme, play-off, eleme ve kupa formatları ülke kurallarına göre işler.
- Her ülkenin sezon başlangıcı ve bitişi farklı olabilir.
- Amatör kulüpler, yerel turnuvalar ve sokak futbolundan profesyonelliğe geçiş yolları bulunur.
- Lig yapıları veri kaynağı ve ülke kuralları doğrulanmadan uydurulmaz.

### 4.3 Ortak futbol takvimi

Simülasyon aşağıdakileri birlikte yönetir:
- Yerel ligler ve kupalar
- Kıtasal kulüp turnuvaları
- Kulüpler arası dünya turnuvaları
- Millî takım eleme ve finalleri
- FIFA millî maç araları
- Transfer dönemleri
- Hazırlık kampları ve dostluk maçları
- Ertelenen maçlar ve takvim sıkışıklığı

Avrupa kupalarında oynayan kulüplerin lig maçları takvim yoğunluğuna göre düzenlenir. Dinlenme süresi, seyahat, yorgunluk ve sakatlık riski sonuçlara yansır.

### 4.4 Simülasyon seviyeleri ve performans

Bütün dünyayı her saniye en ayrıntılı seviyede simüle etmek mobil cihazlar için uygun değildir. Bu nedenle kademeli simülasyon uygulanır:
- Kullanıcının ligi, aktif turnuvalar ve önemli kulüpler ayrıntılı simüle edilir.
- Uzak ligler daha düşük ayrıntı seviyesinde toplu hesaplanır.
- İzlenen, transfer listesine giren veya önemli turnuvaya katılan oyuncu ve kulüpler gerektiğinde yüksek ayrıntı seviyesine alınır.
- Eski sezonların ham olayları arşivlenir; önemli istatistikler ve tarihçe korunur.
- Simülasyon sonuçları aynı dünya için tutarlı olmalı; sunucu otoritesi çevrim içi modda esastır.

### 4.5 Ortak çevrim içi dünya

Hedef, birden fazla insanın aynı dünyada farklı kulüpleri yönetebilmesidir.
- Her yönetici yalnızca yetkili olduğu kulübün kadro, taktik, finans ve sözleşme verilerini değiştirebilir.
- Transferler, maç sonuçları, sakatlıklar, puan durumu ve dünya tarihi bütün katılımcılarda tutarlı olmalıdır.
- Bir kullanıcının kişisel duraklatması diğer oyuncuların dünyasını durduramaz.
- Bağlantısı kesilen oyuncu geri döndüğünde kaçırdığı olayları alır.
- Aynı oyuncuya eş zamanlı teklif, sözleşme ve kayıt işlemleri sunucu tarafından sıralanır.
- Özel davetli dünyalar ve herkese açık dünyalar sonraki aşamalarda desteklenebilir.

**Açık teknik karar:** Ortak dünya saatinin gerçek zamanlı akması mı, belirli aralıklarla ortak tur/ilerleme pencereleri mi kullanacağı prototip ve yük testleriyle belirlenmelidir. Tek oyunculu moddaki duraklatma ve hızlı ilerletme, ortak çevrim içi saati kontrol etmemelidir.

---

## 5. Kulüp yönetimi

### 5.1 Kulüp organizasyonu

Kulüpte aşağıdaki departmanlar bulunabilir:
- Yönetim kurulu ve başkanlık
- Futbol direktörlüğü
- Teknik ekip ve oyuncu kadrosu
- Altyapı ve scouting
- Sağlık ve performans
- Finans ve muhasebe
- Hukuk
- İnsan kaynakları
- Ticari faaliyetler
- Medya ve sosyal medya
- Stadyum ve tesis operasyonu
- Güvenlik ve taraftar ilişkileri

Her personelin yeteneği, tecrübesi, kişiliği, sözleşmesi, maaşı, memnuniyeti ve kariyer hedefi bulunur.

### 5.2 Futbol direktörü ve yetki devri

Kullanıcı futbol direktörünü işe alır. Direktör yetenekleri oranında en iyi sonucu hedefler:
- A takım ve yedek takım planlaması
- Transfer, satış, kiralama ve sözleşme görüşmeleri
- Scout ağı ve oyuncu raporları
- Teknik ekip ve futbol personeli organizasyonu
- Altyapıdan A takıma geçiş
- Kadro yaş dengesi ve uzun vadeli plan
- Futbol bütçesinin yönetimi

Yetki seviyesi tam yetki, bütçe ve kurallarla sınırlı yetki veya danışmanlık olabilir. Direktörün kalitesi başarıyı etkiler ama başarı garantisi vermez.

### 5.3 Kulüp birleşmesi ve çoklu kulüp sahipliği

- Alt lig ve amatör kulüplerde birleşme mümkün olabilir.
- Tarihî büyük kulüpler için birleşme seçeneği kapalıdır.
- Federasyon, kulüp tüzüğü, taraftar, hissedar ve borç koşulları değerlendirilir.
- Birleşmede isim, renk, arma, tesis, borç, oyuncu ve taraftar varlıklarının nasıl devredileceği kurallarla belirlenir.
- Bir kişi veya şirket birden fazla kulübü satın alabilir. Aynı turnuvada rekabet ve çıkar çatışması kuralları kontrol edilir.

---

## 6. Kadro, oyuncular ve kariyer

### 6.1 Oyuncu özellikleri

Her oyuncuda teknik, fiziksel ve zihinsel özellikler bulunur. Ayrıca:
- Yaş, milliyet, pozisyon ve tercih edilen ayak
- Form, moral, motivasyon ve özgüven
- Potansiyel tahmini ve gelişim eğrisi
- Sakatlık geçmişi ve kondisyon
- Kişilik ve profesyonellik
- Medyatiklik ve iletişim becerisi
- Piyasa değeri, maaş ve sözleşme
- Kulüp ve millî takım kariyer geçmişi

Medyatiklik futbol kalitesinden ayrıdır. Çok iyi futbolcu olmak medya yıldızı olmayı garanti etmez; tersi de geçerlidir.

### 6.2 Kişilik ve psikoloji

Kişilik örnekleri: profesyonel, hırslı, paraya önem veren, sadık, disiplinsiz, lider, içe dönük, medyatik, asi ve çalışkan.

Kişilik zamanla tecrübe, başarı, başarısızlık, teknik direktör, takım ortamı ve oynama süresinden etkilenebilir. Bazı özellikler gözlem ve çalışma sürecinde açığa çıkar.

Psikoloji sistemi:
- Özgüven, motivasyon ve baskı altında performans
- Büyük maç heyecanı
- Takım arkadaşı ve teknik direktör ilişkisi
- Taraftar ve medya baskısı
- Sakatlık sonrası psikolojik toparlanma
- Spor psikoloğu desteği
- Oyuncular arasında farklı stres tepkileri

### 6.3 Oyuncu kariyer geçmişi

Sezon sezon maç, gol, asist, kupa, ödül, transfer bedeli, millî takım istatistiği, sakatlık, rekor ve kariyer kazancı saklanır.

Oyuncular kariyer sonunda emekli olabilir. Emeklilik yaşı; fiziksel durum, sakatlık, performans, teklifler, aile ve kişisel tercihle belirlenir. Eski oyuncuların bazıları teknik direktör, yardımcı, scout, futbol direktörü, menajer, yorumcu, medya sunucusu, kulüp yöneticisi veya akademi sahibi olabilir. Her emekli oyuncu otomatik olarak teknik direktör olmaz.

### 6.4 Oyuncu yaşamı

Ev, araç, aile, sosyal ilişkiler, tatil, reklam, sponsorluk, sosyal medya ve kişisel yatırımlar oyuncu yaşamının parçasıdır. Harcama disiplini, uyku, aile sorunları ve kişisel yatırımlar performans ile kariyer sonrasını etkileyebilir.

---

## 7. Altyapı, amatör futbol ve gelişim

- Altyapı yaş aralığı 10–21 olarak tasarlanır.
- U13, U15, U17, U19 ve U21 seviyeleri bulunur.
- Her sezon yeni genç oyuncular üretilir.
- Scoutlar ülke ve kıta çapında oyuncu arar.
- Yetenek yalnızca büyük akademilerde çıkmaz; küçük şehir, amatör kulüp ve sokak futbolundan da keşfedilebilir.
- Nadir ve çok yüksek potansiyelli oyuncular her sezon garanti edilmez.
- Kulüpler akademi, futbol okulu, yatılı tesis, eğitim binası, sağlık merkezi ve performans laboratuvarı kurabilir.
- Gelişim antrenman ve gerçek maç süresiyle gerçekleşir. Yedekten oyuna giren oyuncular da dakika ve performanslarına göre gelişebilir.
- Antrenör kalitesi, kişilik, çalışma disiplini, kondisyon ve sakatlık gelişimi etkiler.
- Potansiyel kesin tavan değildir; iyi gelişimle tahminin üzerine çıkılabilir.
- Kullanıcının belirlediği temel tasarım kuralı: 30 yaş öncesinde oyuncu, ulaştığı kalıcı yetenek seviyesinin altına otomatik ve kalıcı şekilde düşürülmemelidir. Form ve geçici performans dalgalanması ayrıdır. 30 yaş sonrası gerileme ayrıca dengelenir.

### Antrenman yönetimi

Hem otomatik hem manuel kullanım desteklenir:
- Otomatik: teknik ekip programı hazırlar.
- Manuel: kullanıcı yoğunluk, dinlenme, bireysel çalışma ve haftalık programı belirler.
- İstediği zaman iki mod arasında geçiş yapılabilir.
- Normal antrenmanda sakatlık çok nadir olmalıdır. Yüksek yorgunluk ve sıkışık fikstür riski artırır; sakatlıklar otomatik ve garanti değildir.

---

## 8. Transfer, sözleşme ve temsilci sistemi

### 8.1 Küresel transfer merkezi

Filtreler:
- Pozisyon, yaş, ülke, lig ve kulüp
- Piyasa değeri, bonservis beklentisi ve maaş
- Yetenek, potansiyel ve sakatlık geçmişi
- Satılık, kiralık, kiralık satın alma opsiyonlu
- Sözleşmesi bitenler, serbest oyuncular ve genç yetenekler
- Takımında kalması beklenen önemli oyuncular

Kulüpler kendi ihtiyaçlarına göre oyuncu arar. Her transfer döneminde gereksiz transfer yapılmaz. Büyük kulüpler ihtiyaç dışı yıldız veya gelecek yatırımı yapabilir. Küçük kulüpler de güçlü yatırım veya doğru proje ile üst seviye oyuncu çekebilir.

### 8.2 Transfer kararını etkileyenler

Bonservis ve maaş tek başına yeterli değildir. Oyuncu; forma süresi, kulüp itibarı, lig, Avrupa kupaları, teknik direktör, takım hedefi, aile ve yaşam koşullarını değerlendirir.

### 8.3 Sözleşme ve menajer

Sözleşme unsurları:
- Haftalık/aylık maaş
- İmza parası
- Maç, gol, asist, kupa ve Avrupa bonusları
- Sadakat bonusu ve menajer komisyonu
- Serbest kalma maddesi
- Maaş artışı ve uzatma opsiyonu
- İlk 11/forma süresi vaadi
- Kiralama ve satın alma opsiyonu

Oyuncu temsilcisini istediği zaman değiştirebilir, temsilcisiz kalabilir veya görüşmeleri kendisi yapabilir. Menajer oyuncunun sahibi değildir; nihai karar oyuncunundur. Eski temsilci kamuoyuna açıklama yapabilir ve medya krizi çıkabilir.

### 8.4 Yetiştiren kulüp payı

Oyuncuyu geliştiren kulüp, oyuncunun sonraki normal transferlerinden %3 pay alır. Bu hak oyuncu kariyeri boyunca takip edilir. Serbest kalma bedeli ödenerek gerçekleşen transferlerde bu %3 pay uygulanmaz. Birden fazla yetiştiren kulüp varsa payın dağılımı ayrıca tanımlanmalıdır.

### 8.5 Piyasa değeri

Piyasa değeri; yaş, performans, potansiyel, sözleşme süresi, sakatlık, millî takım, kupa, Avrupa performansı, ilgi ve popülerlikten etkilenir. Piyasa değeri ile kulübün istediği bonservis farklı değerlerdir.

---

## 9. Maç motoru ve taktik

### 9.1 Maç sunumu

- Kullanıcı 2D veya 3D maç sunumunu seçebilir.
- 2D düşük kaynak tüketen seçenek olmalıdır.
- 3D daha görsel ve ayrıntılı sunum sağlar.
- Maç 90 oyun dakikası ve devre arası içerir. Gerçek dünyada 90 dakika bekletmek zorunlu değildir; simülasyon hızı ayarlanabilir.
- Maç hızı duraklatma ve birden fazla hız seviyesiyle yönetilir.

### 9.2 Maç içinde müdahale

Kullanıcı maç boyunca:
- Diziliş ve taktik anlayışı
- Hücum/savunma dengesi
- Pres seviyesi ve savunma çizgisi
- Pas ve tempo
- Kanat kullanımı ve hücum yönü
- Oyuncu talimatları
- Duran top düzeni
- Oyuncu değişiklikleri
- Maç içi rol ve pozisyon değişiklikleri

üzerinde değişiklik yapabilir. Taktik değişiklikler anında kusursuz sonuç üretmez; oyuncuların uyum süresi ve özellikleri vardır.

### 9.3 Sonuç ve performans

Maç sonucu oyuncu özellikleri, taktik, kondisyon, moral, hava, saha, hakem, olaylar ve rastlantısal futbol belirsizliğiyle hesaplanır. Sürpriz sonuçlar mümkün olmalıdır.

### 9.4 Yorgunluk ve sakatlık

- Sıkışık fikstür, kısa dinlenme, Avrupa maçları ve seyahat yorgunluğu artırır.
- Yorgun oyuncu özellikle maçın son bölümünde hata yapabilir.
- Dinlenmiş zayıf takım, bitkin güçlü takımı yenebilir.
- Yorgunluk kalıcı yetenek düşüşü değildir.
- Sakatlık türleri kas, bağ, eklem, kırık, aşil, ön çapraz bağ, kafa, sırt ve kronik sorunları kapsar.
- Doktor, fizyoterapist, performans ekibi, görüntüleme, ameliyat, rehabilitasyon ve kontrollü dönüş süreçleri bulunur.
- Tedavi hem otomatik hem manuel yönetilebilir. Erken dönüş tekrarlayan sakatlık riskini artırır.

### 9.5 Hava ve zemin

Güneş, yağmur, yoğun yağış, kar, sis, sıcak, soğuk, rüzgâr ve fırtına; doğal, hibrit, sentetik, çamurlu, ıslak ve donmuş zeminlerle birlikte oynanışı etkiler. Pas, top kontrolü, görüş, yorgunluk ve top sekmesi değişebilir. Drenaj, ısıtma, bakım ve çim yatırımı yapılabilir. Güvenlik riski varsa hakem maçı erteleyebilir; federasyon yeni tarih belirler.

---

## 10. Taraftar ve kulüp kimliği

Her kulübün tarih, şehir, gelenek, beklenti, rekabet, taraftar sayısı, deplasman gücü ve ticari kapasitesine göre farklı taraftar kültürü olur.

Taraftar tepkileri:
- Sosyal medya eleştirisi
- Transfer ve kadro talepleri
- Bilet fiyatı tepkisi
- Protesto ve tribün organizasyonu
- Başkan/teknik direktör istifa çağrısı
- Yönetim krizi veya seçim hareketi

Taraftar etkileri; gelir, bilet satışı, sponsor, oyuncu morali, yönetim baskısı ve seçimleri kapsar. Taraftar grupları aynı görüşte olmak zorunda değildir. Küçük kulüpler zamanla büyüyebilir; büyük kulüpler taraftar memnuniyetini kaybedebilir.

Bilet sistemi sezonluk kart, VIP, deplasman, aile/öğrenci paketi, dinamik fiyat, kapasite, karaborsa ve sahte bilet denetimini içerir.

---

## 11. Medya, basın ve sosyal medya

Medya yalnızca basın toplantısından ibaret değildir:
- Günlük transfer, maç, yönetim, seçim, sakatlık ve finans haberleri
- Maç öncesi/sonrası basın toplantıları
- Serbest yazılı cevap ve hazır cevap seçenekleri
- Gazetecilerin farklı kişilik ve güvenilirlikleri
- Doğru veya yanlış transfer söylentileri
- Oyuncu röportajları ve açıklamaları
- Söz sızdırma ve kulüp içi bilgi kaçakları
- Eski oyuncuların yorumcu, gazeteci ve içerik üreticisi olması
- Kulüp TV, YouTube, belgesel, röportaj ve üyelik geliri

Gazeteciler önceki açıklamaları hatırlar. Çelişki, tutulmayan vaat ve yanlış bilgi güveni azaltır. Sosyal medya hesapları tüm kulüplerde aktif olur; kadro, maç, transfer, antrenman ve taraftar içerikleri paylaşılır. Sosyal medya yöneticisi, fotoğrafçı, videocu, tasarımcı ve editör istihdam edilebilir.

---

## 12. Hakem, VAR ve futbol dürüstlüğü

Hakemlerin tecrübe, yetenek, kart standardı, oyunu oynatma eğilimi, baskı yönetimi ve VAR becerisi vardır. Hata olabilir; VAR kritik olaylarda kullanılır.

Kulüpler hakem kararlarına itiraz edebilir. İnceleme; görüntü, kararın ağırlığı ve maç sonucuna etkisini dikkate alır. Olası sonuçlar:
- İtirazın reddi
- Hakeme yaptırım
- Kararın korunması
- Kural gerektiriyorsa maç tekrarı veya hükmen sonuç

Her hata maç iptali doğurmaz.

Şike, rüşvet ve yasa dışı bahis olayları çok nadir ve ciddi sonuçlu olmalıdır. Şüphe suç kanıtı değildir. Finansal hareket, bahis değişimi, iletişim, tanık ve maç görüntüsü birlikte incelenir. Soruşturma yıllar sürebilir, kanıt yetersizliğinde kapanabilir veya yanlış suçlama ortaya çıkabilir. %5 gibi sabit bir maç şikesi oranı kullanılmaz; risk, belirli kişilerin gizli hassasiyetleri ve fırsatlarla modellenir.

---

## 13. Finans, ekonomi ve ticaret

### 13.1 Kulüp gelirleri

- Bilet, kombine, VIP ve stadyum hizmetleri
- Yayın hakları
- Sponsorluk ve reklam
- Forma, ürün ve mağaza
- Lig, kupa ve Avrupa gelirleri
- Oyuncu satışları
- Kulüp TV, dijital üyelik ve içerik
- Stadyum etkinlikleri ve tesis kiralama

### 13.2 Giderler ve borçlar

- Oyuncu/personel maaşı
- Vergi ve sosyal güvenlik
- Transfer taksitleri
- Banka kredisi ve faiz
- Tesis, stadyum, seyahat ve bakım
- Tedarikçi ve operasyon giderleri

Borç türleri ayrı izlenir. Ödeme aksaması; maaş krizi, transfer yasağı, oyuncu ayrılığı, sponsor kaybı, puan cezası, yeniden yapılandırma ve iflasa kadar gidebilir.

### 13.3 Küresel ekonomi

Enflasyon, faiz, döviz, banka kredisi, sponsor bütçesi, transfer fiyatı, maaş ve inşaat maliyetleri ülkelere göre değişir. Ekonomik kriz kulüpleri oyuncu satmaya zorlayabilir; bankalar kredi musluklarını kapatabilir. Ekonomik krizler sürekli değil, dönemsel ve uzun süreli olabilir.

### 13.4 Hisseler ve yatırım

- Azınlık, çoğunluk ve kontrol hissesi satışı
- Tam kulüp satışı
- Halka arz ve yeni hisse ihracı
- Mevcut hissedarın pay satışı
- Kulübün kendi hisselerini geri alması
- Yerli/yabancı bireysel yatırımcı, şirket ve fon
- Çoklu kulüp sahipliği

Yeni hisse ihracında para kulübe girer; mevcut hissedarın pay satışında para satıcıya gider. Hisse değeri borç, gelir, marka, varlık, sportif başarı ve talebe göre değişir.

### 13.5 Ticari şirketler ve gayrimenkul

Kulüp; mağaza zinciri, medya şirketi, akademi, otel, restoran, spor merkezi, gayrimenkul ve futbol okulu yatırımı yapabilir. Bu şirketlerin ayrı bütçesi, geliri, gideri ve personeli olur. Kulübün futbol bütçesiyle iştirak bütçesi birbirine karıştırılmaz; temettü, borç veya garanti ilişkileri ayrıca izlenir.

Stadyum; maç dışında konser, festival, fuar, düğün, kongre, e-spor, restoran, müze, tur, mağaza ve VIP etkinlikleriyle gelir üretir. Etkinlikler saha hasarı, güvenlik, temizlik, maç takvimi ve iptal riskini de doğurur.

### 13.6 Yayın hakları

Ulusal televizyon, uluslararası kanal, dijital platform ve internet yayıncıları lig yayın hakları için teklif verir. En yüksek teklif otomatik kazanmaz; ödeme gücü ve sözleşme koşulları da önemlidir. Gelir; temel pay, sıralama, başarı, yayınlanan maç ve izlenmeye göre dağıtılabilir. Yayıncı iflası veya yeni teknoloji şirketinin piyasaya girişi gibi olaylar mümkündür.

---

## 14. Personel, hukuk ve güvenlik

- Her departmanda işe alım, işten çıkarma, maaş, sözleşme, performans değerlendirmesi ve terfi bulunur.
- Kulüp avukatları; sözleşme, oyuncu/menajer anlaşmazlığı, federasyon itirazı, vergi, borç ve uluslararası spor hukuku dosyalarını yönetir.
- Güvenlik; turnike, CCTV, deplasman, VIP, tahliye, sağlık ve acil müdahaleyi kapsar.
- İhmalin sportif, mali ve hukuki sonuçları olabilir.
- Küçük kulüpler bazı uzmanlıkları dışarıdan hizmet olarak alabilir.

---

## 15. Ödüller, tarih ve rekorlar

Ballon d'Or, yılın oyuncusu, genç oyuncu, gol kralı, kaleci, teknik direktör, takım ve yerel/kıtasal ödüller bulunur. Oylama istatistik, başarı, medya ve yetkili oylarıyla oluşur; taraftar favorisi ile jüri tercihi farklı olabilir.

Kulüp tarihçesi; kuruluş, başkanlar, teknik direktörler, kupalar, Avrupa maçları, efsaneler, rekorlar, tarihî transferler ve önemli sonuçları saklar. Rekorlar sezonlar boyunca güncellenir. Eski oyuncular için forma emekliliği, heykel ve onur gecesi düzenlenebilir.

---

## 16. Zaman akışı ve kullanıcı kontrolü

Tek oyunculu kariyerde:
- Duraklat/devam et
- Bir gün ilerlet
- Bir hafta ilerlet
- Sonraki maça ilerlet
- Belirli tarihe git

“Sonraki maç” kullanıcının takımının sıradaki maçına gider. Önemli haber ve olaylar gösterilir. Maç gününde simülasyon durur ve maç hazırlığı açılır.

Çevrim içi ortak dünyada kişisel duraklatma yalnızca kullanıcı arayüzünü durdurur; ortak dünya saati diğer oyuncular için işlemeye devam eder. Ortak ilerleme pencereleri veya dünya saati politikası çevrim içi prototipte netleştirilir.

---

## 17. Arayüz ve kullanılabilirlik

- Modern, sade, hızlı ve mobil öncelikli tasarım.
- Kadro, transfer, finans, haber ve maç ekranlarına kısa erişim.
- Kullanıcıya göre özelleştirilebilir ana ekran.
- Gereksiz animasyon ve sürekli açılır pencere kullanılmaz.
- Önemli olay bildirimleri ayarlanabilir yoğunlukta sunulur.
- Büyük veri tabloları mobilde kart/liste biçimine dönüşür.
- Otomasyon ve manuel kontrol aynı ekranda anlaşılır biçimde sunulur.

---

## 18. Teknik mimari hedefi

Bu mimari kesin teknoloji kararı değil, değerlendirme hedefidir:
- Ön yüz: mevcut React tabanlı arayüzün mobil/masaüstü duyarlı devamı.
- Maç görselleştirme: mevcut 2D motor; 3D katmanı ayrı performans hedefiyle.
- Backend: sunucu otoritesinde oyun dünyası, hesap, kayıt ve olay yönetimi.
- Veri tabanı: ilişkisel kalıcı kayıtlar; olay günlüğü ve arşiv.
- Canlı güncelleme: WebSocket veya benzeri olay kanalı.
- Tek oyunculu çevrim dışı: yerel kayıt ve senkronizasyon çatışması çözümü.
- Çevrim içi: sunucu tarafında doğrulama, yetki kontrolü ve eşzamanlı işlem kilitleri.
- Yedekleme, geri yükleme, veri göçü ve anti-cheat tasarımın zorunlu parçalarıdır.

### Güvenlik

- Kullanıcı yalnızca yetkili olduğu kulüp ve kariyer verisini değiştirebilir.
- Transfer, sözleşme ve maç sonucu gibi kritik işlemler sunucu tarafından doğrulanır.
- Tekrarlanan istekler idempotent anahtarlarla güvenli hâle getirilir.
- Çevrim içi dünya zamanı ve olay sırası istemciye bırakılmaz.
- Kayıtlar ve kişisel bilgiler için erişim, silme ve yedekleme politikaları tanımlanır.

---

## 19. Aşamalı geliştirme planı

### Faz 0 — Temel kalite
- Mevcut projeyi çalıştırılabilir ve test edilebilir hâle getirmek.
- Türkçe çeviri bütünlüğü.
- Maç hız kontrolü.
- Veri denetimi ve CI.
- Yerel kariyer kayıtlarının güvenilirliği.

### Faz 1 — Tek oyunculu çekirdek
- Kariyer oluşturma ve kulüp seçimi.
- Lig takvimi, puan durumu ve maç akışı.
- Kadro, taktik, antrenman ve gelişim.
- Transfer pazarı, sözleşme ve kulüp finansının temel sürümü.
- Sezon geçişi ve tarihçe.

### Faz 2 — Dünya simülasyonu
- Çoklu ülke ve lig veri formatı.
- AI kulüp ihtiyaçları, transferleri ve teknik direktör değişimleri.
- Kulüp finansı, taraftar ve medya olayları.
- Millî takım ve uluslararası takvim.
- Amatör ve altyapı katmanları.

### Faz 3 — Derin kulüp yönetimi
- Başkanlık, seçim, hisse ve kulüp sahipliği.
- Personel, hukuk, ticaret, tesis ve gayrimenkul.
- Federasyon yönetimi ve disiplin sistemi.
- Hakem, VAR ve nadir dürüstlük soruşturmaları.

### Faz 4 — Ortak çevrim içi dünya
- Hesap ve güvenli kimlik.
- Dünya oluşturma, davet ve üyelik.
- Ortak saat ve olay kuyruğu.
- Yetki sınırları ve eş zamanlı transfer/sözleşme işlemleri.
- Bağlantı kesilmesi, geri bağlanma ve senkronizasyon.
- Yük ve güvenlik testleri.

### Faz 5 — Sunum ve genişleme
- 3D maç sunumunun geliştirilmesi.
- Daha fazla ülke ve lig.
- Daha derin medya, taraftar ve ticaret etkileşimleri.
- Uzun sezon ve büyük dünya performans testleri.

---

## 20. Açık kararlar ve riskler

1. **Çevrim içi dünya saati:** Gerçek zamanlı mı, ortak tur pencereli mi olacağı prototip testleriyle kararlaştırılacak.
2. **Çok oyunculu model:** Davetli özel dünya, açık dünya ve aynı kulüpte yönetim paylaşımı kuralları ayrıntılandırılacak.
3. **Gerçek futbol verisi:** Veri sağlayıcı lisansı, isim/fotoğraf/arma hakları ve ticari kullanım netleştirilecek.
4. **Tarihî sezonlar:** Yalnızca kaynağı doğrulanmış sezonlar sunulacak.
5. **Yetiştiren kulüp payı:** Birden fazla yetiştirici varsa %3 payın nasıl dağıtılacağı kararlaştırılacak.
6. **Oyuncu yaş gerilemesi:** 30 yaş sonrası düşüşün hızı ve sakatlık kaynaklı istisnalar denge testine tabi tutulacak.
7. **Dünya simülasyonu maliyeti:** Ayrıntı seviyesi, olay arşivi ve aktif lig kapsamı mobil/masaüstü ve sunucu yük testleriyle ayarlanacak.
8. **3D maç:** Mobil cihazlarda performans ve pil tüketimi kabul edilebilir değilse 2D ana seçenek olarak korunacak.
9. **Yasal ve ekonomik ölçek:** Gerçek oyuncu ve kulüp verisi, çevrim içi sunucu maliyeti ve moderasyon gereksinimi yayın öncesi değerlendirilmelidir.

---

## 21. Tamamlanma ölçütü

Bir özellik yalnızca arayüzde görünmesiyle tamamlanmış sayılmaz. Tamamlanmış kabul edilmesi için:
- İşlevsel olarak çalışması,
- Verisinin kalıcı ve tutarlı olması,
- Yapay zekâ ve diğer sistemlerle etkileşmesi,
- Mobil ve masaüstünde kullanılabilir olması,
- Otomatik testlerinin geçmesi,
- Hata ve veri kaybı senaryolarının kontrol edilmesi,
- Sınırlamalarının belgelenmesi gerekir.

**Bu GDD, tasarımın ana referansıdır. Yol haritası ise hangi maddelerin gerçekten kodlandığını, test edildiğini ve yayınlanmaya hazır olduğunu takip eder.**
