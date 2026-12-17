# DarkChat Ecosystem

## O‘rnatish

To‘liq arxivdagi darkchat papkasi ilova ildizi. Mavjud loyihada DarkChat-Ecosystem-Update.zip ichidagi fayllarni package.json yoniga birlashtiring. Ikkalasini birdan o‘rnatish shart emas. Yangilanish DarkChat-Admin-Postgres va undan keyingi Settings nusxasi asosida tayyorlandi. GitHub’dagi boshqa o‘zgarishlarni oldin solishtiring.

1. Kod, SQLite volume, media va PostgreSQL’ni zaxiralang. Yangi imkoniyatlarni avval alohida test muhitida tekshiring.
2. Railway’da eski /app/data, DB_FILE, OWNER_USERNAME va PostgreSQL ulanish sozlamalarini saqlang. DARKCHAT_PG_URL birinchi tanlanadi. Admin uchun POSTGRES-UZ.md fayliga qarang. Boshqa yangi jadvallar SQLite’da. Diskni o‘chirmang.
3. GitHub’ga papkalarni tuzilishi bilan yuboring. Railway serverida npm ci va npm start ishlaydi. Node.js 22.13+ talab qilinadi. chess.js uchun package-lock.json ham yangilangan. Kompyuteringizga Node o‘rnatish shart emas.
4. Yangi deploy loglari, /healthz, oddiy kirish, /admin, Sozlamalar va eski xabarlarni tekshiring. Bu arxivni tayyorlashda jonli sayt o‘zgarmadi.

## Sozlamalar

Qidiruv barcha bo‘limlardan izlaydi. Chat vositalari uchun avval kerakli chatni oching. Yangi bo‘limlar o‘zbekcha. Premium va Ultra narxlari admin paneldan o‘zgaradi. Oldingi TARIFLAR-UZ.md ichidagi narxlar boshlang‘ich qiymatlar.

| Bo‘lim | Imkoniyatlar |
|---|---|
| Bepul | Hisob himoyasi, Space, ball darajalari, kodlar, e’lonlar, arxiv, chatni mahkamlash, oflayn navbat, qo‘ng‘iroq tarixi, ovozsiz xabar, spoyler, bir martalik media, vaqt kapsulasi, qaydlar, eksport, joylashuv, birga video, ovozli xona, shaxmat, shashka, X va O, viktorina, kalkulyator va bot qoidalari |
| Premium | Bepul imkoniyatlar, rejalashtirilgan matn va hikoya, profil effektlari, statistika, shriftlar, xabar shakli, qidiruv filtrlari, rang va animatsiya, stiker va rasm, tabriknoma, Space profil variantlari, audio signali, brauzer ikonkasi |
| Ultra Premium | Premium imkoniyatlari, gradient ism, avatar animatsiyasi, jonli fon, ko‘p chatga yuborish, tarjima, xulosa, PDF, AI yordamchi, dars, javob loyihasi, AI rang va manzara, internet qidiruvi, ovoz va subtitr, fayllar, Meet va ifoda hisoblagichi |

Barcha foydalanuvchilar dizayn tanlovida Ice Glass, AMOLED Black, Nebula, Sakura, Ocean, Crimson va Snow White mavzularini ishlata oladi. Oldingi papkalar va oddiy qo‘ng‘iroq menyusidagi ekran ulashish bepul qolgan. Ultra ichida Meet yorlig‘i bor. Ball darajasi joriy balansga bog‘liq, ball ishlatilganda pasayishi mumkin.

## Boshqaruv

/admin → DarkChat · Boshqaruv. Egasi promokod, narx, obuna sovg‘asi, brend, e’lon, tadbir, yangilanish va asosiy modullarni boshqaradi. Moderator ruxsati mavjud adminlarga vaqtinchalik mute va ban boshqaruvini beradi. Bu sozlama oldingi admin huquqlarini kamaytirmaydi. Mute oddiy chat xabarlari va yangi bo‘limdagi yozishlarga ta’sir qiladi. Faollik belgisi 1 daqiqada kamida 15 xabarni bildiradi. Bu bot ekanligini isbotlamaydi. Server oynasida jarayon RAM, jamlangan CPU soniyalari, disk, SQLite hajmi va oxirgi 30 ta 500 xato vaqti ko‘rinadi. Modul tugmalari yangi server modullariga tegishli, barcha eski funksiyalarga emas.

