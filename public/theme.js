// Thème clair ou sombre : celui de l'appareil, sauf choix contraire avec le bouton du menu.
// Chargé avant l'affichage de la page, pour ne pas montrer d'abord l'autre thème.
{
  const key = "donneesexposees.theme",
    device = matchMedia("(prefers-color-scheme: dark)"),
    own = () => (device.matches ? "dark" : "light"),
    { cssRules } = document.querySelector('link[href^="/style.css"]').sheet,
    { media } = [...cssRules].find((r) =>
      r.media?.mediaText.includes("prefers-color-scheme"),
    );
  let choice;
  const read = () => {
    try {
      choice = localStorage.getItem(key);
    } catch {}
  };
  const apply = () => {
    const theme = choice || own(),
      dark = theme === "dark";
    document.documentElement.dataset.theme = theme;
    // « screen » laisse l'impression en clair.
    media.mediaText = dark ? "screen" : "not all";
    for (const meta of document.querySelectorAll('[name="theme-color"]'))
      meta.content = dark ? "#111113" : "#ffffff";
    document.querySelector("#theme")?.setAttribute("aria-checked", dark);
  };
  const reload = () => {
    read();
    apply();
  };
  reload();
  device.addEventListener("change", apply);
  addEventListener("DOMContentLoaded", apply);
  addEventListener("storage", reload);
  addEventListener("pageshow", (e) => e.persisted && reload());
  addEventListener("click", (e) => {
    if (!e.target.closest?.("#theme")) return;
    choice = (choice || own()) === "dark" ? "light" : "dark";
    // Revenir au thème de l'appareil efface le choix, et le site le suit à nouveau.
    if (choice === own()) choice = null;
    try {
      if (choice) localStorage.setItem(key, choice);
      else localStorage.removeItem(key);
    } catch {}
    apply();
  });
}
// Le logo de la ligne ou de la carte choisie passe dans la fiche, puis revient à sa place au retour.
// Ici, car « pagereveal » arrive avant l'exécution des modules. Adapté de brechas.es (MIT).
{
  let chosen;
  const name = (url, transition) => {
    if (!url || !transition) return;
    const links = [
        ...document.querySelectorAll(
          `:is(a.row, .stories a)[href="${CSS.escape(new URL(url).pathname)}"]`,
        ),
      ],
      logo = (links.includes(chosen) ? chosen : links[0])?.querySelector(
        "img, i",
      );
    if (!logo) return;
    logo.style.viewTransitionName = "logo";
    transition.finished.finally(() => (logo.style.viewTransitionName = ""));
  };
  addEventListener("click", (e) => (chosen = e.target.closest?.("a")));
  addEventListener("pageswap", (e) =>
    name(e.activation?.entry.url, e.viewTransition),
  );
  addEventListener("pagereveal", (e) =>
    name(window.navigation?.activation?.from?.url, e.viewTransition),
  );
}
