# DarkAI va Gemini

To‘liq ZIP ichidagi darkchat papkasini ilova ildizi sifatida ishlating. DarkAI-Update.zip faqat DarkChat-Ecosystem.zip versiyasi uchun. Yangilashdan oldin kod va bazalarning zaxirasini saqlang. GitHub’dagi kod boshqa versiya bo‘lsa, farqlarini solishtiring. Railway’dagi volume va admin bazasi sozlamalarini o‘zgartirmang. npm ci va npm start serverda bajariladi.

DarkAI → Gemini ulash orqali shaxsiy kalitni saqlang. Kalitni GitHub’ga yoki chatga yubormang. “Kalit saqlandi” models so‘rovi muvaffaqiyatli bo‘lganini bildiradi. Tanlangan modelga ruxsat va kvota alohida tekshiriladi. “Ulangan” belgisi birinchi matn kelganda paydo bo‘ladi.

Tezkor rejim ixtiyoriy. U oxirgi 4 ta tarix yozuvini ishlatadi va javob uchun 1024 token chegarasini so‘raydi. Oddiy rejimda 4096 token. Chat kontekstini alohida yoqsangiz u ham yuboriladi. Matnni tabiiylashtirishda to‘liq rejim ishlaydi. Uzun javob uchun Tezkor rejimni o‘chiring.

Taymer yuborishdan yakunigacha o‘tgan vaqtni ko‘rsatadi. Kalitni saqlash vaqti alohida hisoblanadi. Gemini javobi DarkAI suhbatida bosqichma-bosqich chiqadi. Tarmoq uzilishi yoki ayrim vaqtinchalik server xatolarida birinchi bo‘lakdan oldin 750 ms dan so‘ng ko‘pi bilan bitta avtomatik takror bo‘ladi. 429 limitida avtomatik takrorlanmaydi. Qo‘lda qayta yuborish qo‘shimcha kvota ishlatishi mumkin. To‘xtatish oqimni bekor qiladi. Yakunlanmagan matn suhbat tarixiga yozilmaydi.

Sinov Gemini o‘rnini bosuvchi mahalliy serverda bajarildi. Haqiqiy javob vaqti model, kvota va tarmoqqa bog‘liq. Boshqa bo‘limlardagi PDF, rasm va tarjima uchun oqimli javob qo‘shilmagan.
