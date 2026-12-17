# DarkChat Max

## Serverga yangilash

1. Eski server bazasi, media, ai-secret va darkai-config.key fayllarini zaxiralang. Mavjud serverdagi kalit va muhit sozlamalarini saqlang.
2. Arxiv ichidagi darkchat papkasini loyiha ildizi sifatida ishlating. Node.js 22.13 yoki yangiroq versiya bilan avval npm ci, keyin npm start ishlating. Railway doimiy diskidagi DB_FILE, MEDIA_DIR va PASSKEY_ORIGIN qiymatlarini o‘zgartirmang. Yangi jadvallar avtomatik qo‘shiladi.
3. Bitta server nusxasini ishlating. Birinchi bo‘sh o‘rnatishda kuchli ADMIN_PASSWORD belgilang. Tayyor foydalanuvchilar bazasi arxivga kiritilmagan. Kompyuter yoki telefonda saytni ochish uchun Node.js kerak emas.

## Ko‘rinish va qidiruv

Iris, Sage, Coral va Nova yangi dizaynlari to‘rtta eski dizayn bilan birga ishlaydi. Saqlangan tanlov o‘zgarmaydi. Kirish sahifasidagi dizayn nomini yoki chat qidiruvi yonidagi rangli tugmani bosing. Kompyuterda 1180 pikseldan boshlab o‘ngda chat paneli ochiladi. Telefonda yozish maydoni yonidagi + tugmasi qo‘shimcha vositalarni ko‘rsatadi.

Sozlamalardagi qidiruvga bo‘lim nomini yozing. Chat vositalari orqali sana, login, matn va fayl turi bo‘yicha qidiring. Kalendar qurilmaning mahalliy vaqtini ishlatadi. Media bo‘limida ochiq chatni tanlang. Natijalar 30 tadan chiqadi. Bir xabarni 5 tagacha mavjud chatga yuborish mumkin. Natijada nechta chatga yetgani ko‘rsatiladi. Umumiy vazifalarni chat a’zolari belgilaydi, yaratgan odam o‘chiradi.

Xabar menyusi → Yana orqali tahrirlar, javoblar asosidagi muhokama, profil kartasi, shikoyat va bloklashga o‘ting. Tahrirlar yangilanishdan keyingi o‘zgarishlardan yig‘iladi. Xabar o‘chsa tarixi ham o‘chadi. Bloklash shaxsiy yozishmalar, sovg‘alar va yangi qo‘ng‘iroqlarni cheklaydi. Umumiy kanallarda xabarlar ko‘rinadi.

## Profil va ball

Sozlamalar → Profil va mukofotlar orqali gradient ism, emoji status, avatar harakati, shrift, unvon, mavzu va xabar shaklini tanlang. Harakatni kamaytirish qurilmada yoqilgan bo‘lsa animatsiya to‘xtaydi. Do‘kondan ball bilan uchta mavzu, ikki unvon va to‘rtta matnli emoji-stiker to‘plamini oling. Stiker tanlansa yozish maydoniga qo‘yiladi. Yuborish alohida tasdiqlanadi.

UTC+5 bo‘yicha 3 xabar uchun kunlik 5 ball, dushanbadan boshlab 25 xabar uchun haftalik 15 ball va kalendar choragida 100 xabar uchun 50 ball. Haftalik va mavsumiy hisobga shaxsiy saqlangan xabarlar kirmaydi. Ballni qo‘lda bir marta oling. Kunlik topshiriq eski bo‘lim bilan umumiy. Kolleksiya olingan mukofotlar va amallarni ko‘rsatadi.

## Yordam va boshqaruv

Sozlamalar → Himoya va yordam orqali bloklar, shikoyatlar, kirishlar va yordam so‘rovlarini boshqaring. Yangi sessiya ochilsa boshqa onlayn sessiyalarda ogohlantirish chiqadi. Oxirgi 25 kirish saqlanadi. Elektron pochta yuborilmaydi.

Admin paneli → Yordam va tizim orqali murojaatlarga javob yozing, texnik xizmatni yoqing yoki zaxira oling. Amallar tarixda qayd qilinadi. Texnik xizmat oddiy hisoblar uchun kirish va foydalanishni vaqtincha cheklaydi. Adminlar /admin orqali kiradi.

Avtomatik zaxiralash standart yoqilgan. Baza jildi yonidagi backups papkasida oxirgi 3 ta avtomatik nusxa va tegishli .files papkalari saqlanadi. Server ishga tushgandan 20 soniya o‘tib, so‘ng har soatda oxirgi nusxadan 24 soat o‘tgani tekshiriladi. Doimiy diskda yetarli joy ajrating. Bu nusxalarda maxfiy ma’lumotlar bor. Ularni ochiq repozitoriyga yuklamang. AI_CONFIG_SECRET ishlatilsa qiymatini alohida saqlang. Disk yo‘qolishiga qarshi boshqa joyda ham himoyalangan zaxira kerak.

## DarkAI

Sozlamalar → DarkAI · Gemini da shaxsiy API kaliti va ishlaydigan modelni ulang. DarkAI bo‘limida matnni tahrirlash, uchta javob taklifi, vazifalarga ajratish yoki 4 MB gacha PDF tahlilini tanlang. Faqat o‘zingiz yuborishga rozi bo‘lgan matn va hujjatni ishlating. Tasdiqdan keyin ma’lumot Gemini xizmatiga ketadi. Provayder narxlari va limitlari amal qiladi.

Eslatmalar API kalitisiz ishlaydi. Serverda saqlanadi. Vaqti kelganda faol ilovada yoki keyingi ulanishda ko‘rinadi. Brauzer yopiq bo‘lsa tizim push xabar yubormaydi.
