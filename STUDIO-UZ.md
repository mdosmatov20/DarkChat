# DarkChat Studio

Serverga darkchat papkasining ichidagi fayllarni joylang. Eski DB_FILE va media diski saqlansin. Avval bazani zaxiralang. Node.js 22.13+ bilan npm start. Jadvallar server ochilganda yaratiladi. Foydalanuvchi qurilmasiga Node.js kerak emas.

## Dizayn

Kirish ekranidagi dizayn nomini yoki chat qidiruvi yonidagi palitrani bosing. Effektlar va Sodda guruhlaridagi to‘rt namuna orasidan tanlang. Tanlov brauzerda saqlanadi.

## Sozlamalar → DarkChat Studio

- Matnli hikoyalar 24 soat davomida shaxsiy chatlardagi suhbatdoshlarga ko‘rinadi. Erta o‘chirish mumkin.
- Papka uchun chatni tanlab, nomini yozing. Bir chatga bitta papka. Nomni o‘chirish chatni papkadan chiqaradi.
- Chat ovozlari brauzer ochiqligida, sahifaga bir marta bosilganidan keyin ishlaydi. Ovozsiz tanlovi ilova tovushini o‘chiradi.
- Profil effektlari o‘zingiz va shaxsiy chatdagi suhbatdoshlaringiz uchun. Tug‘ilgan kun ixtiyoriy, yil saqlanmaydi. Oy va kun shaxsiy suhbatdoshlarga ko‘rinadi. Eslatma kirishda chiqadi.
- Statistika o‘chirilmagan xabarlarni sanaydi.
- Kanal yaratuvchisi Owner bo‘ladi. Owner admin va moderatorni, admin moderatorni tayinlaydi. Yuqori rol quyi roldagi a’zoning xabarini o‘chira oladi. Member tanlansa rol olib tashlanadi.
- Gemini uchun Sozlamalar → DarkAI · Gemini orqali shaxsiy kalit va mos model ulang. Xizmat narxlari va limitlari hisobingizga bog‘liq. Avtomatik tarjimani tanlangan chat uchun yoqsangiz, shu oynada ochiq chatga kelgan yangi matnlar Gemini xizmatiga yuboriladi. AI xulosa uchun chatni o‘qishdan oldin uni Sozlamalarda tanlang. Oxirgi 40 tagacha o‘qilmagan matn, ko‘pi bilan 12 000 belgi ishlatiladi. Maxfiy matn va audioni yuborishdan oldin suhbatdoshdan rozilik oling.

## Chat ichida

- Biriktirish orqali MP3, WAV yoki OGG yuboring. Audio pleyerdagi matnga aylantirish tugmasi 8 MB gacha bo‘lgan faylni tasdiqdan so‘ng Gemini xizmatiga yuboradi.
- Chat yuqorisidagi fon tugmasi kanal va saqlangan xabarlar uchun ham ishlaydi.
- Premium hisobda olmosni bosing. Tanlangan emoji alohida yuborilganida animatsiya ko‘rinadi. Qurilmada harakatni kamaytirish yoqilsa, effektlar to‘xtaydi.
- Matn qoralamalari 460 ms tanaffusdan so‘ng serverga yoziladi. Ular server bazasida oddiy matnda saqlanadi. Yozish davom etayotgan oynadagi matn avtomatik almashtirilmaydi.
- Spam himoyasi 30 soniya ichida bir chatga uchinchi aynan takroriy oddiy matnni bloklaydi. Mavjud tezlik cheklovi ham saqlangan.
