# DarkChat • Sozlamalar

Umumiy bo‘limda profil, xavfsizlik, til, oddiy dizayn, topshiriqlar va ballar tarixi qoladi. Qidiruv uchala bo‘limda ishlaydi.

| Tarif | 1 oy | 2 oy | 1 yil |
|---|---:|---:|---:|
| Premium | 100 | 180 | 900 |
| Ultra Premium | 200 | 360 | 1800 |

Premium bilan rejalashtirish, profil effektlari, statistika, sana va foydalanuvchi bo‘yicha qidiruv, Aurora va Sunset, Premium Emoji, shrift va xabar shakli ochiladi. Ultra Premium avtomatik tarjima, o‘qilmagan xabarlar xulosasi, grammatika, javob takliflari, matndan vazifalar yaratish, PDF tahlili, rangli ism, avatar effekti va 5 tagacha chatga birgalikda yuborishni qo‘shadi. DarkAI chat limiti daqiqasiga 12, 24 yoki 48 so‘rov. Model xizmatining o‘z cheklovlari ham amal qiladi. Premium sovg‘asi oddiy Premium muddatini uzaytiradi. Ultra xaridida qolgan oddiy Premium muddati Ultra tugagach davom etadi. Avtomatik yangilanish yo‘q.

## Railway orqali yangilash

1. Mavjud kod va /app/data diskini zaxiralang. PostgreSQL ulanishi, volume va admin sozlamalarini saqlang.
2. DarkChat-Settings-Update.zip ichidagi fayllarni package.json turgan joyga joylang. public va scripts papkalarini mavjudlari bilan birlashtiring. Yangilanish DarkChat-Admin-Postgres versiyasiga mo‘ljallangan. GitHub main tarmog‘ida boshqa o‘zgarishlar bo‘lsa, avval farqlarini tekshiring.
3. O‘zgarishlarni GitHub’ga yuboring. Railway’da shu commit ishga tushganini tekshiring. Server SQLite users jadvaliga ultra_until ustunini avtomatik qo‘shadi. Narxlar premium.js da. DARKCHAT_PG_URL birinchi navbatda ishlatiladi.
4. /healthz sahifasida {"ok":true} javobini tekshiring. Saytni yangilab, Sozlamalar menyusini oching.

Gemini vositalariga shaxsiy kalit kerak. Oddiy matn qidiruvi va oldin rejalashtirilgan xabarlarni bekor qilish barcha tariflarda ishlaydi. Avvalgi bepul imkoniyatlarning bir qismi endi obunaga bog‘liq. O‘zgarish haqida foydalanuvchilarga oldindan xabar bering.

To‘liq ZIP ichidagi darkchat papkasi loyiha ildizi. Yangilash ZIP faylini avvalgi Ultra Premium yoki Admin Postgres versiyasiga qo‘llash mumkin. Birini tanlang.
