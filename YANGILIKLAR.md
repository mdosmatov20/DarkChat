# DarkChat Plus

Avval SQLite bazasi va media fayllari nusxasini saqlang. Eski serverdagi DB_FILE, doimiy disk, muhit o‘zgaruvchilari va AI kalitlarining sozlamalarini saqlab qoling. Arxiv ichidagi darkchat jildi server ildizi bo‘lsin. Node.js 22.13+ va npm start bilan ishga tushiring. Baza jadvallari avtomatik qo‘shiladi. Bitta server nusxasi ishlating.

## Sozlamalar

- Xabarlar → Rejalashtirilgan xabarlar. Chat, matn va qurilmadagi mahalliy vaqtni tanlang. Ko‘pi bilan 30 ta matn, oldindan 366 kungacha. Server o‘chiq bo‘lsa, navbat qayta ishga tushganda bajariladi. Chatni tark etish navbatni bekor qiladi.
- Xabarlar → Avtomatik o‘chirish. Faqat shu chatdagi yangi chiquvchi xabarlaringizni barcha uchun o‘chiradi. O‘chirish vaqti yuborishda belgilanadi. Alohida saqlangan nusxalar, eksport va zaxiralar qolishi mumkin.
- Xabarlar → Saqlangan xabarlar. Xabarning uch nuqtali menyusidan ham saqlash mumkin.
- Maxfiylik → Chatni PIN bilan qulflash. 4–12 raqam. Qayta kirishda oynani qulflaydi, yon paneldagi matnni yashiradi. Server PIN xeshini tekshiradi. Bu interfeys qulfi, API yoki bazaga kirishni cheklamaydi. Shifrlash vazifasini bajarmaydi. PIN ni olib tashlash uchun avval eskisini kiriting.
- Maxfiylik → Ko‘rinmas rejim. Onlayn va yozish belgilari yashiriladi. O‘qilganlik belgisi saqlanadi.
- Maxfiylik → Qurilmalar. Brauzer ma’lumotlaridan taxminiy qurilma turi va kirish vaqti olinadi. Boshqa seansni tugatish mumkin.
- Hisob → Shaxsiy dizayn. Ranglar va burchaklar shu qurilma brauzerida har bir hisob uchun alohida saqlanadi.
- Faollik → Yutuqlar va kunlik kirish. Hisobga kirish yoki sahifani ochish UTC+5 kuni bo‘yicha 2 ball, ketma-ket har yettinchi kun jami 10 ball beradi. Bir kun qoldirilsa hisob qaytadan boshlanadi. Rekord saqlanadi. 7 kunlik rekorddan keyin o‘z profilingiz yonida olov belgisi chiqadi.
