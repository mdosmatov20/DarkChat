# DarkChat Pro

## Railway orqali yangilash

1. SQLite bazasi, media va maxfiy kalitlar joylashgan volume nusxasini oling. PostgreSQL yoqilgan bo‘lsa, uning zaxirasini ham alohida oling.
2. To‘liq arxivdagi darkchat papkasi ichida package.json turadi. Shu papkani loyiha ildizi sifatida ishlating. DarkChat-Gemini versiyasi uchun kichik Update arxividagi fayllarni mavjud loyiha ildiziga yo‘llari bilan ko‘chirish ham yetarli. Ikkala ZIPni o‘rnatish shart emas.
3. Avvalgi Railway volume, DB_FILE, OWNER_USERNAME, ADMIN_DATABASE_URL yoki DARKCHAT_PG_URL va kalitlarni saqlang. OWNER_USERNAME haqiqiy admin loginiga mos bo‘lsin. Yangi server uchun RAILWAY.md va POSTGRES-UZ.md ga qarang. Mahalliy kompyuterga Node.js o‘rnatish shart emas.
4. Railway serverida Node.js 22.13 yoki yangiroq versiya, npm ci va npm start ishlatiladi. Yangi jadvallar avtomatik yaratiladi. Ishga tushgach /healthz va /admin sahifalarini tekshiring. Yangi ZIP serverga avtomatik joylanmaydi.

## Sozlamalar

Profil yonidagi yulduzni bosing. Bepul, Premium va Ultra Premium bo‘limlari yoki qidiruv orqali kerakli nomni toping. Yangi menyular o‘zbekcha.

- Bepul. Xabar so‘rovlari yangi suhbatlar uchun ishlaydi. Maxfiylik markazidan qabul qilish tartibini tanlang. Yaqin do‘stlar so‘rovsiz chat ochishi mumkin. Kontakt QR kodi sayt manzili va loginni saqlaydi. QR orqali yaqin do‘st qo‘shish tasdiq talab qiladi.
- Xabar menyusidagi Teg · Til · Eslatma orqali xatcho‘p qo‘ying yoki til taxminini ko‘ring. Tilni aniqlash o‘zbekcha, ruscha va inglizcha belgilar hamda so‘zlarga asoslangan. Qisqa matnlarda xato bo‘lishi mumkin.
- Sokin soatlar qurilmaning mahalliy vaqti bo‘yicha ishlaydi. Fayl uzatish shu hisobning Saqlangan xabarlari orqali amalga oshadi. Hisob almashtirish faqat loginni eslab qoladi. Parol va yoqilgan bo‘lsa 2FA qayta so‘raladi.
- Premium. Ism rangi, profil kartasi foni, xabar gradienti, avatarlar tarixi, kalit so‘z bildirishnomalari va xabardan eslatma mavjud. Tarix ruxsatli davrda almashtirilgan 20 tagacha rasmni saqlaydi. Kalit so‘z ogohlantirishi ochiq ilovada chiqadi.
- Ovoz effektlari audio faylning dastlabki ikki daqiqasiga Robot yoki Echo effektini qo‘llaydi. WAV faylni yuklab olib yuboring. So‘rovnoma har qatordagi savolni alohida anonim ovoz berish sifatida joriy chatga yuboradi. 2–5 qator kiriting. Masalan, Qaysi kun? | Dushanba | Juma

## Ultra Premium va DarkAI

Gemini kaliti Sozlamalar → DarkAI · Gemini orqali kiritiladi. OpenAI uchun serverda DC_OPENAI_KEY va DC_OPENAI_MODEL, Groq uchun DC_GROQ_KEY va DC_GROQ_MODEL belgilanadi. Bu server kalitlari tegishli tarifga ruxsat berilgan foydalanuvchilar uchun umumiy. Provayder xarajatlari bo‘lishi mumkin. Multi-AI orqali xizmatni tanlang. Rasm va video uchun tasvir qabul qiladigan model kerak.

- Agent matn taklif qiladi. Foydalanuvchi vaqtni tanlab tasdiqlasa, agent eslatma yaratadi. AI xotirasiga qo‘lda yoziladi va har yuborishda ixtiyoriy qo‘shiladi.
- AI konspekt ochiq chatdan oxirgi 15 tagacha matnni tayyorlaydi. Yuborishdan oldin tekshiring. Tanlangan matn, xotira va kadrlar tanlangan provayderga uzatiladi. Maxfiy ma’lumotlarni olib tashlang.
- Rasm tahlili JPEG nusxadan foydalanadi. Video xulosasi 6 ta kadrga asoslanadi, ovoz tahlil qilinmaydi. Ovozli suhbat mikrofon, brauzerning nutqni tanish xizmati va ovoz sinteziga bog‘liq. Matnni tekshirib yuboring.
- Dasturlash yordamchisi kodni tushuntiradi va tuzatish taklif qiladi. Hujjat oynasidagi natijani tahrirlab DOCX yoki PPTX yuklab oling. PDF uchun chop etish oynasida PDF sifatida saqlashni tanlang.

## Boshqaruv

/admin → Jamoa boshqaruvi. Support va Moderator o‘z hisobidagi Sozlamalar → Jamoa boshqaruvidan kiradi.

- Support xato hisobotlarini boshqaradi. Moderator qo‘shimcha ravishda oddiy foydalanuvchi yozishini 0–1440 daqiqaga cheklaydi. 0 cheklovni yechadi.
- Admin 5 soniyada yangilanuvchi grafik, baza holati va SQLite zaxiralarini boshqaradi. PostgreSQL ulanishi alohida tekshiriladi. PostgreSQL admin loginlari va parol xeshlarini saqlaydi. Chatlar, rollar va sozlamalar SQLite bazasida qoladi.
- Owner rollar, beta ro‘yxati, seanslar, tariflar va yangi AI vositalarining model, token, daqiqalik so‘rov va kutish chegaralarini boshqaradi. Kutish chegarasi javob tezligini kafolatlamaydi. Eski DarkAI chatining limitlari alohida. Admin huquqi asosiy foydalanuvchilar panelida beriladi.
- 26 yangi imkoniyatdan 22 tasining tarifi o‘zgaradi. So‘rovlar, maxfiylik, sokin soatlar va hisob almashtirish bepul qoladi. Beta guruhiga kirish ham tarif talabiga bog‘liq. O‘zgarishdan keyin sozlamalarni qayta oching.
