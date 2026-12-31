import { cover, charts, context } from "./editorial.js";
import {
  esc,
  risk,
  levels,
  columns,
  sorted,
  table,
  fineTable,
  orgTable,
  count,
  heading,
  split,
  tabs,
} from "./shared.js";
import { help } from "./fiche.js";
import { normalizar, palabras, contiene } from "./search.js";
import { announce } from "./annonce.js";
import "./visites.js";
import "./installer.js";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  key = "donneesexposees.services";
let saved = new Set(),
  persist = true;
try {
  saved = new Set(JSON.parse(localStorage.getItem(key) || "[]"));
} catch {
  persist = false;
}
function sync() {
  $("#count").textContent = saved.size;
  $("#count").hidden = !saved.size;
  document.querySelectorAll("[data-add]").forEach((b) => {
    const on = saved.has(b.dataset.add);
    // Dans « Mes services », le nom ne change pas et l'état est à part. Sur une fiche, le texte dit l'action.
    if (b.closest(".chips")) b.setAttribute("aria-pressed", on);
    else if (b.dataset.add !== "*")
      b.textContent = on ? "✓ Suivi · Retirer" : "+ Suivre ce service";
  });
}
sync();
// Le menu, un tiroir sur petit écran, se ferme quand un lien est choisi, et avant de quitter la page :
// sinon, il serait encore ouvert au retour. Quand la fenêtre s'élargit, il redevient une colonne.
const menu = $("#menu"),
  close = () => menu.matches(":popover-open") && menu.hidePopover();
