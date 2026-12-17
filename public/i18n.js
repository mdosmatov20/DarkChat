'use strict';
/**
 * Tiny i18n layer: Uzbek (Latin), Russian, English.
 *   I18N.t('key', {param})     translate (strings may use {param})
 *   I18N.tp('key', n)          plural-aware translate ({n} is filled in)
 *   I18N.err(serverMessage)    translate known server error messages
 *   I18N.set('uz'|'ru'|'en')   switch language (saved in localStorage)
 *   I18N.onChange(fn)          run fn after every language change
 * Static markup uses data-i18n, data-i18n-ph (placeholder), data-i18n-title (title + aria-label).
 * Each entry below is [English, Russian, Uzbek].
 */
(() => {
  const LANGS = [
    { code: 'uz', label: "O'zbekcha", short: 'UZ' },
    { code: 'ru', label: 'Русский', short: 'RU' },
    { code: 'en', label: 'English', short: 'EN' },
  ];
  const IDX = { en: 0, ru: 1, uz: 2 };

  const K = {
    "ai.dev.title": ["Developer API keys", "Ключи API для приложений", "Ilovalar uchun API kalitlari"],
    "ai.dev.endpoint": ["Base URL", "Базовый URL", "API manzili"],
    "ai.dev.onetime": ["Copy this key now. It is shown only once.", "Скопируйте ключ сейчас. Он показывается один раз.", "Kalitni hozir nusxalang. U faqat bir marta ko‘rsatiladi."],
    "ai.dev.label": ["Application name", "Название приложения", "Ilova nomi"],
    "ai.dev.create": ["Create API key", "Создать ключ API", "API kaliti yaratish"],
    "ai.dev.active": ["External text API is enabled.", "Внешний текстовый API включён.", "Ilovalar uchun matn API yoqilgan."],
    "ai.dev.enable": ["Select Ollama as the provider to enable the external API.", "Выберите Ollama, чтобы включить внешний API.", "Ilovalar uchun API ishlashi uchun provayder sifatida Ollama’ni tanlang."],
    "ai.dev.revoke": ["Revoke", "Отозвать", "Bekor qilish"],
    "ai.dev.confirm": ["Revoke this API key? Connected apps will lose access.", "Отозвать ключ? Подключённые приложения потеряют доступ.", "Bu kalit bekor qilinsinmi? Ulangan ilovalar kirish huquqini yo‘qotadi."],
    "ai.dev.empty": ["No API keys created yet.", "Ключей API пока нет.", "Hozircha API kaliti yaratilmagan."],
    "ai.thread.select": ["AI chats", "Чаты с ИИ", "AI suhbatlari"],
    "ai.thread.default": ["Main AI chat", "Основной чат с ИИ", "Asosiy AI suhbati"],
    "ai.thread.new": ["New AI chat", "Новый чат с ИИ", "Yangi AI suhbati"],
    "ai.thread.rename": ["Rename AI chat", "Переименовать чат с ИИ", "AI suhbati nomini o‘zgartirish"],
    "ai.thread.delete": ["Delete AI chat", "Удалить чат с ИИ", "AI suhbatini o‘chirish"],
    "ai.thread.delete.confirm": ["Delete this AI chat and its messages?", "Удалить этот чат с ИИ и его сообщения?", "Bu AI suhbati va undagi xabarlar o‘chirilsinmi?"],
    "ai.thread.name": ["Chat name", "Название чата", "Suhbat nomi"],
    "ai.context.choose": ["Messenger chat to use as context", "Беседа для контекста", "Kontekst uchun messenjer suhbati"],
    "ai.context.none": ["No chat context", "Без контекста беседы", "Suhbat kontekstisiz"],
    "ai.config": ["AI provider settings", "Настройки провайдера ИИ", "AI provayder sozlamalari"],
    "ai.config.ollama": ["Ollama (local)", "Ollama (локально)", "Ollama (mahalliy)"],
    "ai.config.ollama.help": ["Run Ollama on the same computer as the DarkChat server and download the selected model. No API key is needed.", "Запустите Ollama на компьютере с сервером DarkChat и загрузите выбранную модель. Ключ API не нужен.", "Ollama’ni DarkChat serveri ishlayotgan kompyuterda ishga tushiring va tanlangan modelni yuklang. API kaliti kerak emas."],
    "ai.config.offline": ["Offline only", "Только офлайн", "Faqat oflayn"],
    "ai.config.provider": ["Provider", "Провайдер", "Provayder"],
    "ai.config.model": ["Model", "Модель", "Model"],
    "ai.config.base": ["Approved API endpoint", "Разрешённый адрес API", "Tasdiqlangan API manzili"],
    "ai.config.key": ["API key", "Ключ API", "API kaliti"],
    "ai.config.keep": ["Leave blank to keep the key", "Оставьте пустым, чтобы сохранить ключ", "Kalitni saqlash uchun bo‘sh qoldiring"],
    "notify": ["Notifications", "Уведомления", "Bildirishnomalar"],
    "notify.empty": ["No notifications yet.", "Пока нет уведомлений.", "Hozircha bildirishnomalar yo‘q."],
    "notify.readall": ["Mark all as read", "Отметить всё прочитанным", "Barchasini o‘qilgan deb belgilash"],
    "notify.desktop.on": ["Enable desktop alerts", "Включить системные уведомления", "Tizim bildirishnomalarini yoqish"],
    "notify.desktop.off": ["Turn off desktop alerts", "Отключить системные уведомления", "Tizim bildirishnomalarini o‘chirish"],
    "notify.denied": ["Desktop alerts are unavailable. Check the app or browser permissions.", "Системные уведомления недоступны. Проверьте разрешения приложения или браузера.", "Tizim bildirishnomalari mavjud emas. Ilova yoki brauzer ruxsatlarini tekshiring."],
    "notify.dm": ["New message from {name}", "Новое сообщение от {name}", "{name}dan yangi xabar"],
    "notify.mention": ["{name} mentioned you", "{name} упомянул(а) вас", "{name} sizni eslatdi"],
    "notify.call": ["Incoming DarkChat call", "Входящий звонок DarkChat", "DarkChat orqali kiruvchi qo‘ng‘iroq"],
    "a.live.online": ["Live", "В реальном времени", "Jonli"],
    "a.live.connect": ["Connecting…", "Подключение…", "Ulanmoqda…"],
    "a.contact": ["Message", "Написать", "Xabar yozish"],
    "upload.progress": ["Uploading {n}%", "Загрузка {n}%", "Yuklanmoqda {n}%"],
    "saved": ["Saved Messages", "Избранное", "Saqlangan xabarlar"],
    "saved.sub": ["Your private space for messages and files", "Личное место для сообщений и файлов", "Xabar va fayllaringiz uchun shaxsiy joy"],
    "saved.confirm": ["Added to Saved Messages", "Добавлено в Избранное", "Saqlangan xabarlarga qo‘shildi"],
    "forward": ["Forward", "Переслать", "Uzatish"],
    "forward.from": ["Forwarded from {name}", "Переслано от {name}", "{name}dan uzatildi"],
    "forward.confirm": ["Message forwarded", "Сообщение переслано", "Xabar uzatildi"],
    "attach": ["Attach files", "Прикрепить файлы", "Fayl biriktirish"],
    "remove.file": ["Remove file", "Убрать файл", "Faylni olib tashlash"],
    "files.max": ["Up to four attachments per message", "До четырёх вложений в сообщении", "Bir xabarga to‘rttagacha fayl biriktirish mumkin"],
    "download": ["Download", "Скачать", "Yuklab olish"],
    "preview": ["Open preview", "Открыть просмотр", "Ko‘rib chiqish"],
    "format": ["Text formatting", "Форматирование текста", "Matnni formatlash"],
    "bold": ["Bold", "Полужирный", "Qalin"],
    "italic": ["Italic", "Курсив", "Kursiv"],
    "strike": ["Strikethrough", "Зачёркнутый", "Chizilgan"],
    "code": ["Monospace", "Моноширинный", "Monospace kod"],
    "spoiler": ["Spoiler", "Спойлер", "Yashirin matn"],
    "poll": ["Poll", "Опрос", "So‘rovnoma"],
    "poll.create": ["Create poll", "Создать опрос", "So‘rovnoma yaratish"],
    "poll.question": ["Question", "Вопрос", "Savol"],
    "poll.option": ["Option {n}", "Вариант {n}", "{n}-variant"],
    "poll.add": ["Add option", "Добавить вариант", "Variant qo‘shish"],
    "poll.remove": ["Remove option", "Удалить вариант", "Variantni olib tashlash"],
    "poll.votes": ["Votes: {n}", "Голосов: {n}", "Ovozlar: {n}"],
    "profile.avatar": ["Avatar", "Аватар", "Profil rasmi"],
    "profile.cover": ["Cover image", "Обложка профиля", "Profil muqovasi"],
    "search.room": ["Search this chat", "Поиск в этом чате", "Shu chatdan qidirish"],
    "wall": ["Chat background", "Фон чата", "Chat foni"],
    "wall.default": ["Default", "Стандартный", "Standart"],
    "wall.aurora": ["Aurora", "Сияние", "Shafaq"],
    "wall.dusk": ["Dusk", "Сумерки", "Oqshom"],
    "wall.ocean": ["Ocean", "Океан", "Okean"],
    "wall.sand": ["Sand", "Песок", "Qum"],
    "wall.image": ["Upload your own image", "Загрузить своё изображение", "Shaxsiy rasm yuklash"],
    "call.actions": ["Call options", "Варианты звонка", "Qo‘ng‘iroq turlari"],
    "call.voice": ["Voice call", "Голосовой звонок", "Ovozli qo‘ng‘iroq"],
    "call.video": ["Video call", "Видеозвонок", "Videoqo‘ng‘iroq"],
    "call.screen": ["Screen share", "Демонстрация экрана", "Ekran ulashish"],
    "call.ringing": ["Calling…", "Звоним…", "Qo‘ng‘iroq qilinmoqda…"],
    "call.incoming": ["Incoming call", "Входящий звонок", "Kiruvchi qo‘ng‘iroq"],
    "call.connecting": ["Connecting…", "Подключение…", "Ulanmoqda…"],
    "call.connected": ["Connected", "Подключено", "Ulandi"],
    "call.accept": ["Accept", "Принять", "Qabul qilish"],
    "call.decline": ["Decline", "Отклонить", "Rad etish"],
    "call.end": ["End call", "Завершить звонок", "Qo‘ng‘iroqni yakunlash"],
    "call.play": ["Play call audio", "Включить воспроизведение", "Qo‘ng‘iroq ovozini ijro etish"],
    "call.start.audio": ["Turn mic on", "Включить микрофон", "Mikrofonni yoqish"],
    "call.stop.audio": ["Turn mic off", "Выключить микрофон", "Mikrofonni o‘chirish"],
    "call.start.video": ["Turn camera on", "Включить камеру", "Kamerani yoqish"],
    "call.stop.video": ["Turn camera off", "Выключить камеру", "Kamerani o‘chirish"],
    "call.start.screen": ["Share screen", "Показать экран", "Ekranni ulashish"],
    "call.stop.screen": ["Stop sharing", "Остановить показ", "Ulashishni to‘xtatish"],
    "call.unavailable.audio": ["Mic unavailable. You can still listen.", "Микрофон недоступен. Вы можете слушать.", "Mikrofon ishlamadi. Suhbatdoshni eshitishingiz mumkin."],
    "call.unavailable.video": ["Camera unavailable. You can still join or share your screen.", "Камера недоступна. Можно продолжить звонок или показать экран.", "Kamera ishlamadi. Qo‘ng‘iroqda qolishingiz yoki ekran ulashishingiz mumkin."],
    "call.unavailable.screen": ["Screen sharing could not start. You can stay in the call.", "Показ экрана не начался. Можно продолжить звонок.", "Ekran ulashish boshlanmadi. Qo‘ng‘iroqda qolishingiz mumkin."],
    "call.reconnect": ["Connection interrupted…", "Соединение прервано…", "Ulanish uzildi…"],
    "call.failed": ["The call connection could not be established.", "Не удалось установить соединение.", "Qo‘ng‘iroq ulanmagan."],
    "call.secure": ["Calls need WebRTC and HTTPS (or localhost).", "Для звонков нужны WebRTC и HTTPS (или localhost).", "Qo‘ng‘iroqlar uchun WebRTC va HTTPS (yoki localhost) kerak."],
    "call.reason.declined": ["Call declined", "Звонок отклонён", "Qo‘ng‘iroq rad etildi"],
    "call.reason.timeout": ["Call unanswered", "На звонок не ответили", "Qo‘ng‘iroqqa javob berilmadi"],
    "call.reason.disconnected": ["Call disconnected", "Звонок прерван", "Qo‘ng‘iroq uzildi"],
    /* auth */
    'sub.login': ['Sign in to continue', 'Войдите, чтобы продолжить', 'Davom etish uchun tizimga kiring'],
    'sub.register': ['Pick a username to get started', 'Выберите имя пользователя, чтобы начать', 'Boshlash uchun foydalanuvchi nomini tanlang'],
    'tab.login': ['Sign in', 'Войти', 'Kirish'],
    'tab.register': ['Create account', 'Создать аккаунт', 'Hisob yaratish'],
    'f.username': ['Username', 'Имя пользователя', 'Foydalanuvchi nomi'],
    'f.username.ph': ['letters, digits, _', 'буквы, цифры, _', 'harflar, raqamlar, _'],
    'f.display': ['Display name', 'Отображаемое имя', "Ko'rinadigan ism"],
    'f.display.ph': ['How others see you', 'Как вас будут видеть', "Boshqalar sizni qanday ko'radi"],
    'f.password': ['Password', 'Пароль', 'Parol'],
    'f.password.ph': ['At least 8 characters', 'Не менее 8 символов', 'Kamida 8 ta belgi'],
    'tagline': ['Fast. Private. Beautifully dark.', 'Быстро. Приватно. Красиво и темно.', "Tez. Maxfiy. Go'zal va qorong'i."],

    /* sidebar */
    'side.aria': ['Conversations', 'Беседы', 'Suhbatlar'],
    'search.ph': ['Search messages…', 'Поиск сообщений…', 'Xabarlarni qidirish…'],
    'admin.panel': ['Admin panel', 'Админ-панель', 'Admin paneli'],
    'theme': ['Toggle theme', 'Сменить тему', 'Mavzuni almashtirish'],
    'profile': ['Profile', 'Профиль', 'Profil'],
    'lang': ['Language', 'Язык', 'Til'],
    'channels': ['Channels', 'Каналы', 'Kanallar'],
    'browse': ['Browse', 'Обзор', "Ko'rish"],
    'new': ['+ New', '+ Новый', '+ Yangi'],
    'new.channel': ['New channel', 'Новый канал', 'Yangi kanal'],
    'dms': ['Direct messages', 'Личные сообщения', 'Shaxsiy xabarlar'],
    'dms.empty': ['Start a private chat with someone.', 'Начните личный чат с кем-нибудь.', 'Kimdir bilan shaxsiy suhbat boshlang.'],
    'you': ['You', 'Вы', 'Siz'],
    'msg.deleted': ['Message deleted', 'Сообщение удалено', "Xabar o'chirilgan"],
    'msg.none': ['No messages yet', 'Сообщений пока нет', "Hozircha xabar yo'q"],

    /* chat */
    'menu.open': ['Open conversations', 'Открыть беседы', 'Suhbatlarni ochish'],
    'leave': ['Leave', 'Покинуть', 'Chiqish'],
    'composer.ph': ['Write a message…', 'Напишите сообщение…', 'Xabar yozing…'],
    'composer.aria': ['Message', 'Сообщение', 'Xabar'],
    'send': ['Send', 'Отправить', 'Yuborish'],
    'loading': ['Loading…', 'Загрузка…', 'Yuklanmoqda…'],
    'scroll.up': ['Scroll up for earlier messages', 'Прокрутите вверх, чтобы увидеть прошлые сообщения', "Oldingi xabarlar uchun yuqoriga suring"],
    'hello': ['No messages yet. Say hello 👋', 'Сообщений пока нет. Поздоровайтесь 👋', "Hozircha xabar yo'q. Salom deng 👋"],
    'first': ['Be the first to write here.', 'Напишите здесь первым.', "Bu yerda birinchi bo'lib yozing."],
    'today': ['Today', 'Сегодня', 'Bugun'],
    'yesterday': ['Yesterday', 'Вчера', 'Kecha'],
    'online': ['online', 'в сети', 'onlayn'],
    'offline': ['offline', 'не в сети', 'oflayn'],
    'chan.sub': ['Everyone in this channel sees these messages', 'Эти сообщения видят все участники канала', "Bu xabarlarni kanalning barcha a'zolari ko'radi"],
    'typing.1': ['{a} is typing', '{a} печатает', '{a} yozmoqda'],
    'typing.2': ['{a} and {b} are typing', '{a} и {b} печатают', '{a} va {b} yozmoqda'],
    'typing.n': ['Several people are typing', 'Печатают несколько человек', 'Bir necha kishi yozmoqda'],
    'edited': ['edited', 'изменено', 'tahrirlangan'],
    'seen': ['Seen', 'Просмотрено', "Ko'rildi"],
    'message.actions': ['Message actions', 'Действия с сообщением', 'Xabar amallari'],
    'react': ['React', 'Реакция', 'Reaksiya'],
    'reply': ['Reply', 'Ответить', 'Javob berish'],
    'edit': ['Edit', 'Изменить', 'Tahrirlash'],
    'delete': ['Delete', 'Удалить', "O'chirish"],
    'replying': ['Replying to', 'Ответ для', 'Javob:'],
    'reply.cancel': ['Cancel reply', 'Отменить ответ', 'Javobni bekor qilish'],
    'msg.deleted.q': ['Deleted message', 'Удалённое сообщение', "O'chirilgan xabar"],
    'msg.notloaded': ['That message is not loaded yet', 'Это сообщение ещё не загружено', 'Bu xabar hali yuklanmagan'],
    'confirm.delete': ['Delete this message?', 'Удалить это сообщение?', "Bu xabarni o'chirasizmi?"],
    'edit.aria': ['Edit message', 'Изменить сообщение', 'Xabarni tahrirlash'],
    'cancel': ['Cancel', 'Отмена', 'Bekor qilish'],
    'save': ['Save', 'Сохранить', 'Saqlash'],
    'confirm.leave': ['Leave #{name}?', 'Покинуть #{name}?', '#{name} kanalidan chiqasizmi?'],
    'ch.name': ['Channel name', 'Название канала', 'Kanal nomi'],
    'ch.name.ph': ['e.g. design-ideas', 'напр. design-ideas', 'masalan, design-ideas'],
    'ch.topic': ['Topic', 'Тема', 'Mavzu'],
    'ch.topic.ph': ['What is it about? (optional)', 'О чём канал? (необязательно)', 'Bu nima haqida? (ixtiyoriy)'],
    'ch.create': ['Create channel', 'Создать канал', 'Kanal yaratish'],
    'ch.browse': ['Browse channels', 'Обзор каналов', "Kanallarni ko'rish"],
    'members': [
      { one: '{n} member', other: '{n} members' },
      { one: '{n} участник', few: '{n} участника', many: '{n} участников', other: '{n} участника' },
      { other: "{n} a'zo" },
    ],
    'open': ['Open', 'Открыть', 'Ochish'],
    'join': ['Join', 'Вступить', "Qo'shilish"],
    'dm.new': ['New direct message', 'Новое личное сообщение', 'Yangi shaxsiy xabar'],
    'dm.search.ph': ['Search by username…', 'Поиск по имени пользователя…', "Foydalanuvchi nomi bo'yicha qidirish…"],
    'users.none': ['No users found', 'Пользователи не найдены', 'Foydalanuvchilar topilmadi'],
    'search.none': ['No messages found', 'Сообщения не найдены', 'Xabarlar topilmadi'],
    'room': ['room', 'чат', 'xona'],
    'signout': ['Sign out', 'Выйти', 'Chiqish'],
    'close': ['Close', 'Закрыть', 'Yopish'],
    'jump.bottom': ['Latest messages', 'К последним сообщениям', 'Oxirgi xabarlarga'],
    'copy': ['Copy', 'Копировать', 'Nusxalash'],
    'copied': ['Copied', 'Скопировано', 'Nusxalandi'],
    'welcome': ['Welcome to DarkChat 🎉', 'Добро пожаловать в DarkChat 🎉', 'DarkChat ga xush kelibsiz 🎉'],

    /* DarkAI */
    'ai.name': ['DarkAI', 'DarkAI', 'DarkAI'],
    'ai.open': ['Ask DarkAI', 'Спросить DarkAI', "DarkAI dan so'rash"],
    'ai.sub': ['Your smart chat helper', 'Ваш умный помощник в чате', 'Chatdagi aqlli yordamchingiz'],
    'ai.item.sub': ['Ask anything, summarize chats', 'Спросите что угодно, перескажите чат', 'Istalgan savol, chat xulosasi'],
    'ai.ph': ['Ask DarkAI…', 'Спросите DarkAI…', "DarkAI dan so'rang…"],
    'ai.hello': [
      "Hi, I'm DarkAI ✨ I can answer questions, summarize your open chat, suggest replies and translate messages.",
      'Привет, я DarkAI ✨ Отвечаю на вопросы, кратко пересказываю открытый чат, подсказываю ответы и перевожу сообщения.',
      "Salom, men DarkAI ✨ Savollarga javob beraman, ochiq chatni qisqacha bayon qilaman, javob tavsiya qilaman va xabarlarni tarjima qilaman.",
    ],
    'ai.thinking': ['Thinking', 'Думаю', "O'ylayapman"],
    'ai.clear': ['Clear conversation', 'Очистить переписку', 'Suhbatni tozalash'],
    'ai.clear.confirm': ['Clear your conversation with DarkAI?', 'Очистить переписку с DarkAI?', "DarkAI bilan suhbatni tozalaysizmi?"],
    'ai.ctx': ['Use the open chat as context', 'Использовать открытый чат как контекст', 'Ochiq chatni kontekst sifatida ishlatish'],
    'ai.ctx.on': ['Chat context is on', 'Контекст чата включён', 'Chat konteksti yoqilgan'],
    'ai.ctx.tag': ['Reading: {name}', 'Читаю: {name}', "O'qiyapman: {name}"],
    'ai.chip.humanize': ['Humanize', 'Сделать текст естественнее', 'Matnni tabiiylashtirish'],
    'ai.humanize.ph': ['Paste the text you want to make more natural…', 'Вставьте текст, который хотите сделать естественнее…', 'Tabiiyroq yozilishini istagan matningizni joylang…'],
    'ai.humanize.offline': ['Humanize needs an AI provider. Ask the server admin to connect one.', 'Для этой функции нужен ИИ-провайдер. Попросите администратора подключить его.', 'Bu funksiya uchun AI provayderi kerak. Server administratoridan uni ulashni so‘rang.'],
    'ai.chip.sum': ['Summarize this chat', 'Кратко о чате', 'Chat xulosasi'],
    'ai.p.sum': ['Summarize this chat in a few bullet points.', 'Кратко перескажи этот чат в нескольких пунктах.', "Ushbu chatni bir necha band bilan qisqacha bayon qil."],
    'ai.chip.reply': ['Suggest a reply', 'Предложи ответ', 'Javob taklif qil'],
    'ai.p.reply': ['Suggest 3 short replies I could send next.', 'Предложи 3 коротких ответа, которые я могу отправить.', "Men yuborishim mumkin bo'lgan 3 ta qisqa javob taklif qil."],
    'ai.chip.tr': ['Translate recent messages', 'Переведи последние сообщения', 'Oxirgi xabarlarni tarjima qil'],
    'ai.p.tr': ['Translate the latest messages of this chat into English.', 'Переведи последние сообщения этого чата на русский.', "Ushbu chatning oxirgi xabarlarini o'zbek tiliga tarjima qil."],
    'ai.chip.help': ['What can you do?', 'Что ты умеешь?', 'Nimalar qila olasan?'],
    'ai.p.help': ['What can you do?', 'Что ты умеешь?', 'Nimalar qila olasan?'],
    'ai.chip.joke': ['Tell me a joke', 'Расскажи шутку', 'Latifa ayt'],
    'ai.p.joke': ['Tell me a short, clean joke.', 'Расскажи короткую шутку.', 'Qisqa latifa ayt.'],
    'ai.offline': ['Offline mode · add an API key for full AI', 'Офлайн-режим · добавьте ключ API для полного ИИ', "Oflayn rejim · to'liq AI uchun API kalit qo'shing"],
    'ai.online': ['Powered by {model}', 'На базе {model}', '{model} asosida'],
    'ai.error': ['DarkAI could not answer right now', 'DarkAI сейчас не может ответить', 'DarkAI hozir javob bera olmadi'],

    /* admin */
    'a.title': ['Admin', 'Админ', 'Admin'],
    'a.signin.sub': ['Sign in with an admin account', 'Войдите с учётной записью администратора', 'Administrator hisobi bilan kiring'],
    'a.notadmin': ['This account is not an admin.', 'Этот аккаунт не является администратором.', 'Bu hisob administrator emas.'],
    'a.panel.title': ['DarkChat admin', 'Администрирование DarkChat', 'DarkChat administratori'],
    'a.back': ['Back to chat', 'Назад в чат', 'Chatga qaytish'],
    'a.tab.users': ['Users', 'Пользователи', 'Foydalanuvchilar'],
    'a.tab.messages': ['Messages', 'Сообщения', 'Xabarlar'],
    'a.tab.log': ['Activity log', 'Журнал действий', 'Harakatlar jurnali'],
    'a.search.ph': ['Search…', 'Поиск…', 'Qidirish…'],
    'a.s.online': ['Online', 'Онлайн', 'Onlayn'],
    'a.s.banned': ['Banned', 'Заблокировано', 'Bloklangan'],
    'a.s.dms': ['DM rooms', 'Личные чаты', 'Shaxsiy chatlar'],
    'a.s.db': ['Database', 'База данных', "Ma'lumotlar bazasi"],
    'a.h.user': ['User', 'Пользователь', 'Foydalanuvchi'],
    'a.h.joined': ['Joined', 'Регистрация', "Qo'shilgan"],
    'a.h.msgs': ['Msgs', 'Сообщ.', 'Xabar'],
    'a.h.status': ['Status', 'Статус', 'Holat'],
    'a.h.actions': ['Actions', 'Действия', 'Amallar'],
    'a.h.channel': ['Channel', 'Канал', 'Kanal'],
    'a.h.members': ['Members', 'Участники', "A'zolar"],
    'a.h.when': ['When', 'Когда', 'Qachon'],
    'a.h.admin': ['Admin', 'Админ', 'Admin'],
    'a.h.action': ['Action', 'Действие', 'Amal'],
    'a.h.target': ['Target', 'Цель', 'Maqsad'],
    'a.h.msg': ['Message', 'Сообщение', 'Xabar'],
    'a.b.banned': ['banned', 'заблокирован', 'bloklangan'],
    'a.b.admin': ['admin', 'админ', 'admin'],
    'a.b.default': ['default', 'по умолчанию', 'standart'],
    'a.unban': ['Unban', 'Разблокировать', 'Blokdan chiqarish'],
    'a.ban': ['Ban', 'Заблокировать', 'Bloklash'],
    'a.rmadmin': ['Remove admin', 'Снять права админа', 'Adminlikni olish'],
    'a.mkadmin': ['Make admin', 'Сделать админом', 'Admin qilish'],
    'a.resetpw': ['Reset password', 'Сбросить пароль', 'Parolni tiklash'],
    'a.edittopic': ['Edit topic', 'Изменить тему', 'Mavzuni tahrirlash'],
    'a.p.newpw': ['New password for @{u} (min 8 characters):', 'Новый пароль для @{u} (мин. 8 символов):', '@{u} uchun yangi parol (kamida 8 ta belgi):'],
    'a.c.deluser': ['Delete @{u} and all their messages? This cannot be undone.', 'Удалить @{u} и все его сообщения? Это нельзя отменить.', "@{u} va uning barcha xabarlarini o'chirasizmi? Buni qaytarib bo'lmaydi."],
    'a.p.topic': ['Channel topic:', 'Тема канала:', 'Kanal mavzusi:'],
    'a.c.delch': ['Delete #{n} and all its messages?', 'Удалить #{n} и все его сообщения?', "#{n} va uning barcha xabarlarini o'chirasizmi?"],
    'a.empty': ['Nothing here.', 'Здесь пока пусто.', "Hozircha bo'sh."],
    'a.note.msgs': [
      'Channel messages only. Direct messages are private and never shown here.',
      'Только сообщения каналов. Личные сообщения приватны и здесь не показываются.',
      "Faqat kanal xabarlari. Shaxsiy xabarlar maxfiy va bu yerda ko'rsatilmaydi.",
    ],
  };

  /* server error messages (English on the wire) -> translated */
  const E = {
    'Maintenance':['Maintenance in progress','Технические работы','Texnik xizmat davom etmoqda'],
    'Blocked':['Direct chat unavailable','Чат недоступен','Shaxsiy chat mavjud emas'],
    'Not enough points':['Not enough points','Недостаточно баллов','Ball yetarli emas'],
    'Duplicate message':['Duplicate message. Wait 30 seconds.','Повтор. Подождите 30 секунд.','Bir xil xabar. 30 soniya kuting.'],
    'Connect Gemini first':['Connect Gemini first','Подключите Gemini','Avval Gemini kalitini ulang'],
    'Check Gemini key or model':['Check Gemini key or model','Проверьте Gemini','Gemini kaliti yoki modelini tekshiring'],
    'Incorrect PIN':['Incorrect PIN','Неверный PIN','PIN xato'],
    'Try later':['Try later','Повторите позже','Keyinroq qayta urining'],
    'Check date and message':['Check date and message','Проверьте дату и текст','Kelajakdagi vaqtni tanlang va xabar kiriting'],
    'Queue full':['Limit of 30 scheduled messages','Лимит 30 сообщений','Ko‘pi bilan 30 ta xabar rejalashtirish mumkin'],
    'Enter a fresh 2FA or recovery code': ['Enter a fresh 2FA or recovery code','Введите новый код 2FA или код восстановления','Yangi 2FA kodini yoki tiklash kodini kiriting'],
    "API key not found.": ["API key not found.", "Ключ API не найден.", "API kaliti topilmadi."],
    "You can create up to 10 API keys.": ["You can create up to 10 API keys.", "Можно создать до 10 ключей API.", "10 tagacha API kaliti yaratish mumkin."],
    "Enter a name for the API key.": ["Enter a name for the API key.", "Введите название для ключа API.", "API kaliti uchun nom kiriting."],
    "Could not connect to Ollama on the DarkChat server.": ["Could not connect to Ollama on the DarkChat server.", "Не удалось подключиться к Ollama на сервере DarkChat.", "DarkChat serverida Ollama’ga ulanib bo‘lmadi."],
    "This model is not installed in Ollama.": ["This model is not installed in Ollama.", "Эта модель не установлена в Ollama.", "Bu model Ollama’da yuklanmagan."],
    "Ollama took too long to respond.": ["Ollama took too long to respond.", "Ollama не успела ответить.", "Ollama javob berishga ulgurmagan."],
    "Ollama could not answer right now.": ["Ollama could not answer right now.", "Ollama сейчас не может ответить.", "Ollama hozir javob bera olmadi."],
    "Only the AI owner can change this setting": ["Only the AI owner can change this setting", "Менять эту настройку может только владелец ИИ", "Faqat AI egasi bu sozlamani o‘zgartira oladi"],
    "Invalid AI provider settings": ["Invalid AI provider settings", "Некорректные настройки провайдера ИИ", "AI provayder sozlamalari xato"],
    "Enter an API key for this provider": ["Enter an API key for this provider", "Введите ключ API для этого провайдера", "Bu provayder uchun API kalitini kiriting"],
    "AI chat not found": ["AI chat not found", "Чат с ИИ не найден", "AI suhbati topilmadi"],
    "Too many AI chats": ["Too many AI chats", "Слишком много чатов с ИИ", "AI suhbatlari soni chegaraga yetdi"],
    "The AI owner account is protected": ["The AI owner account is protected", "Аккаунт владельца ИИ защищён", "AI egasi akkaunti himoyalangan"],
    "Invalid notification": ["Invalid notification", "Недействительное уведомление", "Bildirishnoma yaroqsiz"],
    "File is too large": ["File is too large", "Файл слишком большой", "Fayl juda katta"],
    "File is empty": ["File is empty", "Файл пуст", "Fayl bo‘sh"],
    "Storage limit reached": ["Storage limit reached", "Достигнут лимит хранилища", "Xotira chegarasiga yetildi"],
    "Too many uploads": ["Too many uploads", "Слишком много загрузок", "Yuklashlar soni ko‘payib ketdi"],
    "Unsupported image format": ["Unsupported image format", "Неподдерживаемый формат изображения", "Bu rasm formati qo‘llab-quvvatlanmaydi"],
    "Upload interrupted": ["Upload interrupted", "Загрузка прервана", "Yuklash uzilib qoldi"],
    "File not found": ["File not found", "Файл не найден", "Fayl topilmadi"],
    "Invalid attachment": ["Invalid attachment", "Недействительное вложение", "Biriktirma yaroqsiz"],
    "Invalid poll": ["Enter a question and two to eight different options", "Введите вопрос и от двух до восьми разных вариантов", "Savol va 2–8 ta turli variant kiriting"],
    "Poll not found": ["Poll not found", "Опрос не найден", "So‘rovnoma topilmadi"],
    "Invalid poll option": ["Invalid poll option", "Недействительный вариант", "Variant yaroqsiz"],
    "Invalid background": ["Invalid background", "Недопустимый фон", "Fon yaroqsiz"],
    "Backgrounds are available in direct chats": ["Backgrounds are available in direct chats", "Фоны доступны в личных чатах", "Fonlar shaxsiy chatlarda mavjud"],
    "Call not found": ["Call not found", "Звонок не найден", "Qo‘ng‘iroq topilmadi"],
    "Call is no longer available": ["Call is no longer available", "Звонок уже недоступен", "Qo‘ng‘iroq tugagan"],
    "Call is open in another tab": ["Call is open in another tab", "Звонок открыт в другой вкладке", "Qo‘ng‘iroq boshqa oynada ochilgan"],
    "Someone is already in a call": ["Someone is already in a call", "Один из участников уже разговаривает", "Suhbatdosh yoki siz boshqa qo‘ng‘iroqdasiz"],
    "This contact is offline": ["This contact is offline", "Контакт не в сети", "Suhbatdosh oflayn"],
    "Invalid call request": ["Invalid call request", "Недействительный запрос звонка", "Qo‘ng‘iroq so‘rovi yaroqsiz"],
    "Invalid call signal": ["Invalid call signal", "Недействительный сигнал звонка", "Qo‘ng‘iroq signali yaroqsiz"],
    'Please sign in': ['Please sign in', 'Пожалуйста, войдите в аккаунт', 'Iltimos, tizimga kiring'],
    'This account has been disabled': ['This account has been disabled', 'Этот аккаунт отключён', "Bu hisob o'chirib qo'yilgan"],
    'Admins only': ['Admins only', 'Только для администраторов', 'Faqat administratorlar uchun'],
    'Too many sign-ups, try again later': ['Too many sign-ups, try again later', 'Слишком много регистраций, попробуйте позже', "Ro'yxatdan o'tishlar juda ko'p, keyinroq urinib ko'ring"],
    'Username: 3-20 letters, digits or _': ['Username: 3-20 letters, digits or _', 'Имя пользователя: 3–20 букв, цифр или _', 'Foydalanuvchi nomi: 3–20 ta harf, raqam yoki _'],
    'Password must be 8-200 characters': ['Password must be 8-200 characters', 'Пароль должен содержать 8–200 символов', "Parol 8–200 ta belgidan iborat bo'lishi kerak"],
    'Username is taken': ['Username is taken', 'Это имя пользователя занято', 'Bu foydalanuvchi nomi band'],
    'Too many attempts, try again in a few minutes': ['Too many attempts, try again in a few minutes', 'Слишком много попыток, повторите через несколько минут', "Urinishlar juda ko'p, bir necha daqiqadan so'ng qayta urinib ko'ring"],
    'Wrong username or password': ['Wrong username or password', 'Неверное имя пользователя или пароль', "Foydalanuvchi nomi yoki parol noto'g'ri"],
    'Name cannot be empty': ['Name cannot be empty', 'Имя не может быть пустым', "Ism bo'sh bo'lishi mumkin emas"],
    'Too many channels created': ['Too many channels created', 'Создано слишком много каналов', "Juda ko'p kanal yaratildi"],
    'Channel name: 2-30 chars, a-z 0-9 -': ['Channel name: 2-30 chars, a-z 0-9 -', 'Название канала: 2–30 символов, a-z 0-9 -', 'Kanal nomi: 2–30 belgi, a-z 0-9 -'],
    'A channel with this name exists': ['A channel with this name exists', 'Канал с таким названием уже есть', 'Bunday nomli kanal mavjud'],
    'No such user': ['No such user', 'Такого пользователя нет', 'Bunday foydalanuvchi yo\'q'],
    'You cannot message yourself': ['You cannot message yourself', 'Нельзя писать самому себе', "O'zingizga xabar yoza olmaysiz"],
    'Channel not found': ['Channel not found', 'Канал не найден', 'Kanal topilmadi'],
    'You cannot leave this room': ['You cannot leave this room', 'Из этого чата нельзя выйти', "Bu xonadan chiqib bo'lmaydi"],
    'Slow down a little': ['Slow down a little', 'Чуть помедленнее', 'Sal sekinroq'],
    'Message is empty': ['Message is empty', 'Сообщение пустое', "Xabar bo'sh"],
    'Room not found': ['Room not found', 'Чат не найден', 'Xona topilmadi'],
    'Message not found': ['Message not found', 'Сообщение не найдено', 'Xabar topilmadi'],
    'You can only change your own messages': ['You can only change your own messages', 'Можно изменять только свои сообщения', "Faqat o'z xabarlaringizni o'zgartira olasiz"],
    'Message was deleted': ['Message was deleted', 'Сообщение удалено', "Xabar o'chirilgan"],
    'Invalid message': ['Invalid message', 'Недопустимое сообщение', "Xabar noto'g'ri"],
    'Unsupported reaction': ['Unsupported reaction', 'Такая реакция не поддерживается', "Bunday reaksiya qo'llab-quvvatlanmaydi"],
    'Request too large': ['Request too large', 'Запрос слишком большой', 'So\'rov juda katta'],
    'Server error': ['Server error', 'Ошибка сервера', 'Server xatosi'],
    'Not found': ['Not found', 'Не найдено', 'Topilmadi'],
    'Bad origin': ['Bad origin', 'Недопустимый источник запроса', "So'rov manbai noto'g'ri"],
    'Request failed': ['Request failed', 'Запрос не удался', "So'rov bajarilmadi"],
    'DarkAI is busy, slow down a little': ['DarkAI is busy, slow down a little', 'DarkAI занят, чуть помедленнее', "DarkAI band, sal sekinroq"],
    'Humanize needs an AI provider.': ['Humanize needs an AI provider.', 'Для этой функции нужен ИИ-провайдер.', 'Bu funksiya uchun AI provayderi kerak.'],
    'DarkAI could not answer right now': ['DarkAI could not answer right now', 'DarkAI сейчас не может ответить', 'DarkAI hozir javob bera olmadi'],
    'You cannot do this to your own account': ['You cannot do this to your own account', 'Нельзя сделать это со своим аккаунтом', "Buni o'z hisobingiz bilan qila olmaysiz"],
    'Remove admin rights first': ['Remove admin rights first', 'Сначала снимите права администратора', 'Avval adminlik huquqini olib tashlang'],
    'Unban this user first': ['Unban this user first', 'Сначала разблокируйте пользователя', 'Avval foydalanuvchini blokdan chiqaring'],
    'The general channel cannot be deleted': ['The general channel cannot be deleted', 'Канал general нельзя удалить', "general kanalini o'chirib bo'lmaydi"],
  };

  let lang = 'en';
  const listeners = [];
  const storeGet = () => { try { return localStorage.getItem('dc-lang'); } catch { return null; } };
  const storeSet = (v) => { try { localStorage.setItem('dc-lang', v); } catch { /* private mode */ } };

  function detect() {
    const saved = storeGet();
    if (saved && IDX[saved] != null) return saved;
    return 'uz';
  }
  const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => (p && p[k] != null ? p[k] : ''));

  function t(key, params) {
    const row = K[key];
    if (!row) return key;
    let v = row[IDX[lang]];
    if (v && typeof v === 'object') v = v.other;
    return fill(v ?? row[0], params);
  }
  function tp(key, n, params) {
    const row = K[key];
    if (!row) return key;
    const v = row[IDX[lang]];
    if (typeof v === 'string') return fill(v, { n, ...params });
    const cat = new Intl.PluralRules(lang).select(n);
    return fill(v[cat] || v.other, { n, ...params });
  }
  function err(msg) {
    const text = String(msg || '');
    const row = E[text];
    if (row) return row[IDX[lang]];
    const m = /^Message is too long \(max (\d+)\)$/.exec(text);
    if (m) return ['Message is too long (max {n})', 'Сообщение слишком длинное (макс. {n})', 'Xabar juda uzun (maks. {n})'][IDX[lang]].replace('{n}', m[1]);
    return text;
  }

  function apply(root = document) {
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of root.querySelectorAll('[data-i18n-ph]')) el.setAttribute('placeholder', t(el.dataset.i18nPh));
    for (const el of root.querySelectorAll('[data-i18n-title]')) {
      const v = t(el.dataset.i18nTitle);
      el.setAttribute('title', v);
      el.setAttribute('aria-label', v);
    }
    for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
    document.documentElement.lang = lang;
    for (const b of document.querySelectorAll('.lang-cur')) b.textContent = lang.toUpperCase();
    for (const b of document.querySelectorAll('.lang-opt')) b.setAttribute('aria-checked', String(b.dataset.code === lang));
  }

  function set(code, quiet) {
    if (IDX[code] == null) return;
    lang = code;
    storeSet(code);
    apply();
    if (!quiet) for (const fn of listeners) fn(code);
  }

  /** Builds a language picker (globe button + popup menu) inside `host`. */
  function mount(host) {
    host.classList.add('lang');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-btn';
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.dataset.i18nTitle = 'lang';
    btn.innerHTML = '<svg class="ico" aria-hidden="true"><use href="/icons.svg#i-globe"/></svg><span class="lang-cur"></span>';
    const menu = document.createElement('div');
    menu.className = 'lang-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    for (const l of LANGS) {
      const o = document.createElement('button');
      o.type = 'button';
      o.className = 'lang-opt';
      o.dataset.code = l.code;
      o.setAttribute('role', 'menuitemradio');
      o.innerHTML = '<b></b><span></span><svg class="ico" aria-hidden="true"><use href="/icons.svg#i-check"/></svg>';
      o.firstChild.textContent = l.short;
      o.children[1].textContent = l.label;
      o.addEventListener('click', () => { set(l.code); close(); });
      menu.append(o);
    }
    let timer;
    function open() {
      clearTimeout(timer);
      menu.hidden = false;
      void menu.offsetWidth;
      menu.classList.add('show');
      btn.setAttribute('aria-expanded', 'true');
    }
    function close() {
      menu.classList.remove('show');
      btn.setAttribute('aria-expanded', 'false');
      timer = setTimeout(() => { menu.hidden = true; }, 180);
    }
    btn.addEventListener('click', (e) => { e.stopPropagation(); if (menu.hidden || !menu.classList.contains('show')) open(); else close(); });
    document.addEventListener('click', (e) => { if (!host.contains(e.target)) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    host.append(btn, menu);
    apply(host);
  }

  window.I18N = {
    t, tp, err, set, apply, mount, LANGS,
    pick:(en,ru,uz)=>lang==='ru'?ru:lang==='uz'?(uz??en):en,
    get lang() { return lang; },
    get locale() { return lang; },
    onChange: (fn) => listeners.push(fn),
  };
  lang = detect();
  apply();
  for (const host of document.querySelectorAll('[data-lang-host]')) mount(host);
})();

function translateOtp(){
 const field=document.querySelector('#otp');
 if(field)field.placeholder=I18N.pick('2FA / Recovery code','2FA / Код восстановления','2FA yoki tiklash kodi');
}
translateOtp();I18N.onChange(translateOtp);
