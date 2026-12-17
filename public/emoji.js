// Unicode entries and search names from https://tools.picsart.com/text/emojis/
(() => {
  const { h, openDialog, toast, ico } = DC,
    input = document.querySelector("#input");
  let catalog;
  const categories = [
    "Barchasi",
    "Yuzlar va odamlar",
    "Tabiat",
    "Taomlar",
    "Sport",
    "Sayohat",
    "Buyumlar",
    "Belgilar",
    "Bayroqlar",
  ];
  const uz = {
    yurak: "heart",
    kulgi: "laugh",
    kulish: "grin",
    tabassum: "smil",
    olov: "fire",
    quvonch: "joy",
    sevgi: "love",
    mushuk: "cat",
    it: "dog",
    gul: "flower",
    yulduz: "star",
    bayroq: "flag",
    oy: "moon",
    quyosh: "sun",
    salom: "waving",
    qor: "snow",
    muz: "ice",
    "ko‘z": "eye",
    "sovg‘a": "gift",
    "yig‘lash": "cry",
    bosh: "head",
    uzbekiston: "uzbekistan",
    uzb: "uzbekistan",
  };
  async function show() {
    const search = h("input", {
      type: "search",
      placeholder: "Qidirish · yurak, fire, bayroq",
      "aria-label": "Emoji qidirish",
    });
    const group = h(
      "select",
      { "aria-label": "Kategoriya" },
      categories.map((v) => h("option", {}, v)),
    );
    const grid = h("div", { class: "dc-em-grid" }),
      count = h("small", {}, "Yuklanmoqda…"),
      more = h("button", { type: "button", hidden: true }, "Yana ko‘rsatish");
    const link = (name, href) =>
      h("a", { href, target: "_blank", rel: "noopener noreferrer" }, name);
    const d = openDialog(
      "Emojilar",
      h(
        "section",
        { class: "dc-em" },
        search,
        h("div", {}, group, count),
        grid,
        more,
        h(
          "footer",
          {},
          link(
            "Quicktools by Picsart",
            "https://tools.picsart.com/text/emojis/",
          ),
          "  ·  ",
          link("EmojiCopy", "https://emojicopy.com/"),
        ),
      ),
    );
    d.classList.add("dc-em-modal");
    try {
      catalog ??= await fetch("/picsart.json").then((r) => r.json());
      if (!d.open) return;
      let hits, offset;
      function append() {
        for (const [v, title] of hits.slice(offset, offset + 84)) {
          grid.append(
            h(
              "button",
              {
                type: "button",
                title,
                "aria-label": title,
                onclick: () => {
                  if (
                    input.value.length -
                      input.selectionEnd +
                      input.selectionStart +
                      v.length >
                    input.maxLength
                  )
                    return toast("Xabar juda uzun");
                  input.setRangeText(
                    v,
                    input.selectionStart,
                    input.selectionEnd,
                    "end",
                  );
                  input.dispatchEvent(new Event("input", { bubbles: true }));
                  d.close();
                  input.focus();
                },
              },
              v,
            ),
          );
        }
        offset += 84;
        more.hidden = offset >= hits.length;
      }
      function filter() {
        const term = search.value.toLowerCase().trim().replace(/['’ʻ]/g, "‘"),
          q = Object.hasOwn(uz, term) ? uz[term] : term;
        hits = catalog.filter(
          ([v, name, i]) =>
            (!group.selectedIndex || i === group.selectedIndex - 1) &&
            (v === term || name.toLowerCase().includes(q)),
        );
        count.textContent = hits.length + " ta";
        grid.replaceChildren();
        grid.scrollTop = 0;
        offset = 0;
        append();
        if (!hits.length) grid.append(h("small", {}, "Topilmadi"));
      }
      search.oninput = group.onchange = filter;
      more.onclick = () => {
        const top = grid.scrollHeight;
        append();
        grid.scrollTop = top - 40;
      };
      filter();
    } catch {
      count.textContent = "Ro‘yxat yuklanmadi";
    }
  }
  document
    .querySelector("#input")
    .before(
      h(
        "button",
        {
          id: "dcEmoji",
          type: "button",
          class: "icon",
          title: "Emojilar",
          "aria-label": "Emojilar",
          onclick: show,
        },
        ico("smile"),
      ),
    );
})();
