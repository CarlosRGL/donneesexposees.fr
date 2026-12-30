// Montre le bilan scène par scène. Adapté de brechas.es (src/anuario.ts, licence MIT).
// Les liens de la page sont de vraies ancres : une scène s'affiche, une fenêtre (sommaire, listes) s'ouvre.
import { announce } from "./annonce.js";
const $ = (s, root = document) => root.querySelector(s),
  $$ = (s, root = document) => [...root.querySelectorAll(s)],
  stage = $("#scenes"),
  scenes = $$("section", stage),
  dialogs = $$("dialog"),
  controls = $("#commandes"),
  steps = $$(".progres a"),
  play = $("#lecture"),
  previous = $("#precedente"),
  next = $("#suivante"),
  last = scenes.length - 1;
let current = 0,
  clock;

// La lecture automatique ne démarre que sur demande, et tout geste l'arrête.
function pause() {
  clearTimeout(clock);
  clock = undefined;
  play.setAttribute("aria-pressed", false);
  play.setAttribute("aria-label", "Lecture automatique");
  controls.classList.remove("en-marche");
}
function start() {
  if (current === last) show(0);
  play.setAttribute("aria-pressed", true);
  play.setAttribute("aria-label", "Arrêter la lecture automatique");
  controls.classList.add("en-marche");
  clock = setTimeout(() => {
    show(current + 1);
    if (current < last) start();
  }, 10_000);
}

const tint = () => {
  const color = getComputedStyle(document.body).getPropertyValue("--fond");
  for (const meta of $$('[name="theme-color"]')) meta.content = color.trim();
};
function show(target, first) {
  pause();
  const focused =
    dialogs.some((d) => d.open) || stage.contains(document.activeElement);
  for (const d of dialogs) d.close();
  current = Math.max(0, Math.min(last, target));
  const scene = scenes[current];
  scenes.forEach((s, i) => {
    s.hidden = i !== current;
    steps[i].classList.toggle("passee", i < current);
    if (i === current) steps[i].setAttribute("aria-current", "step");
    else steps[i].removeAttribute("aria-current");
  });
  // Le fond change en douceur d'une scène à l'autre, mais pas à l'ouverture de la page.
  document.body.classList.toggle("suivie", !first);
  document.body.dataset.scene = scene.id;
  tint();
  $("#actuelle").textContent = current + 1;
  previous.disabled = !current;
  next.classList.toggle("reprendre", current === last);
  next.setAttribute(
    "aria-label",
    current === last ? "Revenir au début" : "Scène suivante",
  );
  // L'adresse se partage, sans ajouter une page par scène à l'historique.
  const hash = current ? "#" + scene.id : "";
  if (hash !== location.hash)
    history.replaceState(null, "", location.pathname + location.search + hash);
  if (current === last) draw();
  if (first) return;
  if (focused) enter({ preventScroll: true });
  else announce(steps[current].ariaLabel);
  scrollTo(0, 0);
}
/** Le focus passe dans la scène affichée. */
function enter(options) {
  scenes[current].tabIndex = -1;
  scenes[current].focus(options);
}
const forward = () => show(current === last ? 0 : current + 1),
  back = () => current && show(current - 1);

function follow(hash, first) {
  const target = hash.length > 1 && document.getElementById(hash.slice(1)),
    dialog = target && target.closest("dialog");
  // « Aller au contenu » mène à la scène en cours, sans revenir à la première.
  if (target === stage.parentElement && !first) {
    pause();
    return enter();
  }
  if (!dialog) return show(scenes.indexOf(target), first);
  if (first) show(0, first);
  pause();
  if (!dialog.open) dialog.showModal();
  if (target !== dialog) target.scrollIntoView();
}
addEventListener("hashchange", () => follow(location.hash));
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  follow(link.hash);
});
// La fenêtre remplit son dialogue : un clic sur le dialogue lui-même tombe donc à côté.
for (const d of dialogs)
  d.addEventListener("click", (e) => e.target === d && d.close());

previous.addEventListener("click", back);
next.addEventListener("click", forward);
play.addEventListener("click", () => (clock ? pause() : start()));
document.addEventListener("visibilitychange", () => document.hidden && pause());
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $("dialog[open]")) return;
  const move = {
    ArrowLeft: back,
    ArrowRight: forward,
    Home: () => show(0),
    End: () => show(last),
  }[e.key];
  if (!move) return;
  e.preventDefault();
  move();
});
// Seulement les gestes horizontaux francs. Les bords de l'écran appartiennent au navigateur.
let touch;
stage.addEventListener(
  "touchstart",
  (e) => (touch = e.touches.length === 1 ? e.touches[0] : undefined),
  { passive: true },
);
stage.addEventListener(
  "touchend",
  (e) => {
    const from = touch;
    touch = undefined;
    if (!from || from.clientX < 24 || from.clientX > innerWidth - 24) return;
    const dx = e.changedTouches[0].clientX - from.clientX,
      dy = e.changedTouches[0].clientY - from.clientY;
    if (Math.abs(dx) > Math.max(55, 1.6 * Math.abs(dy)))
      dx < 0 ? forward() : back();
  },
  { passive: true },
);

