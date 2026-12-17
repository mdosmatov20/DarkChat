# DarkChat — admin hisoblari uchun PostgreSQL

1. Avval SQLite bazasi va PostgreSQL’ning zaxira nusxalarini oling. DarkChat’ning mavjud volume va DB_FILE sozlamalarini saqlang.
2. ZIP ichidagi darkchat papkasini ilova ildizi sifatida joylang. Serverda npm ci va npm start ishlatiladi.
3. Railway → DarkChat → Variables ichida Postgres xizmatiga havola qo‘shing. Xizmat nomi boshqacha bo‘lsa, havolada o‘sha nomni tanlang.

```env
ADMIN_DATABASE_URL=${{Postgres.DATABASE_URL}}
OWNER_USERNAME=admin2012
```

OWNER_USERNAME uchun mavjud egasining loginini yozing. Bu sozlama Ballar boshqaruvi uchun ishlatiladi, loginni o‘zgartirmaydi.
Ikkala baza ham yangi bo‘lsa, birinchi ishga tushirish uchun ADMIN_USERNAME va ADMIN_PASSWORD ni ham kiriting. 12–200 belgili yangi maxfiy parol tanlang. Mavjud hisob paroli shu o‘zgaruvchi orqali yangilanmaydi.

4. Yangi kod va sozlamalarni birga ishga tushiring. Bo‘sh darkchat_admin_accounts jadvaliga SQLite’dagi adminlar avtomatik ko‘chadi. /admin sahifasida “Admin · PostgreSQL” yozuvini tekshiring.
5. “Parolni almashtirish” orqali skrinshotda ko‘ringan eski parolni yangilang. Eski seanslar va Passkey kalitlari bekor qilinadi. Qayta kiring va kerak bo‘lsa Passkey’ni yangidan sozlang.

## Parol esdan chiqqanda

DarkChat xizmatining Bash konsolida package.json turgan papkada bajaring. Postgres konsolida ilova fayllari yo‘q. Login boshqacha bo‘lsa, admin2012 o‘rniga haqiqiy loginni yozing.

```bash
NODE=$(command -v node || find /mise/installs/node -type f -name node -print -quit 2>/dev/null)
read -rsp 'Yangi parol: ' PW
printf '\n'
printf '%s' "$PW" | "$NODE" scripts/reset-admin-password.js admin2012 --stdin
unset PW
```

## Saqlash

PostgreSQL’da admin identifikatori, login, parol xeshi va vaqt belgilari saqlanadi. SQLite’da bog‘lanish uchun profil, login, rol va PostgreSQL identifikatori qoladi. Oddiy hisoblar, chatlar, ballar, seanslar va 2FA SQLite’da qoladi. Har ikki bazani alohida zaxiralang. Eski zaxiralar va admin-password.txt faylini maxfiy saqlang.

Ko‘chirishdan keyin ADMIN_DATABASE_URL ni olib tashlamang. PostgreSQL ishlamasa ilova ishga tushmaydi. Avval ulanishni tiklang. Faqat PostgreSQL orqali chatlar yoki 2FA tiklanmaydi.
