// Shared by the three mock-ups: switching screens, states and themes, and the Atlas map.
// Nothing here talks to a server, and nothing is saved except the chosen theme.
(() => {
  const root = document.documentElement;
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const query = new URLSearchParams(location.search);

  /* ---------- theme ---------- */
  const setTheme = (name) => {
    root.dataset.theme = name;
    try {
      localStorage.setItem("mineort-proposal-theme", name);
    } catch {}
  };
  let saved = null;
  try {
    saved = localStorage.getItem("mineort-proposal-theme");
  } catch {}
  if (query.get("theme") || saved)
    root.dataset.theme = query.get("theme") || saved;

  /* ---------- states: data-when="event:open event:joined" shows an element in those states ---------- */
  const state = { event: "open", poi: "mill" };
  const matches = (rule) =>
    rule.split(" ").some((part) => {
      const [key, value] = part.split(":");
      return state[key] === value;
    });
  const applyState = () => {
    for (const el of $$("[data-when]")) el.hidden = !matches(el.dataset.when);
    for (const el of $$("[data-set]")) {
      const [key, value] = el.dataset.set.split(":");
      if (el.hasAttribute("aria-pressed"))
        el.setAttribute("aria-pressed", String(state[key] === value));
    }
  };
  const set = (key, value) => {
    state[key] = value;
    applyState();
  };

  /* ---------- screens: the address after # names the screen ---------- */
  const screens = $$("[data-screen]");
  const show = () => {
    const [name, value] = location.hash.replace("#/", "").split("/");
    const screen = screens.find((s) => s.dataset.screen === name) ?? screens[0];
    for (const s of screens) s.hidden = s !== screen;
    root.dataset.at = screen.dataset.screen;
    for (const a of $$("[data-nav]")) {
      if (a.dataset.nav.split(" ").includes(screen.dataset.screen))
        a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    const picker = document.querySelector("[data-picker]");
    if (picker) picker.value = screen.dataset.screen;
    for (const a of $$("[data-same-screen]"))
      a.href = a.dataset.sameScreen + "#/" + screen.dataset.screen;
    if (value && screen.dataset.screen === "event") state.event = value;
    if (value && screen.dataset.screen === "map") state.poi = value;
    applyState();
    document.title = screen.dataset.title + " · " + root.dataset.concept;
    window.scrollTo(0, 0);
    document.querySelector(".sheet")?.scrollTo(0, 0);
    for (const m of maps) m.onScreen(screen);
  };

  /* ---------- the Atlas map: the same look as on the site now ---------- */
  const UI = "../../public/map/ui/";
  // x and y are pixels of world.webp; one pixel is one block, the centre is 0, 0
  const PLACES = {
    spawn: ["Спавн", "castle", 522, 527, "town", "Город"],
    port: ["Порт", "anchor", 389, 502, "road", "Транспорт"],
    station: ["Восточная станция", "minecart", 686, 563, "road", "Транспорт"],
    portal: ["Портал в Незер", "portal", 614, 589, "road", "Транспорт"],
    mill: ["Мельница", "windmill", 543, 614, "build", "Постройка"],
    light: ["Старый маяк", "lighthouse", 486, 348, "build", "Постройка"],
    fair: ["Ярмарка, 31 декабря", "flag", 560, 492, "event", "Событие"],
    grove: ["Вишнёвая роща", "flower", 600, 440, "found", "Биом"],
    base: ["Мой дом", "bed", 660, 512, "mine", "Личная точка"],
  };
  const LAYERS = [
    ["town", "Общественные места", "castle"],
    ["build", "Постройки игроков", "windmill"],
    ["event", "Места событий", "flag"],
    ["road", "Дороги и порталы", "minecart"],
    ["found", "Открытия", "flower"],
    ["mine", "Мои точки", "bed"],
  ];
  const ABOUT = {
    spawn: ["Администрация", "14.11.2026", "Площадь, правила и рынок."],
    port: ["Noor_K", "20.11.2026", "Причал и западная станция дороги."],
    station: ["Alex_B", "12.12.2026", "Конечная. Поезда пойдут в январе."],
    portal: ["Ari_Fox", "18.11.2026", "Общий портал. Выход у крепости."],
    mill: ["SunnyDay и Kai_Stone", "24.12.2026", "Мельница с жилым этажом."],
    light: ["Noor_K", "02.12.2026", "Лестница внутри открыта всем."],
    fair: ["Ari_Fox", "31.12.2026", "Рыночная площадь, сбор в 19:00."],
    grove: ["SunnyDay", "23.11.2026", "Первая роща, найденная на сервере."],
    base: ["Вы", "17.11.2026", "Склад в подвале, вход со стороны моря."],
  };
  const maps = [];

  class AtlasMap {
    constructor(box) {
      this.box = box;
      this.full = box.dataset.map === "full";
      this.scale = Number(box.dataset.scale ?? 3);
      this.focus = box.dataset.focus ?? "spawn";
      this.off = new Set();
      box.classList.add("atlas-box");
      const markers = Object.entries(PLACES)
        .map(([id, [name, icon, x, y, layer]]) => {
          const mine = layer === "mine";
          return `<button type="button" class="pin" data-pin="${id}" data-layer="${layer}" ${mine ? 'data-mine=""' : ""} style="left:${(x / 1024) * 100}%;top:${(y / 1024) * 100}%"><img src="${UI}markers/${icon}.png" alt=""><span>${name}${mine ? '<i class="sr"> (видите только вы)</i>' : ""}</span></button>`;
        })
        .join("");
      box.innerHTML = `
        <div class="world"><img src="../shared/world.webp" alt="" draggable="false">
          <svg class="route" viewBox="0 0 1024 1024" aria-hidden="true"><path d="M389 502 L470 508 L522 527 L600 538 L686 563" /><path class="done" d="M389 502 L470 508 L522 527 L560 532" /></svg>
          <span class="zone" aria-hidden="true"></span>${markers}</div>
        ${this.full ? this.chrome() : `<div class="map-zoom">${this.tool("zoom_in", "Приблизить")}${this.tool("zoom_out", "Отдалить")}</div>`}`;
      this.world = box.querySelector(".world");
      if (box.dataset.route === "") box.classList.add("with-route");
      if (box.dataset.zone === "") box.classList.add("with-zone");
      this.wire();
      this.select(this.focus, false);
    }
    tool(icon, label, extra = "") {
      return `<button type="button" class="tool" data-tool="${icon}" aria-label="${label}" title="${label}" ${extra}><img src="${UI}tools/${icon}.png" alt=""></button>`;
    }
    chrome() {
      const studs =
        '<i class="stud"></i><i class="stud"></i><i class="stud"></i><i class="stud"></i>';
      return `<div class="tools">${this.tool("list", "Слои", 'aria-pressed="true"')}${this.tool("zoom_in", "Приблизить")}${this.tool("zoom_out", "Отдалить")}${this.tool("target", "К спавну")}</div>
        <div class="paper name">${studs}Верхний мир</div>
        <div class="paper layers">${studs}<h3>Слои</h3>${LAYERS.map(([id, name, icon]) => `<label class="layer"><input type="checkbox" checked data-layer-toggle="${id}"><img src="${UI}markers/${icon}.png" alt="">${name}</label>`).join("")}<p class="soft">Пунктиром обведены точки, которые видите только вы.</p></div>
        <div class="paper card" aria-live="polite"></div>
        <div class="paper rule">${studs}<i></i>20 бл.</div>
        <img class="compass" src="${UI}compass.png" alt="">`;
    }
    card(id) {
      const [name, icon, x, y, layer, kind] = PLACES[id];
      const [who, when, text] = ABOUT[id];
      const mine = layer === "mine";
      return `<i class="stud"></i><i class="stud"></i><i class="stud"></i><i class="stud"></i>
        <button type="button" class="tool close" data-close aria-label="Закрыть"><img src="${UI}tools/close.png" alt=""></button>
        <div class="who"><span class="inset"><img src="${UI}markers/${icon}.png" alt=""></span><div><h3>${name}</h3><p class="soft">${kind}</p></div></div>
        <p>X ${x - 512} &nbsp; Z ${y - 512}</p>
        <p class="mark ${mine ? "mine" : ""}">${mine ? "Видите только вы" : "Видят все"}</p>
        <p class="soft">${who} · ${when}</p><hr><p>${text}</p>
        <div class="acts">${mine ? '<button type="button" class="act">Предложить показать</button><button type="button" class="act">Изменить</button>' : `<a class="act" href="${id === "grove" ? "#/wiki" : id === "fair" ? "#/event" : id === "mill" ? "#/build" : id === "station" || id === "port" ? "#/project" : "#/map"}">Подробнее</a><button type="button" class="act">Пожаловаться</button>`}</div>`;
    }
    place() {
      const [, , x, y] = PLACES[this.focus];
      this.world.style.setProperty("--s", this.scale);
      this.x = this.box.clientWidth / 2 - x * this.scale;
      this.y = this.box.clientHeight / 2 - y * this.scale;
      this.move();
    }
    move() {
      this.world.style.transform = `translate(${this.x}px, ${this.y}px)`;
    }
    select(id, center = true) {
      if (!PLACES[id]) return;
      this.focus = id;
      for (const pin of $$(".pin", this.box))
        pin.toggleAttribute("data-on", pin.dataset.pin === id);
      if (this.box.hasAttribute("data-shared"))
        for (const row of $$("[data-place]"))
          row.toggleAttribute("data-on", row.dataset.place === id);
      const card = this.box.querySelector(".card");
      if (card) {
        card.hidden = false;
        card.classList.toggle("is-mine", PLACES[id][4] === "mine");
        card.innerHTML = this.card(id);
      }
      if (center) this.place();
    }
    onScreen(screen) {
      const inside = screen.contains(this.box);
      const want = screen.dataset.poi;
      if (!inside && !this.box.hasAttribute("data-shared")) return;
      if (this.box.hasAttribute("data-shared")) {
        this.box.classList.toggle(
          "with-route",
          screen.dataset.screen === "project",
        );
        this.box.classList.toggle(
          "with-zone",
          screen.dataset.screen === "wiki",
        );
        if (want) this.focus = want;
      }
      if (screen.dataset.screen === "map") this.focus = state.poi;
      this.select(this.focus, false);
      requestAnimationFrame(() => {
        this.place();
        this.layersShown();
      });
    }
    layersShown() {
      const panel = this.box.querySelector(".layers");
      const button = this.box.querySelector('[data-tool="list"]');
      if (panel && button)
        button.setAttribute(
          "aria-pressed",
          String(getComputedStyle(panel).display !== "none"),
        );
    }
    zoom(by) {
      const next = Math.min(5, Math.max(1.5, this.scale + by));
      const cx = this.box.clientWidth / 2;
      const cy = this.box.clientHeight / 2;
      this.x = cx - ((cx - this.x) / this.scale) * next;
      this.y = cy - ((cy - this.y) / this.scale) * next;
      this.scale = next;
      this.world.style.setProperty("--s", next);
      this.move();
    }
    wire() {
      let from = null;
      this.box.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button, a, label, .paper")) return;
        from = [e.clientX - this.x, e.clientY - this.y];
        this.box.setPointerCapture(e.pointerId);
        this.world.classList.add("dragging");
      });
      this.box.addEventListener("pointermove", (e) => {
        if (!from) return;
        this.x = e.clientX - from[0];
        this.y = e.clientY - from[1];
        this.move();
      });
      const stop = () => {
        from = null;
        this.world.classList.remove("dragging");
      };
      this.box.addEventListener("pointerup", stop);
      this.box.addEventListener("pointercancel", stop);
      this.box.addEventListener("click", (e) => {
        const pin = e.target.closest("[data-pin]");
        const tool = e.target.closest("[data-tool]")?.dataset.tool;
        if (pin) {
          this.select(pin.dataset.pin);
          set("poi", pin.dataset.pin);
          if (this.box.hasAttribute("data-shared"))
            $$("[data-place][data-on]")
              .find((row) => row.offsetParent)
              ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
        if (tool === "zoom_in") this.zoom(1);
        if (tool === "zoom_out") this.zoom(-1);
        if (tool === "target") this.select("spawn");
        if (tool === "list") {
          const panel = this.box.querySelector(".layers");
          panel.toggleAttribute("data-open");
          this.layersShown();
        }
        if (e.target.closest("[data-close]"))
          this.box.querySelector(".card").hidden = true;
      });
      this.box.addEventListener("change", (e) => {
        const layer = e.target.dataset.layerToggle;
        if (!layer) return;
        for (const pin of $$(`[data-pin][data-layer="${layer}"]`, this.box))
          pin.hidden = !e.target.checked;
      });
    }
  }

  /* ---------- one listener for every control of the mock-up ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest(
      "[data-set], [data-theme-toggle], [data-toast], [data-dialog], [data-toggle]",
    );
    if (!el) return;
    if (el.dataset.set) set(...el.dataset.set.split(":"));
    if (el.hasAttribute("data-theme-toggle"))
      setTheme(root.dataset.theme === "dark" ? "light" : "dark");
    if (el.hasAttribute("data-toggle"))
      el.setAttribute(
        "aria-pressed",
        String(el.getAttribute("aria-pressed") !== "true"),
      );
    if (el.dataset.dialog)
      document.querySelector(el.dataset.dialog).showModal();
    if (el.dataset.toast) toast(el.dataset.toast);
  });
  document.addEventListener("change", (e) => {
    if (e.target.dataset.state) set(e.target.dataset.state, e.target.value);
    if (e.target.matches("[data-picker]"))
      location.hash = "#/" + e.target.value;
  });
  // pointing at a card lights up its place on the map next to it
  for (const type of ["mouseover", "focusin"])
    document.addEventListener(type, (e) => {
      const id = e.target.closest?.("[data-place]")?.dataset.place;
      const map = maps.find((m) => m.box.hasAttribute("data-shared"));
      if (id && map && map.focus !== id) map.select(id);
    });

  let timer;
  function toast(text) {
    const box = document.querySelector(".toast");
    if (!box) return;
    box.textContent = text;
    box.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (box.hidden = true), 2600);
  }

  for (const input of $$("[data-state]:checked, select[data-state]"))
    state[input.dataset.state] = input.value;
  for (const box of $$("[data-map]")) maps.push(new AtlasMap(box));
  window.addEventListener("hashchange", show);
  window.addEventListener("resize", () =>
    maps.forEach((m) => m.box.offsetParent && m.place()),
  );
  show();
})();
