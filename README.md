# ☕ Kafe Stok Takip

Kafe deposu için stok takip uygulaması. React Native (Expo) + Supabase (PostgreSQL).

## Özellikler

- **Giriş / hesap oluşturma:** Her çalışan kendi kullanıcı adı ve şifresiyle giriş yapar.
- **Roller:**
  - **Yönetici:** Ürün ekler, düzenler ve kaldırır. Excel'den aktarım ve sayım düzeltmesi yapar. Profil → *Kullanıcılar ve Roller* ekranından diğer hesapları yönetici yapabilir ya da yetkilerini kaldırabilir.
  - **Personel:** Ürünleri görür. Depodan alım (eksiltme) ve mal girişi yapar.
  - Kurallar veritabanında da uygulanır, yani uygulama dışından da aşılamaz. Her zaman en az bir yönetici kalır.
- **Ürünler:** Ad, kategori, birim (adet, gram, kg, ml, litre, kutu, paket, koli, şişe) ve kritik seviye bilgisi tutulur. Kritik seviyenin altına düşen ürünler kırmızı görünür.
- **Toplu İşlem:**
  - **Depodan Al:** Depodan alınan listedeki ürünlerin miktarları tek ekranda girilip hepsi birden stoktan düşülür.
  - **Mal Geldi:** Gelen ürünler aynı şekilde toplu olarak stoğa eklenir.
- **Excel'den toplu ürün ekleme:** Ürünler sekmesinde sağ üstteki **📥 Excel** düğmesiyle açılır. `.xlsx`, `.xls` ve `.csv` dosyaları okunur. Uygulamadan örnek şablon da paylaşılabilir. Ürünler eklenmeden önce satır satır önizleme gösterilir. Sistemde zaten olan ürünler ve hatalı satırlar atlanır.
- **Azalan ürünleri gönderme:** Kritik seviyede ürün varsa Ürünler ekranında kırmızı bir şerit çıkar. Şeride dokununca liste, WhatsApp gibi uygulamalara fiş görünümünde mesaj olarak ya da Excel dosyası olarak gönderilebilir.
- **Rapor (yönetici):** Seçilen dönemde (bugün, son 7 gün, bu ay, geçen ay) hangi üründen ne kadar kullanıldığını ya da geldiğini gösterir. Kişiye göre süzülebilir, mesaj veya Excel olarak gönderilebilir.
- **Ürün detayı:** Tek ürün için eksiltme, ekleme ve sayım düzeltmesi yapılır. Ürünün hareket geçmişi de burada görünür.
- **Geçmiş:** Her işlemde kimin, ne zaman, hangi ürünlerden ne kadar aldığı veya eklediği görünür.
- **Güvenlik:** Stok miktarı yalnızca veritabanındaki `apply_stock_batch` fonksiyonuyla değişir. Listedeki bir ürünün stoğu yetmiyorsa işlemin tamamı iptal olur, yarım kayıt kalmaz.

## Klasörler

```
supabase/schema.sql     → Veritabanı tabloları, fonksiyon ve yetkiler
supabase/002_roles.sql  → Yönetici / personel rolleri
mobile/               → Expo uygulaması
  src/app/            → Ekranlar (Expo Router)
  src/lib/            → Supabase bağlantısı, giriş, tipler
  src/components/     → Ortak bileşenler
```

## Kurulum

### 1. Supabase projesi

1. https://supabase.com adresinden ücretsiz hesap açıp **New project** oluşturun. Bölge olarak `Central EU (Frankfurt)` seçebilirsiniz.
2. Sol menüden **SQL Editor** açın, `supabase/schema.sql` dosyasının tamamını yapıştırıp **Run** deyin. Ardından aynı şekilde `supabase/002_roles.sql` dosyasını çalıştırın.
   Destructive operations uyarısı çıkarsa **Run query** deyin. Dosyalar sadece kendi oluşturdukları nesneleri yeniden kurar.
3. **Authentication → Sign In / Providers → Email** bölümünde **Confirm email** seçeneğini **kapatın**.
   Uygulama kullanıcı adını arka planda `kullaniciadi@stoktakip.app` biçiminde bir e-postaya çeviriyor. Gerçek bir e-posta gönderilmediği için bu ayar kapalı olmalı.
4. **Project Settings → API Keys** bölümünden **Project URL** ve **Publishable key** değerlerini kopyalayın.

### 2. Uygulama

```bash
cd mobile
cp .env.example .env.local
```

`.env.local` dosyasını açıp kopyaladığınız değerleri yapıştırın:

```
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
```

Ardından:

```bash
npm install
npx expo start
```

Telefona **Expo Go** uygulamasını kurun. Terminalde çıkan QR kodu telefonun kamerasıyla (iPhone) veya Expo Go ile (Android) okutun.

### 3. Hesaplar

Her çalışan uygulamada **Hesap oluştur** ekranından kendi hesabını açar. Yeni hesaplar **personel** olarak açılır.
`002_roles.sql` çalıştırıldığında kullanıcı adı **yaso** olan hesap yönetici olur, diğer tüm hesaplar personel olur. Başka birini yönetici yapmak için uygulamada Profil → Kullanıcılar ve Roller ekranını kullanın. Herkes hesabını açtıktan sonra yabancıların kayıt olmasını engellemek için
Supabase'de **Authentication → Sign In / Providers → Allow new users to sign up** seçeneğini kapatabilirsiniz. Yeni çalışan geldiğinde bu seçeneği kısa süreliğine tekrar açmanız yeterli.

## Sonraki adımlar (fikirler)

- Expo Go olmadan kurulabilen kalıcı sürüm (Android APK / iOS)