menu.addEventListener("click", (e) => e.target.closest("a") && close());
addEventListener("pagehide", close);
matchMedia("(min-width: 1180px)").addEventListener("change", close);
// Refait la liste de « Mes services » sans toucher aux boutons, pour que le focus y reste.
let refollow;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-add]");
  if (!b) return;
  const n = b.dataset.add;
  if (n === "*") saved.clear();
  else if (saved.has(n)) saved.delete(n);
  else saved.add(n);
  try {
    localStorage.setItem(key, JSON.stringify([...saved]));
  } catch {
    persist = false;
  }
  sync();
  if (location.hash === "#suivi") refollow();
  else
    announce(
      saved.has(n)
        ? "Service ajouté à Mes services"
        : "Service retiré de Mes services",
    );
  if (n === "*") {
    // Le bouton « Effacer ma sélection » vient de disparaître : le focus passe au choix des services.
    const [picker, title] = ["details", "summary"].map((s) => $("main " + s));
    picker.open = true;
    title.focus();
    announce("Sélection effacée");
  }
  if (!persist)
    alert(
      "Stockage local indisponible. Votre sélection sera perdue au rechargement.",
    );
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy]");
  if (!b) return;
  // Un courrier, qui se déplie, ou une adresse et une commande de la page « Connecter votre IA ».
  const box = b.closest(".courrier, .copie"),
    text = box.querySelector("pre"),
    folded = box.querySelector("details"),
    done = folded ? "Courrier copié" : "Copié";
  // Gardé dans l'attribut : un second clic trouverait déjà « Courrier copié » dans le bouton.
  b.dataset.copy ||= b.textContent;
  b.style.minWidth = b.offsetWidth + "px";
  try {
    await navigator.clipboard.writeText(text.textContent);
    b.textContent = "✓ " + done;
    announce(done);
  } catch {
    if (folded) folded.open = true;
    getSelection().selectAllChildren(text);
    b.textContent = "Texte sélectionné, à copier";
    announce("La copie a échoué. Le texte est sélectionné.");
  }
  setTimeout(() => (b.textContent = b.dataset.copy), 3000);
});
async function dataset(name, fallback) {
  try {
    const r = await fetch("/data/" + name + ".json", {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn(name, e);
    return fallback;
  }
}
// Sans connexion, le service worker répond par sa page à toutes les adresses, accueil compris.
const path = $("#hors-ligne") ? "" : location.pathname,
  home = ["/", "/index.html"].includes(path),
  view = home
    ? "registre"
    : {
        "/entreprises/": "entreprises",
        "/institutions/": "institutions",
        "/statistiques/": "stats",
        "/sanctions/": "sanctions",
      }[path];
const load = (name, fallback, ...views) =>
  views.includes(view) ? dataset(name, fallback) : fallback;
const [rows, national, fines, yearly] = await Promise.all([
  load("registre", null, "registre", "entreprises", "institutions", "stats"),
  load("cnil", {}, "registre", "stats"),
  load("sanctions", null, "sanctions"),
  load("cnil-stats", null, "registre", "stats"),
]);
// Le bloc « Parcourir » vient du build, qui sait quelles pages de thème existent.
const browse = $("#parcourir")?.outerHTML || "";
// Si les chiffres récents de la CNIL n'arrivent pas, ceux du build restent affichés.
const recent = Object.keys(national).length && yearly,
  figures = $("[aria-labelledby=contexte]")?.outerHTML || "";
const select = (id, label, all, options) =>
  `<div class="champ"><label for="${id}">${label}</label><select id="${id}"><option value="">${all}</option>${options
    .map(
      ([value, text]) => `<option value="${esc(value)}">${esc(text)}</option>`,
    )
    .join("")}</select></div>`;
// Fin d'une saisie, en millisecondes : le nombre de résultats n'est annoncé qu'après.
const SETTLED = 700;
const distinct = (values) => [...new Set(values)].map((v) => [v, v]);
// Un filtre du panneau : un menu ou une case à cocher.
const value = (f) => (f.type === "checkbox" ? f.checked : f.value),
  fill = (f, v) => {
    if (f.type === "checkbox") f.checked = !!v;
    else f.value = v;
  };
/** `mode` : « registre », « entreprises » ou « institutions », qui ont des onglets, « suivi » ou « sanctions ». */
function registry(mode) {
  const fine = mode === "sanctions",
    follow = mode === "suivi",
    full = !fine && !follow,
    orgs = full && mode !== "registre",
    cols = columns[fine ? "sanctions" : orgs ? "organismes" : "fuites"],
    // La recherche faite dans une autre liste arrive dans l'ancre : voir tabs(), dans shared.js.
    asked = new URLSearchParams(location.hash.slice(1)),
    own = orgs ? split(rows)[mode].flatMap((org) => org.items) : rows,
    risks = select(
      "risque",
      "Risque",
      "Tous les risques",
      levels.map((name, i) => [i, name]).reverse(),
    );
  let sort = { key: "date", desc: true },
    page = 1,
    drawn = false;
  const list = `<div class="liste" id="liste">${full && !orgs ? heading : ""}<div class="barre" role="search"><div class="tools">${
    full ? '<nav class="tabs"></nav>' : ""
  }<label><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="11.5" cy="11.5" r="9" stroke-width="1.5"/><path d="M18 18l7 7" stroke-width="2.4"/><path transform="rotate(22 11 11)" stroke-width="1.1" d="M6.5 11c0-6.7 10-6.7 10 0v2.5m-10 1c2.4-1.6.1-6.3 5-6.3 4 0 2.2 4.8 4 7M9 16c2.5-2.1.9-5.7 2.6-5.7s.4 4.6 2 6.1M11.5 15.8v.8"/></svg><input type="search" aria-label="Rechercher" title="Rechercher" placeholder="${fine ? "Rechercher un organisme" : "Organisme ou donnée…"}"></label>${
    full
      ? '<button id="filters" aria-expanded="false" aria-controls="panneau"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z"/></svg>Filtres</button>'
      : follow
        ? risks
        : ""
  }</div>${
    full
      ? `<div id="panneau"><div>${select("annee", "Année", "Toutes les années", distinct(rows.map((x) => x.date.slice(0, 4))))}${risks}${select(
          "secteur",
          "Secteur",
          "Tous les secteurs",
          distinct([
            ...own.map((x) => x.sector),
            ...asked.getAll("secteur"),
          ]).sort(([a], [b]) => a.localeCompare(b, "fr")),
        )}${orgs ? '<label class="case"><input id="plusieurs" type="checkbox">Plus d’une fuite</label>' : ""}<button id="reset">Effacer les filtres</button></div></div>`
      : ""
  }</div><div id="results"></div>${
    full
      ? '<button id="haut" type="button" aria-label="Revenir en haut" hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg></button>'
      : ""
  }</div>`;
  if (home) {
    const draft = document.createElement("template");
    draft.innerHTML = follow
      ? "<h1>Mes services</h1><p>Sélectionnez les organismes que vous utilisez. Votre liste reste dans ce navigateur.</p><details " +
        (saved.size ? "" : "open") +
        '><summary>Choisir mes services</summary><input id="choose" type="search" placeholder="Filtrer les services" aria-label="Filtrer les services" title="Filtrer les services"><ul class="chips">' +
        [...new Set(rows.map((x) => x.name))]
          .sort((a, b) => a.localeCompare(b, "fr"))
          .map(
            (n) => `<li><button data-add="${esc(n)}">${esc(n)}</button></li>`,
          )
          .join("") +
        "</ul></details>"
      : cover(rows, document.documentElement.dataset.brand);
    // Le haut de l'accueil est déjà dans la page : on le garde, pour ne pas rejouer ses animations.
    const top = [...draft.content.children];
    if (full && top.every((el, i) => main.children[i]?.isEqualNode(el)))
      while (main.children[top.length]) main.lastElementChild.remove();
    else {
      main.replaceChildren(...top);
      main.classList.add("calme");
    }
    main.insertAdjacentHTML(
      "beforeend",
      list +
        (full
          ? browse + (recent ? context(national, yearly, true) : figures)
          : ""),
    );
  } else $("#liste").outerHTML = list;
  const search = $(".tools input"),
    filters = [
      ...main.querySelectorAll(".tools select, #panneau :is(select, input)"),
    ],
    chosen = (id) => {
      const f = filters.find((f) => f.id === id);
      return f ? value(f) : "";
    };
  if (full) {
    search.value = asked.get("q") || "";
    for (const f of filters) fill(f, asked.get(f.id) || "");
    const unfold = (open) =>
      $("#filters").setAttribute(
        "aria-expanded",
        $("#panneau").classList.toggle("ouvert", open),
      );
    unfold(filters.some(value));
    $("#filters").onclick = () => {
      // Sur téléphone, le panneau défile avec la liste : s'il est passé sous la recherche, le bouton y ramène.
      const away =
        $("#panneau").getBoundingClientRect().top <
        $(".tools").getBoundingClientRect().bottom - 1;
      unfold(away || undefined);
      if (away) $("#liste").scrollIntoView();
    };
    $("#reset").onclick = () => {
      for (const f of filters) fill(f, "");
      refresh();
      tell();
    };
    // Après un écran de liste, un bouton ramène en haut de la page.
    const up = $("#haut");
    up.onclick = () => scrollTo(0, 0);
    new IntersectionObserver(([e]) => (up.hidden = e.isIntersecting), {
      rootMargin: "100% 0px 0px",
    }).observe(main.firstElementChild);
  }
  if (follow)
    $("#choose").oninput = () => {
      const wanted = normalizar($("#choose").value);
      let n = 0;
      for (const b of document.querySelectorAll(".chips button")) {
        const kept = normalizar(b.dataset.add).includes(wanted);
        b.parentElement.hidden = !kept;
        n += kept;
      }
      announce(
        n ? `${n} service${n > 1 ? "s" : ""}` : "Aucun service",
        SETTLED,
      );
    };
  let total = 0;
  const tell = (pause) =>
    announce(
      total ? `${total} résultat${total > 1 ? "s" : ""}` : "Aucun résultat",
      pause,
    );
  function update() {
    $("#results").classList.toggle("calme", drawn);
    drawn = true;
    const q = palabras(search.value),
      [year, level, sector] = ["annee", "risque", "secteur"].map(chosen),
      found = (fine ? fines : rows).filter(
        (x) =>
          (!follow || saved.has(x.name)) &&
          x.date.startsWith(year) &&
          (!level || risk(x) == level) &&
          (!sector || x.sector === sector) &&
          contiene(
            normalizar(
              [
                x.name,
                x.title,
                x.sector,
                x.date,
                x.recheck ? "à confirmer" : "",
                ...(x.tags || []),
                ...(x.also || []),
              ].join(" "),
            ),
            q,
          ),
      );
    let all = found,
      nothing =
        follow && !saved.size
          ? "Choisissez un service ci-dessus pour commencer."
          : "Aucun résultat. Essayez un autre nom ou élargissez les filtres.";
    if (full) {
      const lists = split(found),
        query = new URLSearchParams(
          [
            ["q", search.value.trim()],
            ...filters.map((f) => [f.id, value(f)]),
          ].filter(([, v]) => v),
        ).toString();
      if (chosen("plusieurs"))
        for (const id of ["entreprises", "institutions"])
          lists[id] = lists[id].filter((org) => count(org.items) > 1);
      $(".tabs").outerHTML = tabs(lists, mode, query);
      $("#filters").classList.toggle("actif", filters.some(value));
      all = lists[mode];
      // Une mairie cherchée parmi les entreprises se trouve dans l'autre liste.
      const [other, name] =
          mode === "entreprises"
            ? ["institutions", "Institutions"]
            : ["entreprises", "Entreprises"],
        n = lists[other].length;
      if (orgs && n)
        nothing = `Aucune ${mode.slice(0, -1)} trouvée. <a href="/${other}/#${esc(query)}">Voir ${n > 1 ? `les ${n} résultats` : "le résultat"} dans ${name}</a>`;
    }
    total = all.length;
    const ordered = sorted(all, cols, sort),
      visible = orgs ? ordered : ordered.slice(0, page * 12);
    $("#results").innerHTML =
      (full
        ? ""
        : `<div class="summary"><h2>${fine ? "Décisions" : "Mon exposition potentielle"} <small>${all.length}</small></h2><a href="/methode/">Comment lire ces données ?</a></div>`) +
      (follow && saved.size
        ? '<p>La sélection indique une exposition possible, sans confirmer que vos données ont été touchées.</p><button data-add="*">Effacer ma sélection</button>'
        : "") +
      (all.length
        ? (fine ? fineTable : orgs ? orgTable : table)(visible, sort, true)
        : `<p>${nothing}</p>`) +
      (all.length > visible.length
        ? '<button id="more">Afficher la suite</button>'
        : "") +
      (follow && all.length ? help(all.flatMap((x) => x.tags)) : "");
    if ($("#more"))
      $("#more").onclick = () => {
        const shown = visible.length;
        page++;
        update();
        // Le bouton a été refait plus bas : la lecture reprend à la première ligne ajoutée.
        document.querySelectorAll("#results a.row")[shown].focus();
      };
  }
  const refresh = () => {
    page = 1;
    update();
    // La recherche reste en haut de l'écran pendant la lecture : la nouvelle liste se lit depuis le début.
    if (full && $("#liste").getBoundingClientRect().top < 0)
      $("#liste").scrollIntoView();
  };
  $(".barre").oninput = () => {
    refresh();
    tell(SETTLED);
  };
  refollow = () => {
    update();
    tell();
  };
  // Un titre de colonne trie la liste. Un second clic inverse l'ordre.
  $("#results").onclick = (e) => {
    const key = e.target.closest("[data-tri]")?.dataset.tri;
    if (!key) return;
    const { desc } = cols.find((c) => c.key === key);
    sort = { key, desc: key === sort.key ? !sort.desc : !!desc };
    refresh();
    $(`[data-tri="${key}"]`).focus({ preventScroll: true });
  };
  update();
}
// Le build marque la rubrique de chaque page. Seul l'accueil en a deux.
function activate(mode) {
  for (const a of document.querySelectorAll('header nav a[href^="/#"]'))
    if (a.hash === "#" + mode) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
}
// Ces rubriques étaient des ancres de l'accueil avant d'avoir leur page.
const moved = {
  stats: "/statistiques/",
  sanctions: "/sanctions/",
  methode: "/methode/",
};
const title = document.title;
function render() {
  const hash = location.hash.slice(1),
    mode = hash === "suivi" ? hash : "registre";
  if (moved[hash]) return location.replace(moved[hash]);
  document.title =
    mode === "suivi"
      ? "Mes services — " + document.documentElement.dataset.brand
      : title;
  activate(mode);
  registry(mode);
  sync();
}
// « /#liste » et « /#q=iban » mènent à la liste de l'accueil, sous les fuites les plus graves.
const listed = () => /^#(liste$|.*=)/.test(location.hash);
if (home) {
  if (!rows) {
    main.insertAdjacentHTML(
      "afterbegin",
      '<p role="alert">Version statique affichée. <a href="/">Réessayer le chargement</a></p>',
    );
  } else {
    window.onhashchange = () => {
      // « Aller au contenu » ne change pas de rubrique.
      if (location.hash === "#main") return;
      render();
      announce(document.title);
      if (listed()) $("#liste").scrollIntoView();
      else scrollTo(0, 0);
    };
    render();
    // Au retour sur la page, le navigateur reprend de lui-même l'endroit quitté.
    const [visit] = performance.getEntriesByType("navigation");
    if (listed() && visit?.type === "navigate") $("#liste").scrollIntoView();
  }
} else {
  // Sans données fraîches, la version statique de la page reste affichée.
  if (view === "sanctions" && fines) registry(view);
  if (["entreprises", "institutions"].includes(view) && rows) registry(view);
  if (view === "stats" && rows && recent)
    main.innerHTML = $("h1").outerHTML + charts(national, yearly, rows);
}
