// Switches the side-by-side previews between screens and devices.
const state = { screen: "feed", size: "desktop" };
const box = document.querySelector(".cmp-three");

function show() {
  for (const kind of ["screen", "size"])
    for (const button of document.querySelectorAll(`[data-${kind}-pick]`))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset[`${kind}Pick`] === state[kind]),
      );
  box.dataset.size = state.size;
  const name = document.querySelector(
    `[data-screen-pick="${state.screen}"]`,
  ).textContent;
  const [width, height] = {
    desktop: [760, 475],
    tablet: [440, 558],
    phone: [300, 615],
  }[state.size];
  for (const link of document.querySelectorAll("[data-shot]")) {
    link.href = `${link.dataset.dir}/index.html#/${state.screen}`;
    const img = link.querySelector("img");
    img.src = `previews/${link.dataset.shot}-${state.screen}-${state.size}.webp`;
    img.alt = `Концепция ${link.dataset.shot.toUpperCase()}: ${name}`;
    img.width = width;
    img.height = height;
  }
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-screen-pick], [data-size-pick]");
  if (!button) return;
  if (button.dataset.screenPick) state.screen = button.dataset.screenPick;
  if (button.dataset.sizePick) state.size = button.dataset.sizePick;
  show();
});
show();