// Un niveau choisi reste en couleur, les autres pâlissent.
const levels = $$("button[data-niveau]");
for (const b of levels) {
  b.disabled = false;
  b.addEventListener("click", () => {
    pause();
    const on = b.getAttribute("aria-pressed") !== "true";
    for (const x of levels) x.setAttribute("aria-pressed", on && x === b);
    for (const use of $$("use[data-niveau]"))
      use.classList.toggle(
        "pale",
        on && use.dataset.niveau !== b.dataset.niveau,
      );
  });
}
// Un groupe de boutons montre un volet à la fois.
for (const group of $$(".choix")) {
  const buttons = $$("button", group);
  const choose = (b) => {
    for (const x of buttons) {
      x.setAttribute("aria-pressed", x === b);
      document.getElementById(x.dataset.voir).hidden = x !== b;
    }
    if (b.dataset.clients) $("#clients").textContent = b.dataset.clients;
  };
  for (const b of buttons)
    b.addEventListener("click", () => {
      pause();
      choose(b);
    });
  choose(buttons[0]);
}

const share = $("#partager"),
  label = $("span", share),
  tell = (text) => {
    label.textContent = text;
    announce(text);
    setTimeout(() => (label.textContent = "Partager"), 4000);
  };
share.hidden = false;
share.addEventListener("click", async () => {
  pause();
  const url = location.href;
  try {
    if (navigator.share) return await navigator.share({ url });
    await navigator.clipboard.writeText(url);
    tell("Lien copié");
  } catch (error) {
    // Le visiteur a refermé le menu de partage.
    if (error.name === "AbortError") return;
    tell("Copiez l’adresse de la page");
  }
});
const printer = $("#imprimer");
printer.hidden = false;
printer.addEventListener("click", () => {
  for (const d of dialogs) d.close();
  print();
});

// L'image à partager reprend les traits et les nombres de la page, donc elle est toujours à jour.
let drawn;
async function draw() {
  if (drawn) return;
  drawn = true;
  const canvas = $("#image"),
    c = canvas.getContext("2d"),
    { titre, total, date, largeur } = canvas.dataset,
    style = getComputedStyle(document.body),
    color = (name) => style.getPropertyValue("--" + name).trim(),
    write = (text, y, font, fill = color("ivoire")) => {
      c.font = font;
      c.fillStyle = fill;
      text.split("|").forEach((line, i) => {
        c.fillText(line, 540, y + i * parseInt(font.split(" ")[1]) * 1.1);
      });
    };
  const serif = "500 150px Source",
    big = "700 74px Inter",
    text = "400 42px Inter";
  await Promise.all([serif, big, text].map((f) => document.fonts.load(f)));
  c.fillStyle = color("nuit");
  c.fillRect(0, 0, 1080, 1920);
  c.textAlign = "center";
  write(titre, 230, serif);
  write(total, 500, text);
  c.save();
  c.translate(165, 625);
  c.scale(1.25, 1.25);
  c.lineCap = c.lineJoin = "round";
  c.lineWidth = largeur;
  for (const path of $$("defs path")) {
    c.strokeStyle = getComputedStyle(path).color;
    c.stroke(new Path2D(path.getAttribute("d")));
  }
  c.restore();
  levels.forEach((b, i) => {
    const x = 162 + i * 252;
    c.save();
    c.translate(x - 540, 0);
    write(
      $("b", b).textContent,
      1555,
      big,
      getComputedStyle(b).getPropertyValue("--c"),
    );
    write(b.firstChild.data.trim(), 1610, "400 34px Inter");
    c.restore();
  });
  write(date, 1730, "400 34px Inter");
  write(
    location.host + location.pathname,
    1800,
    "600 42px Inter",
    color("ciel"),
  );
  canvas.toBlob((blob) => {
    const save = $("#telecharger");
    save.download = save.dataset.fichier;
    save.href = URL.createObjectURL(blob);
  });
}

document.body.classList.add("recit");
controls.hidden = false;
follow(location.hash, true);
// theme.js remet sa couleur de barre à la fin du chargement : la scène passe après lui.
addEventListener("DOMContentLoaded", tint);
