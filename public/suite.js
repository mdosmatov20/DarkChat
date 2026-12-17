(() => {
  "use strict";
  const { h, state, api, toast } = DC,
    post = (op, data = {}) => api("POST", "/api/suite", { op, ...data });
  let info, menu;
  const safe = (fn) => async () => {
    try {
      await fn();
    } catch (e) {
      toast(e.message);
    }
  };
  const btn = (s, f) => h("button", { type: "button", onclick: safe(f) }, s),
    field = (type, value = "", placeholder = "") =>
      h("input", { type, value, placeholder }),
    area = (s = "") => h("textarea", { rows: 5 }, s);
  function select(arr, value) {
    const n = h(
      "select",
      {},
      arr.map((x) => h("option", { value: x }, x)),
    );
    n.value = value || arr[0];
    return n;
  }
  const allowed = (k) =>
    info &&
    info.features[k].tier <= info.level &&
    (!info.features[k].beta || info.beta);
  const contact = (username) =>
    safe(async () => {
      if (
        /^\w{3,20}$/.test(username) &&
        confirm("@" + username + " ni yaqin do‘stlarga qo‘shasizmi?")
      ) {
        await post("add", { k: "contact", username });
        toast("Qo‘shildi");
      }
    })();
  document.addEventListener("dc:signout", () => {
    info = null;
    document.querySelectorAll("dialog.dcs").forEach((d) => d.close());
    menu?.box.replaceChildren();
  });
  async function init(first = false) {
    try {
      info = await post("init");
      if (first) {
        const u = new URL(location.href),
          username = u.searchParams.get("contact");
        if (username) {
          u.searchParams.delete("contact");
          history.replaceState({}, "", u);
          await contact(username);
        }
        if (info.requests) toast("Xabar so‘rovlari · " + info.requests);
      }
    } catch (e) {
      toast(e.message);
    }
  }
  function rows(ctx) {
    if (!info) return;
    menu = ctx;
    for (const i of [0, 1, 2]) {
      ctx.group(
        ["Aloqa va maxfiylik", "Shaxsiy uslub", "DarkAI laboratoriyasi"][i],
        i,
      );
      for (const [k, f] of Object.entries(info.features))
        if (f.tier === i && (!f.beta || info.beta))
          ctx.row(
            f.title,
            safe(() => page(k)),
            f.beta ? "Beta" : k === "requests" ? String(info.requests) : "›",
            i,
            "sparkles",
          );
    }
    ctx.row(
      "Xatolik yuborish",
      safe(() => page("bug")),
    );
    if (info.role !== "User")
      ctx.row("Jamoa boshqaruvi", () => SuiteAdmin.open(), info.role);
  }
  function quiet() {
    const t = info?.prefs.quiet;
    if (!t) return false;
    const d = new Date(),
      n = [d.getHours(), d.getMinutes()]
        .map((x) => String(x).padStart(2, "0"))
        .join(":");
    return t[0] < t[1]
      ? n >= t[0] && n < t[1]
      : t[0] !== t[1] && (n >= t[0] || n < t[1]);
  }
  function keywords(m) {
    if (
      allowed("keywords") &&
      info.prefs.keywords
        ?.split(",")
        .some(
          (x) =>
            x.trim() && m.body?.toLowerCase().includes(x.trim().toLowerCase()),
        )
    )
      toast("Kalit so‘z · " + m.user.display);
  }
  const language = (s) =>
    /[ўқғҳ]/i.test(s)
      ? "O‘zbekcha"
      : /[а-яё]/i.test(s)
        ? "Ruscha"
        : /(salom|yaxshi|qanday|men|siz|uchun|rahmat|o[‘’ʻ']|g[‘’ʻ']|lar\b|san\b|bugun|bo‘l)/i.test(
              s,
            )
          ? "O‘zbekcha"
          : /[a-z]/i.test(s)
            ? "Inglizcha (taxmin)"
            : "Aniqlanmadi";
  async function note(body, due) {
    if (!body || !(due > Date.now()))
      throw Error("Matn va kelajakdagi vaqtni kiriting");
    if (
      confirm(body + "\n" + new Date(due).toLocaleString() + " · Saqlansinmi?")
    ) {
      await api("POST", "/api/hub", {
        op: "notes",
        body: body.slice(0, 480),
        due,
      });
      toast("Eslatma saqlandi");
    }
  }
  function message(m) {
    const d = h(
      "dialog",
      { class: "dcs" },
      h("h2", {}, "Xabar"),
      btn("× Yopish", () => d.close()),
    );
    if (allowed("lang")) d.append(h("p", {}, language(m.body || "")));
    if (allowed("tags"))
      d.append(
        btn("Teg qo‘yish", async () => {
          const tag = prompt("Teg nomi");
          if (tag) {
            await post("add", { k: "tags", mid: m.id, tag });
            toast("Saqlandi");
            d.close();
          }
        }),
      );
    if (allowed("remind")) {
      const date = field("datetime-local");
      d.append(
        date,
        btn("Eslatma yaratish", async () => {
          await post("check", { k: "remind" });
          await note(m.body, new Date(date.value).getTime());
        }),
      );
    }
    document.body.append(d);
    d.onclose = () => d.remove();
    d.showModal();
  }
  async function page(k) {
    const { box, home, closeButton } = menu;
    if (k !== "bug") await post("check", { k });
    const pane = h("section", { class: "dcs" }),
      add = (...n) => pane.append(...n),
      go = (s, f) => add(btn(s, f)),
      hint = (s) => add(h("p", {}, s)),
      call = (op = "list", data = {}) => post(op, { k, ...data }),
      v = info.prefs[k];
    box.replaceChildren(
      btn("← Sozlamalar", async () => {
        await init();
        home(await api("GET", "/api/wallet"));
      }),
      h("h2", {}, info.features[k]?.title || "Xatolik yuborish"),
      pane,
      closeButton(),
    );
    box.scrollTop = 0;
    async function save(value) {
      await call("save", { value });
      info.prefs[k] = value;
      toast("Saqlandi");
      await page(k);
    }
    if (
      [
        "color",
        "background",
        "gradient",
        "privacy",
        "quiet",
        "keywords",
        "models",
      ].includes(k)
    ) {
      let fields;
      if (k === "privacy") {
        hint(
          "Yangi chatlar · request — tasdiqlash, open — hammaga ochiq, closed — faqat yaqin do‘stlar. Avvalgi chatlar saqlanadi.",
        );
        fields = [select(["request", "open", "closed"], v)];
      } else if (k === "models") {
        hint(
          "Gemini kalitini DarkAI ichida kiriting. Boshqa xizmatlar server sozlamalariga bog‘liq.",
        );
        fields = [select(info.providers, v)];
      } else if (k === "quiet") {
        hint("Qurilma vaqti bo‘yicha boshlanish va tugash");
        fields = (v || ["22:00", "07:00"]).map((t) => field("time", t));
      } else if (k === "keywords") {
        hint(
          "Vergul bilan ajrating. Ochiq ilovada alohida ogohlantirish chiqadi.",
        );
        fields = [field("text", v || "", "loyiha, dars")];
      } else
        fields = (
          k === "gradient" ? v || ["#15669f", "#6e42b8"] : [v || "#277aa5"]
        ).map((c) => field("color", c));
      add(...fields);
      go("Saqlash", () =>
        save(
          fields.length === 1 ? fields[0].value : fields.map((n) => n.value),
        ),
      );
      go("Asliga qaytarish", () => save(null));
      if (k === "privacy")
        for (const a of ["requests", "friends", "quiet"])
          if (allowed(a)) go(info.features[a].title, () => page(a));
      return;
    }
    if (k === "accounts") {
      const list = JSON.parse(localStorage.dcLogins || "[]");
      hint("Faqat login shu qurilmada saqlanadi. Kirishda parol kerak.");
      go("Joriy loginni eslab qolish", () => {
        localStorage.dcLogins = JSON.stringify([
          ...new Set([...list, state.me.username]),
        ]);
        return page(k);
      });
      async function change(name) {
        if (confirm("Joriy hisobdan chiqasizmi?")) {
          await api("POST", "/api/logout", {});
          sessionStorage.dcLogin = name;
          location.reload();
        }
      }
      go("Boshqa hisob", () => change(""));
      for (const name of list)
        add(
          btn("@" + name, () => change(name)),
          btn("Unutish", () => {
            localStorage.dcLogins = JSON.stringify(
              list.filter((a) => a !== name),
            );
            return page(k);
          }),
        );
      return;
    }
    if (k === "lang") {
      const a = area();
      hint(
        "O‘zbek, rus yoki ingliz tili taxmini. Chatda xabar menyusidan ham ochiladi.",
      );
      const label = h("strong");
      a.oninput = () => (label.textContent = language(a.value));
      add(a, label);
      return;
    }
    if (k === "contact" || k === "friends") {
      if (k === "contact") {
        go("QR skanerlash", () => {
          box.close();
          document.querySelector("#qrScan").click();
        });
        const qr = qrcode(0, "M"),
          url =
            location.origin +
            "/?contact=" +
            encodeURIComponent(state.me.username);
        qr.addData(url);
        qr.make();
        add(h("img", { src: qr.createDataURL(6, 16), alt: "Kontakt QR" }));
        hint(url);
      }
      const u = field("text", "", "@login");
      add(u);
      go("Yaqin do‘stga qo‘shish", async () => {
        await call("add", { username: u.value });
        await page(k);
      });
      for (const a of await call())
        go("@" + a.username + "  ·  olib tashlash", async () => {
          await call("remove", a);
          await page(k);
        });
      return;
    }
    if (["requests", "tags", "gallery"].includes(k)) {
      if (k === "gallery")
        hint(
          "Tarixda 20 tagacha avatar saqlanadi. Tarixdan olib tashlash joriy profil rasmini o‘zgartirmaydi.",
        );
      const items = await call();
      if (!items.length) hint("Hozircha bo‘sh");
      for (const a of items) {
        if (k === "requests") {
          hint("@" + a.username);
          go("Qabul qilish", async () => {
            await api("POST", "/api/dm", { username: a.username });
            location.reload();
          });
          go("Rad etish", async () => {
            await call("reject", { id: a.id });
            await page(k);
          });
        }
        if (k === "gallery") {
          add(h("img", { src: ChatFeatures.path(a.media), alt: "Avatar" }));
          go("Tiklash", async () => {
            await call("restore", a);
            location.reload();
          });
          go("Tarixdan olib tashlash", async () => {
            await call("remove", a);
            await page(k);
          });
        }
        if (
          k === "tags" &&
          (!state.locks.has(a.room) || state.cur === a.room)
        ) {
          go(
            "#" + a.tag + " · " + (a.body || "Media").slice(0, 65),
            async () => {
              box.close();
              await DC.openRoom(a.room);
              await DC.jumpTo(a.mid);
            },
          );
          go("Tegni o‘chirish", async () => {
            await call("remove", { mid: a.mid });
            await page(k);
          });
        }
      }
      return;
    }
    if (k === "remind") {
      hint("Chatdagi xabar menyusidan “Teg · Til · Eslatma”ni tanlang.");
      const t = area(),
        date = field("datetime-local");
      add(t, date);
      go("Saqlash", () => note(t.value, new Date(date.value).getTime()));
      return;
    }
    if (k === "poll") {
      const a = area();
      a.placeholder = "Qaysi kun? | Dushanba | Juma\nSoat nechada? | 10 | 12";
      hint(
        "Joriy chatga 2–5 ta anonim savol yuboriladi. Har birini alohida qatorga yozing.",
      );
      add(a);
      go("Savollarni yuborish", async () => {
        await call("create", {
          room: state.cur,
          questions: a.value
            .trim()
            .split("\n")
            .map((x) => x.split("|").map((y) => y.trim())),
        });
        box.close();
      });
      return;
    }
    if (k === "transfer" || k === "voicefx") {
      const input = field("file");
      add(input);
      if (k === "transfer") {
        hint("Boshqa qurilmada shu hisobdagi Saqlangan xabarlarni oching.");
        go("Fayl yuborish", async () => {
          const room = [...state.rooms.values()].find(
            (r) => r.kind === "saved",
          ).id;
          if (!input.files.length) throw Error("Fayl tanlang");
          await ChatFeatures.withUploads([...input.files], false, (assets) =>
            api("POST", "/api/rooms/" + room + "/messages", { assets }),
          );
          box.close();
          await DC.openRoom(room);
        });
      } else {
        hint("12 MB gacha audio · dastlabki 2 daqiqa WAV formatida");
        input.accept = "audio/*";
        const effect = select(["Robot", "Echo"]);
        add(effect);
        go("WAV yuklab olish", () => audio(input.files[0], effect.value));
      }
      return;
    }
    const a = area();
    add(a);
    if (k === "bug") {
      hint("Parol yoki API kalitini yozmang.");
      go("Yuborish", async () => {
        await call("bug", { body: a.value });
        a.value = "";
        toast("Yuborildi");
      });
      return;
    }
    if (k === "memory") {
      a.value = (await call()).text;
      hint(
        "Faqat siz yozgan ma’lumot saqlanadi. Tozalash uchun bo‘sh qoldiring.",
      );
      go("Saqlash", async () => {
        await call("saveMemory", { body: a.value });
        toast("Saqlandi");
      });
      return;
    }
    if (k === "notes")
      a.value = (state.msgs.get(state.cur) || [])
        .filter((m) => !m.deleted && m.body)
        .slice(-15)
        .map((m) => m.body)
        .join("\n")
        .slice(-12000);
    const file = field("file"),
      memory = field("checkbox"),
      out = area(),
      status = h("small");
    if (["vision", "video"].includes(k)) {
      file.accept = k === "vision" ? "image/*" : "video/*";
      add(file);
      a.value =
        k === "vision"
          ? "Rasmni tushuntir"
          : "Videodan olingan 6 kadrni tahlil qil";
      if (k === "video")
        hint("Faqat kadrlar tahlil qilinadi, audio yuborilmaydi.");
    }
    if (k === "talk")
      go("Mikrofon", () => {
        const R = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!R) throw Error("Brauzer ovozni qo‘llamaydi");
        const r = new R();
        r.lang = "uz-UZ";
        r.onresult = (e) => (a.value = e.results[0][0].transcript);
        r.onerror = () => toast("Mikrofon yoki tilni tekshiring");
        r.start();
      });
    if (allowed("memory"))
      add(h("label", {}, memory, " AI xotirasini ishlatish"));
    hint("Tanlangan matn va kadrlar AI xizmatiga yuboriladi.");
    go(
      "Yuborish · " + ((allowed("models") && info.prefs.models) || "gemini"),
      async () => {
        if (status.textContent) return;
        status.textContent = "Tayyorlanmoqda…";
        try {
          const images = file.files.length
            ? await frames(file.files[0], k)
            : [];
          out.value = (
            await call("generate", {
              body: a.value,
              images,
              memory: memory.checked,
            })
          ).text;
          if (k === "talk" && window.speechSynthesis) {
            const t = new SpeechSynthesisUtterance(out.value);
            t.lang = "uz-UZ";
            speechSynthesis.speak(t);
          }
        } finally {
          status.textContent = "";
        }
      },
    );
    add(status, out);
    if (k === "agent") {
      const date = field("datetime-local");
      add(date);
      go("Eslatmani tasdiqlash", () =>
        note(out.value, new Date(date.value).getTime()),
      );
    }
    if (k === "document") {
      for (const format of ["docx", "pptx"])
        go(format.toUpperCase(), async () => {
          const r = await call("export", { format, body: out.value });
          download(
            new Blob([Uint8Array.from(atob(r.file), (c) => c.charCodeAt(0))]),
            format,
          );
        });
      go("PDF · chop etish", () => {
        const p = h("pre", { class: "dc-paper" }, out.value);
        document.body.append(p);
        window.print();
        p.remove();
      });
    }
  }
  function download(blob, ext) {
    const url = URL.createObjectURL(blob);
    h("a", { download: "DarkChat." + ext, href: url }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function frames(f, k) {
    const c = h("canvas"),
      draw = (x, w, d) => {
        const s = Math.min(1, 900 / Math.max(w, d));
        c.width = w * s;
        c.height = d * s;
        c.getContext("2d").drawImage(x, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.72);
      };
    if (k === "vision") {
      const x = await createImageBitmap(f);
      try {
        return [draw(x, x.width, x.height)];
      } finally {
        x.close();
      }
    }
    const v = h("video", { muted: true }),
      url = URL.createObjectURL(f),
      images = [];
    const wait = (event) =>
      new Promise((ok, no) => {
        const t = setTimeout(() => no(Error("Videoni o‘qib bo‘lmadi")), 9000);
        v["on" + event] = () => {
          clearTimeout(t);
          ok();
        };
      });
    try {
      const ready = wait("loadeddata");
      v.src = url;
      await ready;
      for (let i = 0; i < 6; i++) {
        const seek = wait("seeked");
        v.currentTime = (v.duration * (i + 0.5)) / 6;
        await seek;
        images.push(draw(v, v.videoWidth, v.videoHeight));
      }
      return images;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function audio(f, fx) {
    if (!f || f.size > 12000000) throw Error("12 MB gacha audio tanlang");
    const ctx = new OfflineAudioContext(1, 1, 24000),
      a = await ctx.decodeAudioData(await f.arrayBuffer()),
      rate = 24000,
      n = Math.min(a.length, rate * 120),
      x = a.getChannelData(0),
      b = new DataView(new ArrayBuffer(44 + 2 * n));
    for (const [offset, s] of [
      [0, "RIFF"],
      [8, "WAVEfmt "],
      [36, "data"],
    ])
      for (let i = 0; i < s.length; i++)
        b.setUint8(offset + i, s.charCodeAt(i));
    for (const [i, v] of [
      [4, 36 + 2 * n],
      [16, 16],
      [24, rate],
      [28, 2 * rate],
      [40, 2 * n],
    ])
      b.setUint32(i, v, true);
    for (const [i, v] of [
      [20, 1],
      [22, 1],
      [32, 2],
      [34, 16],
    ])
      b.setUint16(i, v, true);
    for (let i = 0; i < n; i++) {
      const y =
        fx === "Robot"
          ? x[i] * Math.cos((i * 300) / rate)
          : 0.7 * x[i] + 0.3 * (x[i - 6000] || 0);
      b.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, y)) * 32767, true);
    }
    download(new Blob([b], { type: "audio/wav" }), "wav");
  }
  window.Suite = { contact, init, rows, message, quiet, keywords };
  if (state.me) init(true);
  if (sessionStorage.dcLogin) {
    document.querySelector("#fUser").value = sessionStorage.dcLogin;
    sessionStorage.removeItem("dcLogin");
  }
})();
