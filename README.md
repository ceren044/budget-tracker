# Kişisel Bütçe ve Harcama Takip Uygulaması (Budget Tracker)

**Ders:** BMB 401 – Yazılım Mühendisliği  
**Grup 1:**
- **20237170202 Beyan Abdullah:** Analist, Dokümantasyon Sorumlusu, Test
- **20237170248 Senanur Ateş:** Analist, Test, Sunum Sorumlusu
- **20237170294 Ceren Koyunoğlu:** Dokümantasyon Sorumlusu, Geliştirici (Kodlama)

---

## 1. Proje Hakkında
Budget Tracker, bireysel kullanıcıların gelir ve giderlerini kategorilere göre kaydetmelerini, aylık bütçe limitleri belirleyerek limit aşım uyarıları almalarını, tasarruf hedefleri oluşturmalarını ve harcama alışkanlıklarını etkileşimli grafikler ve akıllı finansal metriklerle analiz etmelerini sağlayan web tabanlı bir kişisel finans uygulamasıdır.

### Temel ve Gelişmiş Özellikler
- **Güvenli Kullanıcı Yönetimi:** E-posta ve şifre ile kayıt olma, giriş/çıkış yapma (`bcryptjs` ile şifrelenmiş parola saklama).
- **Gelir ve Gider Takibi (CRUD) & Hızlı Şablonlar:** İşlem ekleme, düzenleme, silme ve sık yapılan harcamalar (Kahve, Ulaşım, Market) için tek tıkla hızlı ekleme butonları.
- **Filtreleme, Arama ve CSV Dışa Aktarma:** Aya, kategoriye ve açıklamaya göre anlık filtreleme; filtrelenmiş kayıtları Excel uyumlu `.csv` formatında indirme.
- **Bütçe Limitleri ve Uyarılar:** Kategori bazlı aylık limit belirleme, %80'e ulaşıldığında sarı uyarı, limit aşıldığında aşım miktarını gösteren kırmızı uyarı.
- **Görsel Raporlama (Chart.js):** Kategori bazlı harcama pasta (doughnut) grafiği ve son 6 aylık gelir-gider karşılaştırma çubuk (bar) grafiği.
- **Finansal Sağlık Skoru ve Akıllı Analiz:** Tasarruf oranı ve limit uyumuna göre 0–100 arası dinamik sağlık skoru, ay sonu tahmini harcama projeksiyonu ve **50 / 30 / 20 Bütçe Kuralı** analizi.
- **Özel Kategoriler ve Borç/Alacak Takibi:** Kullanıcının kendi kategorilerini oluşturabilmesi ve kişi bazlı borç/alacak kayıtlarını "Ödendi / Bekliyor" şeklinde yönetebilmesi.
- **Tasarruf Hedefleri ve Rozet Sistemi:** Hedef belirleme, birikim ekleme ve kullanım alışkanlıklarına göre rozet kazanma.
- **Kişiselleştirme ve Gizlilik:** Çoklu dil desteği (**TR / EN**), para birimi seçimi (**₺ / $ / €**), **Karanlık Mod (Dark Mode)** ve tutarları tek tıkla maskeleyen **Gizlilik Modu**.
- **Kalıcı Veri Saklama:** Sunucu verileri `data/db.json` dosyasında, kullanıcı tercihleri ve özel listeler tarayıcı hafızasında (`localStorage`) kalıcı olarak tutulur.

---

## 2. Kurulum ve Çalıştırma Adımları

### Gereksinimler
- [Node.js](https://nodejs.org/) (v16 veya üzeri)
- Güncel bir web tarayıcısı (Chrome, Edge, Firefox vb.)

### Çalıştırma
1. Proje klasörünü terminalde açın:
   ```bash
   cd budget-tracker