## Amaldagi chegaralar

- Space ichida postlar tizimga kirgan foydalanuvchilar uchun umumiy. Profil musiqasi tashqi havola. Belgilar tasdiqlangan hisobdan farq qiladi. Post, izoh va obuna matnli lentada. 
- O‘qish ko‘rsatkichi o‘z xabaringiz menyusida. Vaqt oxirgi o‘qish belgisiniki. Birinchi o‘qish vaqti alohida yozilmaydi. Bir martalik media faqat shaxsiy chatda, 2 MB gacha. Shu bo‘limdan ochiladi, yuklab berilganda server yozuvi o‘chadi. Ekran yozuvi va zaxira nusxalarni cheklamaydi. Spoyler faqat ko‘rinishni yashiradi. Kapsula belgilangan vaqtdan boshlab 24 soat mavjud.
- Chat eksporti matn va brauzerning Chop etish → PDF imkoniyatidan foydalanadi. Oflayn navbat avval ochilgan sahifada matn uchun. Matn, bot qoidalari, tarix, AI xotirasi va ayrim bezaklar shu brauzerda saqlanadi. Birgalikdagi qayd versiyasi tekshiriladi, Yangilash orqali yangi nusxa olinadi.
- Ovozli xona 10 soniyagacha qisqa ovoz uzatmalarini ishlatadi. Meet birga-bir WebRTC. Birga ko‘rish uchun shu chatga yuklangan video va ikki ochiq oyna kerak. Joylashuv faqat ruxsat bilan shaxsiy chatda 1 daqiqaga. Oxirgi koordinata 60 soniyagacha ko‘rinadi. HTTPS, mos brauzer hamda qurilma ruxsatlari kerak.
- Shaxmatda avtomatik farzin, takroriy vaziyat tarixi hisoblanmaydi. Shashka ingliz qoidalarida. Mini Apps ichki kichik vositalar. Bot qoidalari ochiq chatdagi qoralamani tayyorlaydi. Avtomatik yuborish yo‘q. Code Playground faqat arifmetik ifodalarni hisoblaydi.
- Stiker PNG shaklida yuboriladi. Ikonka brauzer yorlig‘i uchun. Bildirishnoma studiyasi Soft signali chastotasini sozlaydi. Hikoya rejalashtirish matnli. Shaxsiy fayllar 2 MB gacha, umumiy taxminan 20 MB, serverda alohida hisobga tegishli. Uchdan-uchgacha shifrlash qo‘shilmagan.
- Sozlamalar → DarkAI · Gemini orqali shaxsiy kalit ulang. AI modullari model imkoniyatlari va kvotaga bog‘liq. AI tasvir uchun manzara palitrasini tanlaydi, brauzer landshaftni chizadi. AI dizayn chat rangini tanlaydi. Xotira maydonidagi matn so‘rovga qo‘shiladi. Ovoz va subtitr qurilma imkoniyatlariga bog‘liq. Subtitr mahalliy mikrofon uchun. Tarjima chat matni uchun.
- Tekshirildi: telefon va kompyuter menyulari, yetti mavzuni tanlash, admin oynasi, PostgreSQL login va 2FA, obuna, promokod, ikki hisobda o‘yin yurishlari, maxfiy fayl chegarasi, bir martalik ochish, qayd ziddiyati, takroriy jo‘natish, joylashuv API. Sinovlar test ma’lumotida o‘tkazildi. Haqiqiy Gemini, mikrofon, GPS, uzoq masofadagi WebRTC va real video sinxronlash to‘liq tekshirilmagan.
