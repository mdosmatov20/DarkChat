# DarkChat Ultra

## Ishga tushirish

Server uchun Node.js 22.13 yoki yangiroq versiyadan foydalaning. Mavjud SQLite bazasi, media va AI kalit faylining zaxirasini oling. Server ildizi darkchat papkasi. Avval npm ci, so‘ng npm start. Railway uchun package.json va package-lock.json birga yuklanadi. Eski DB_FILE va MEDIA_DIR saqlansin. Yangi jadvallar avtomatik yaratiladi. Foydalanuvchi qurilmasida Node.js kerak emas.

## Kirish va qurilmalar

- Quyosh yoki oy tugmasi kirish sahifasi, chat va admin panelida ishlaydi. Sozlamalar → DarkChat Ultra → Ko‘rinish orqali ham tanlanadi.
- Passkey uchun HTTPS domenida PASSKEY_ORIGIN qiymatini sayt manziliga tenglang, oxirida / bo‘lmasin. Mahalliy sinov uchun http://localhost:3000 ishlaydi. Sozlamalar → DarkChat Ultra → Passkey ichida joriy parolni kiriting. Qurilma taklif qilgan usul bilan tasdiqlang. Kirish sahifasida avval 2FA yoqilgan bo‘lsa kodni yozing, keyin Passkey tugmasini bosing. Biometrik ma’lumot saytga kelmaydi. Parol qayta o‘rnatilsa passkeylar bekor qilinadi.
- PWA o‘rnatish uchun HTTPS va mos brauzer kerak. Ultra → Ilovani o‘rnatish yoki brauzer menyusini oching. iPhone’da Safari → Ulashish → Bosh ekranga qo‘shish. Xabarlar oflayn saqlanmaydi.

## Xabarlar

- Chat pastidagi mikrofon va video tugmalari 60 soniyagacha yozadi. To‘xtatib, ko‘rib yoki tinglab, so‘ng yuboring. Yozuvni bekor qilish uchun oynani yoping.
- Xabarning uch nuqtali menyusidan o‘zingiz uchun mahkamlang. Yuqoridagi satr orqali xabarga qayting.
- So‘rovnomada anonim ovoz berish standart yoqilgan. Ishtirokchilarga ovozlar soni va o‘z tanlovi ko‘rinadi. Bir odam ikki marta ovoz bermasligi uchun server so‘rovnomaga xos taxallusli identifikator saqlaydi. Server egasiga nisbatan mutlaq anonimlik kafolatlanmaydi.
- Savat siz qo‘lda o‘chirgan oddiy matn va fayllarni 24 soat saqlaydi. Tiklangan xabar avvalgi chatda yana ko‘rinadi. So‘rovnoma, moderator o‘chirgan yoki avtomatik o‘chirishga belgilangan xabarlar saqlanmaydi. Reaksiya va formatlash qaytmaydi.
- Diqqat rejimi ochiq brauzerda chat ovozi va ish stoli bildirishnomalarini 15, 60 yoki 120 daqiqaga o‘chiradi. Qo‘ng‘iroqlar va o‘qilmagan xabar hisoblagichi ishlashda davom etadi.

## Profil va kanallar

- Admin → Foydalanuvchilar → Tasdiqlash. Moviy belgi profil qayta yuklanganda chiqadi.
- Profil muqovasini tahrirlash uchun Ultra → Profil muqovasi.
- Sozlamalar → DarkChat Studio → Hikoyalar. Rasm yoki video 50 MB gacha, ko‘rinish muddati 24 soat. Shaxsiy chatdagi suhbatdoshlar ko‘radi.
- Ultra → Taklif havolasi ochiq kanalga 24 soatlik havola beradi. Ochgan odam kirib, qo‘shilishni tasdiqlaydi.
- Reyting oxirgi 7 kun ichida ochiq kanallarda yozilgan, o‘chirilmagan xabarlar soni bo‘yicha dastlabki 20 foydalanuvchini ko‘rsatadi. Shaxsiy chatlar hisoblanmaydi.
