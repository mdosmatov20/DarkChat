(() => {
  const el = (tag, text = "") =>
    Object.assign(document.createElement(tag), { textContent: text });
  async function send(op, data = {}, path = "suite") {
    const res = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, ...data }),
    });
    const json = await res.json();
    if (!res.ok) throw Error(json.error || "Xato");
    return json;
  }
  const button = (text, fn) => {
    const b = el("button", text);
    b.type = "button";
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (e) {
        alert(e.message);
      } finally {
        b.disabled = false;
      }
    };
    return b;
  };
  async function open() {
    const { role } = await send("init"),
      d = el("dialog"),
      nav = el("nav"),
      main = el("section"),
      result = el("output");
    let timer;
    d.className = "dcs dc-team";
    d.append(
      el("small", "DARKCHAT   /   " + role),
      el("h2", "Jamoa boshqaruvi"),
      nav,
      result,
      main,
      button("Yopish", () => d.close()),
    );
    document.body.append(d);
    d.showModal();
    d.onclose = () => {
      clearInterval(timer);
      d.remove();
    };
    const add = (...a) => main.append(...a),
      text = (s) => add(el("p", s)),
      go = (s, f) => add(button(s, f)),
      save = async (...args) => {
        await send(...args);
        result.textContent = "Saqlandi ✓";
      };
    function input(title, value = "", type = "text") {
      const field = el("input");
      field.type = type;
      field.value = value;
      add(el("label", title), field);
      return field;
    }
    function choice(list, i = 0) {
      const n = el("select");
      for (const s of list) n.append(el("option", s));
      n.selectedIndex = i;
      add(n);
      return n;
    }
    function tab(title, fn) {
      const b = button(title, async () => {
        clearInterval(timer);
        main.replaceChildren();
        result.textContent = "";
        for (const item of nav.children)
          item.setAttribute("aria-pressed", String(item === b));
        await fn();
      });
      nav.append(b);
    }
    if (["Admin", "Owner"].includes(role)) {
      tab("Jonli statistika", async () => {
        const summary = el("p"),
          canvas = el("canvas"),
          ctx = canvas.getContext("2d"),
          history = [];
        canvas.width = 640;
        canvas.height = 180;
        add(summary, canvas);
        text("Oxirgi daqiqadagi xabarlar · har 5 soniyada yangilanadi");
        async function tick() {
          const a = await send("metrics");
          summary.textContent =
            a.online +
            " onlayn   /   " +
            a.total +
            " hisob   /   " +
            a.messages +
            " xabar   /   " +
            a.ram +
            " MB RAM";
          history.push(a.messages);
          if (history.length > 40) history.shift();
          ctx.clearRect(0, 0, 640, 180);
          ctx.fillStyle = "#65cdff";
          history.forEach((v, i) => {
            const y = 4 + (v * 160) / Math.max(1, ...history);
            ctx.fillRect(16 * i, 180 - y, 12, y);
          });
        }
        await tick();
        if (canvas.isConnected)
          timer = setInterval(
            () =>
              tick().catch((e) => {
                clearInterval(timer);
                result.textContent = e.message;
              }),
            5000,
          );
      });
      tab("Baza", async () => {
        const a = await send("metrics"),
          b = await send("admin", {}, "hub");
        text(
          "SQLite · " +
            (a.size / 1048576).toFixed(2) +
            " MB · Admin PostgreSQL " +
            { online: "ulangan", offline: "ulanish xatosi", off: "o‘chiq" }[
              (await send("health")).pg
            ],
        );
        text(
          b.error
            ? "Zaxiralash xatosi"
            : b.busy
              ? "Zaxiralanmoqda"
              : b.backup
                ? "Oxirgi nusxa · " + new Date(b.backup).toLocaleString()
                : "Nusxa yo‘q",
        );
        go("Zaxira yaratish", () => save("admin", { action: "backup" }, "hub"));
        go("Avtomatik nusxani " + (b.automatic ? "o‘chirish" : "yoqish"), () =>
          save("admin", { action: "autobackup", on: !b.automatic }, "hub"),
        );
        a.backups.forEach(text);
      });
    }
    tab("Xatoliklar", async () => {
      const list = await send("bugs");
      if (!list.length) text("Hisobotlar yo‘q");
      for (const a of list) {
        text("@" + a.username + " · " + a.body);
        go(a.done ? "Qayta ochish" : "Hal qilindi", () =>
          save("resolve", { id: a.id, done: !a.done }),
        );
      }
    });
    if (role !== "Support")
      tab("Moderatsiya", () => {
        const username = input("Login"),
          minutes = input(
            "Yozishni cheklash, daqiqa · 0 bekor qiladi",
            30,
            "number",
          );
        go("Tasdiqlash", () =>
          save("moderate", {
            username: username.value,
            minutes: +minutes.value,
          }),
        );
      });
    if (role === "Owner") {
      tab("Funksiyalar", async () => {
        const { features } = await send("manage");
        for (const [k, f] of Object.entries(features)) {
          if (["quiet", "accounts", "privacy", "requests"].includes(k))
            continue;
          add(el("strong", f.title));
          const tier = choice(["Bepul", "Premium", "Ultra Premium"], f.tier),
            beta = choice(
              ["Barcha tarif egalari", "Faqat beta guruhi"],
              +f.beta,
            );
          go("Saqlash", () =>
            save("policy", {
              k,
              tier: tier.selectedIndex,
              beta: !!beta.selectedIndex,
            }),
          );
        }
      });
      tab("AI sozlamalari", async () => {
        const { ai } = await send("manage"),
          model = input("Gemini modeli · bo‘sh bo‘lsa shaxsiy model", ai.model),
          max = input("Daqiqadagi so‘rovlar", ai.max, "number"),
          tokens = input("Javob tokenlari", ai.tokens, "number"),
          seconds = input("Kutish chegarasi, soniya", ai.seconds, "number");
        go("Saqlash", () =>
          save("aiConfig", {
            model: model.value,
            max: +max.value,
            tokens: +tokens.value,
            seconds: +seconds.value,
          }),
        );
      });
      tab("Seanslar", async () => {
        const { sessions } = await send("manage");
        if (!sessions.length) text("Boshqa seanslar yo‘q");
        for (const a of sessions) {
          text(
            "@" +
              a.username +
              " · " +
              (a.agent || "Qurilma") +
              " · " +
              new Date(a.expires).toLocaleDateString(),
          );
          go("Bekor qilish", async () => {
            if (confirm("@" + a.username + " seansi tugatilsinmi?"))
              await save("session", { id: a.id });
          });
        }
      });
      tab("Rollar va beta", () => {
        const u = input("Login"),
          r = choice(["User", "Moderator", "Support"]);
        go("Rolni belgilash", () =>
          save("role", { username: u.value, role: r.value }),
        );
        for (const on of [true, false])
          go("Beta · " + (on ? "qo‘shish" : "olib tashlash"), () =>
            save("beta", { username: u.value, on }),
          );
        text("Admin huquqi asosiy panelda boshqariladi.");
      });
    }
    nav.firstChild.click();
  }
  window.SuiteAdmin = { open };
  const entry = button("Jamoa boshqaruvi", open);
  entry.className = "btn";
  document.querySelector("#stats")?.before(entry);
})();
