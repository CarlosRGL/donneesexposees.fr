import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { charts, cover } from "../public/editorial.js";
import { detail } from "../public/fiche.js";
import {
  confirmed,
  count as total,
  date,
  levels,
  row,
  slug,
  split,
  tabs,
} from "../public/shared.js";
import { SOURCE } from "./pied.js";
const rows = JSON.parse(fs.readFileSync("dist/data/incidents.json"));
for (const x of rows)
  assert.ok(fs.existsSync("dist/fuites/" + slug(x) + "/index.html"));
// Référencement : une adresse canonique, un titre et une description propres à chaque page.
const xml = fs.readFileSync("dist/sitemap.xml", "utf8"),
  origin = new URL(xml.match(/<loc>(.*?)<\/loc>/)[1]).origin,
  pages = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) =>
    m[1].slice(origin.length),
  ),
  titles = new Set(),
  broken = new Set();
assert.ok(
  fs.readFileSync("dist/robots.txt", "utf8").includes(origin + "/sitemap.xml"),
);
for (const path of pages) {
  const html = fs.readFileSync("dist" + path + "index.html", "utf8"),
    only = (pattern) => {
      const found = [...html.matchAll(pattern)];
      assert.equal(found.length, 1, path + " " + pattern);
      return found[0][1];
    };
  assert.equal(only(/<link rel="canonical" href="(.*?)"/g), origin + path);
  assert.ok(only(/<meta name="description" content="(.+?)"/g));
  assert.ok(
    JSON.parse(only(/<script type="application\/ld\+json">(.*?)<\/script>/g)),
  );
  only(/<h1[ >](.*?)<\/h1>/gs);
  // La politique de sécurité les refuserait : style ou script dans la page, ressource d'un autre site.
  assert.doesNotMatch(html, /<style|<iframe|<[^>]* on\w+=|src="(?!\/\w)/, path);
  // Seules les mentions légales mènent à brechas.es et aux registres d'autres pays.
  assert.equal(
    /href="https:\/\/brechas/.test(html),
    path === "/mentions-legales/",
    path,
  );
  // Le code source : dans le menu et le pied de page, et une fois de plus dans deux pages.
  assert.equal(
    html.split(`href="${SOURCE}"`).length - 1,
    ["/mentions-legales/", "/plan-du-site/"].includes(path) ? 3 : 2,
    path,
  );
  // Un lien externe porte une flèche, que les lecteurs d'écran ne lisent pas, et s'ouvre dans le même onglet.
  assert.ok(!html.includes(" target="), path);
  for (const [a] of html.matchAll(/<a [^>]*href="https:[^]*?<\/a\s*>/g))
    assert.match(
      a,
      /class="row externe"|<span aria-hidden="true">(\u00a0)?↗<\/span><\/a\s*>$/,
      path,
    );
  const title = html.match(/<title>(.*?)<\/title>/)[1].replaceAll("&amp;", "&");
  titles.add(title);
  const x = rows.find((r) => path === "/fuites/" + slug(r) + "/");
  // Les fiches de l'IDDN, absentes de la production, n'ont ni titre ni date de publication.
  if (!x || x.title) assert.ok(title.length <= 65, title);
  if (x?.title) {
    const article = JSON.parse(
      only(/<script type="application\/ld\+json">(.*?)<\/script>/g),
    )["@graph"].find((y) => y["@type"] === "Article");
    assert.match(x.published, /^20\d\d-\d\d-\d\d$/, x.id);
    assert.equal(article.datePublished, x.published);
    assert.ok(article.headline.startsWith(x.name) && article.author.name);
    assert.equal(article.about.name, x.name);
    assert.deepEqual(article.citation, x.urls);
    // La description nomme l'organisme et tient en entier dans un résultat de Google.
    assert.ok(article.description.startsWith(x.short || x.name), x.id);
    assert.ok(article.description.length <= 158, x.id);
    assert.doesNotMatch(article.description, /…$/, x.id);
  }
  for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g))
    if (
      !fs.existsSync("dist" + link + (link.endsWith("/") ? "index.html" : ""))
    )
      broken.add(path + " → " + link);
}
assert.equal(titles.size, pages.length);
assert.deepEqual([...broken], []);
// Les fiches marquées `noindex` restent en ligne, hors du plan du site et des moteurs.
for (const x of rows.filter((r) => r.title)) {
  const path = "/fuites/" + slug(x) + "/",
    html = fs.readFileSync("dist" + path + "index.html", "utf8");
  assert.equal(html.includes('content="noindex"'), !!x.noindex, x.id);
  assert.equal(pages.includes(path), !x.noindex, x.id);
}
// Un client et son prestataire qui ont chacun leur fiche mènent l'un à l'autre.
{
  const html = (x) =>
      fs.readFileSync(`dist/fuites/${slug(x)}/index.html`, "utf8"),
    title = "<h3>Fiches des organismes clients</h3>",
    guests = rows.filter((x) => x.via);
  assert.ok(guests.length > 0);
  for (const x of guests) {
    const host = rows.find((y) => y.id === x.via),
      listed = html(host).split(title)[1].split("</ul>")[0];
    assert.ok(
      html(x).includes(`propre fiche\u00a0: <a href="/fuites/${slug(host)}/">`),
      x.id,
    );
    assert.ok(listed.includes(`href="/fuites/${slug(x)}/"`), x.id);
  }
  assert.equal(
    rows.filter((x) => html(x).includes(title)).length,
    new Set(guests.map((x) => x.via)).size,
  );
  // Le bilan ne compte qu'une fuite pour les deux.
  const leaks = rows.filter(
      (x) => x.published && x.date.startsWith("2026") && !x.via && confirmed(x),
    ),
    outsourced = leaks.filter((x) => x.provider);
  assert.ok(
    fs
      .readFileSync("dist/bilan-2026/index.html", "utf8")
      .includes(
        `${outsourced.length} fuites sur ${leaks.length} sont passées par un prestataire`,
      ),
  );
}
// Bilan : les scènes ajoutées redonnent les nombres des fichiers de données.
{
  const page = fs
      .readFileSync("dist/bilan-2026/index.html", "utf8")
      .replace(/[\u00a0\u202f]/g, " "),
    scene = (id) =>
      page
        .split(`<section class="scene" id="${id}">`)[1]
        .split("</section>")[0],
    json = (name) => JSON.parse(fs.readFileSync(`data/${name}.json`, "utf8")),
    fmt = (n) => n.toLocaleString("fr-FR").replace(/[\u00a0\u202f]/g, " "),
    many = (text, pattern) => [...text.matchAll(pattern)].length,
    year = rows.filter(
      (x) => x.published && x.date.startsWith("2026") && confirmed(x),
    );
  const names = year.map((x) => x.name.replace(/ \(.*\)$/, "")),
    twice = new Set(names.filter((name, i) => names.indexOf(name) < i));
  assert.equal(many(scene("deux-fois"), /<li>/g), twice.size);
  assert.equal(
    many(scene("deux-fois"), /<em /g),
    names.filter((name) => twice.has(name)).length,
  );
  const cited = year.filter((x) =>
    [x.title, x.note, x.provider].join(" ").includes("Metabase"),
  );
  assert.ok(scene("metabase").includes(`${cited.length} fiches</span></h2>`));
  assert.equal(many(scene("metabase"), /<li>/g), cited.length);
  // Un point par fiche dont le délai est connu, un carré par fiche de l'année.
  for (const key of ["start", "known"]) {
    const days = year
        .filter((x) => x[key])
        .map((x) => (Date.parse(x.date) - Date.parse(x[key])) / 864e5)
        .sort((a, b) => a - b),
      half = days.length / 2,
      median = (days[Math.ceil(half) - 1] + days[Math.floor(half)]) / 2,
      dial = scene("delais").split(`id="delai-${key}"`)[1].split("</svg>")[0];
    assert.ok(days.length > 50 && days[0] >= 0, key);
    assert.equal(many(dial, /<circle /g), days.length);
    assert.ok(dial.includes(`y="14">${fmt(median)}</text>`), key);
  }
  assert.equal(many(scene("entrees"), /h8v8h-8z/g), year.length);
  assert.ok(
    scene("entrees").includes(
      `<strong>${year.filter((x) => x.entry).length}</strong> portes`,
    ),
  );
  // Un carré par demi-million d'euros, arrondi au-dessus pour chacune des lignes.
  const fines = json("sanctions").filter(
      (x) => x.date.startsWith("2026") && x.amount,
    ),
    total = fines.reduce((s, x) => s + x.amount, 0),
    squares = many(scene("sanctions"), /<i /g);
  assert.ok(
    scene("sanctions").includes(`${fines.length} sanctions financières`),
  );
  assert.ok(squares * 5e5 >= total && (squares - 2) * 5e5 < total);
  // Les failles s'arrêtent à l'année du bilan, même quand la page /failles/ continue.
  const world = json("failles-2026"),
    sum = (y) =>
      Object.entries(world.mois)
        .filter(([k]) => k.startsWith(y))
        .reduce((s, [, n]) => s + n, 0);
  assert.equal(Object.keys(world.mois).sort().at(-1), "2026-12");
  assert.ok(Math.abs(sum("2026") / world.total - 1) < 0.01);
  for (const y of ["2025", "2026"])
    assert.ok(scene("rythme").includes(fmt(sum(y))), y);
  assert.ok(scene("exploitees").includes(`<strong>${fmt(world.exploitees)}<`));
}
// Le build s'arrête sur un lien qui ne mène pas à la fiche d'un prestataire.
{
  const folder = fs.mkdtempSync(os.tmpdir() + "/fiches-"),
    script = fs.realpathSync("scripts/build.js"),
    [guest, other] = rows.filter((x) => x.via),
    plain = rows.find((x) => x.published && !x.via && !x.provider);
  fs.cpSync("data", folder + "/data", { recursive: true });
  // Une copie : le build recopie public dans dist, et un lien l'y ferait écrire.
  fs.cpSync("public", folder + "/public", { recursive: true });
  const saved = JSON.parse(fs.readFileSync("data/approved.json"));
  for (const [id, change] of [
    [guest.id, { via: "absente-2026" }],
    [guest.id, { via: guest.id }],
    [guest.id, { via: other.id }],
    [guest.id, { via: plain.id }],
    [guest.id, { provider: "Exemple" }],
    [plain.id, { provider: "" }],
    [plain.id, { provider: false }],
  ]) {
    fs.writeFileSync(
      folder + "/data/approved.json",
      JSON.stringify(saved.map((x) => (x.id === id ? { ...x, ...change } : x))),
    );
    const { status, stderr } = spawnSync(process.execPath, [script], {
      cwd: folder,
      encoding: "utf8",
    });
    assert.equal(status, 1, JSON.stringify(change));
    assert.ok(stderr.includes("via ou provider invalide : " + id), stderr);
  }
  // Une fiche à confirmer a une date de vérification à venir, et aucune donnée tant que rien n'est établi.
  const sure = rows.find(
      (x) =>
        x.published?.startsWith("2026") &&
        x.date.startsWith("2026") &&
        !(x.via || x.provider || x.recheck || /million/.test(x.title)) &&
        rows.filter((y) => y.name === x.name).length === 1,
    ),
    ownList = split([sure]).institutions.length
      ? "/institutions/index.html"
      : "/entreprises/index.html",
    unknown = ["Données non précisées"],
    build = (change) => {
      fs.writeFileSync(
        folder + "/data/approved.json",
        JSON.stringify(
          saved.map((x) => (x.id === sure.id ? { ...x, ...change } : x)),
        ),
      );
      return spawnSync(process.execPath, [script], {
        cwd: folder,
        encoding: "utf8",
      });
    };
  for (const change of [
    { recheck: "2099-01-01", tags: ["Identité"] },
    { recheck: "2099-01", tags: unknown },
    { recheck: "2099-13-01", tags: unknown },
    { recheck: sure.published, tags: unknown },
    { recheck: "", tags: unknown },
  ]) {
    const { status, stderr } = build(change);
    assert.equal(status, 1, JSON.stringify(change));
    assert.ok(stderr.includes("recheck invalide : " + sure.id), stderr);
  }
  // Mise en forme d'une note : ** par paires, paragraphes et lignes de liste jamais vides.
  for (const note of [
    "Un **accès non autorisé.",
    "Un ** accès ** non autorisé.",
    "Un accès **non\n\nautorisé**.",
    "Un accès.\nUne suite.",
    "Un accès.\n\n\n\nUne suite.",
    "Un accès :\n- le nom\n- ",
  ]) {
    const { status, stderr } = build({ note });
    assert.equal(status, 1, note);
    assert.ok(stderr.includes("mal mise en forme : " + sure.id), stderr);
  }
  // Une date d'intrusion est un vrai jour, avant l'annonce et cité par la note. La porte d'entrée est connue.
  for (const change of [
    { start: "2026-02" },
    { known: "2099-01-01" },
    { start: "2019-07-14" },
    { entry: "fenêtre" },
  ]) {
    const { status, stderr } = build(change);
    assert.equal(status, 1, JSON.stringify(change));
    assert.ok(stderr.includes("entry invalide : " + sure.id), stderr);
  }
  // Elle garde sa page et sa place dans les listes, mais sort de tous les comptes.
  {
    const { status, stderr } = build({ recheck: "2099-01-01", tags: unknown });
    assert.equal(status, 0, stderr);
    const path = "/fuites/" + slug(sure) + "/",
      [before, after] = ["dist", folder + "/dist"].map((root) => {
        const file = (name) => fs.readFileSync(root + name, "utf8"),
          number = (name, pattern) => Number(file(name).match(pattern)[1]);
        return {
          file,
          counts: [
            number("/index.html", /content="(\d+) fuites de données recensées/),
            number("/index.html", />Fuites <small>(\d+)/),
            number(ownList, /content="(\d+) /),
            number(ownList, /aria-current="page">\w+ <small>(\d+)/),
            number("/fuites/index.html", /<p>(\d+) incidents recensés/),
            number("/fuites/annee/2026/index.html", /<p>(\d+) incidents/),
            number("/statistiques/index.html", /Les (\d+) incidents/),
            number("/bilan-2026/index.html", /fuites sur (\d+) sont/),
            number("/presse/index.html", /<dt>(\d+) fuites/),
            number("/llms.txt", /avec (\d+) fiches confirmées/),
            file("/data/donnees-exposees.csv").split("\r\n").length,
          ],
        };
      });
    assert.deepEqual(
      after.counts,
      before.counts.map((n) => n - 1),
    );
    const page = after.file(path + "index.html");
    assert.ok(page.includes('<div class="doute">'));
    assert.ok(
      page.includes("Si la fuite est confirmée, la fiche sera mise à jour."),
    );
    // Le jour de la vérification est un rappel pour la veille, pas une promesse aux visiteurs.
    assert.doesNotMatch(page, /2099/);
    assert.match(page, /<title>Cyberattaque : /);
    assert.doesNotMatch(page, /Risque estimé|<ul class="donnees">/);
    assert.ok(!before.file(path + "index.html").includes('class="doute"'));
    assert.ok(after.file("/sitemap.xml").includes(path));
    assert.ok(after.file("/rss.xml").includes("· À confirmer</title>"));
    for (const name of [
      "/index.html",
      "/fuites/annee/2026/index.html",
      ownList,
    ])
      assert.ok(
        after
          .file(name)
          .split("</a>")
          .some((a) => a.includes(path) && a.includes('class="confirmer"')),
        name,
      );
    assert.ok(!cover([{ ...sure, recheck: "2099-01-01" }]).includes(path));
  }
  fs.rmSync(folder, { recursive: true });
}
// Une note devient des paragraphes, du gras et des listes. Son texte reste échappé.
{
  const page = detail({
    ...rows[0],
    note: "Un **accès <b>** ; selon lui.\n\nSont cités :\n- le nom\n- l’**IBAN**\n\nFin.",
  });
  assert.ok(
    page.includes(
      '<p>Un <strong>accès &lt;b&gt;</strong>\u00a0; selon lui.</p><p>Sont cités\u00a0:</p><ul class="enumeration"><li>le nom</li><li>l’<strong>IBAN</strong></li></ul><p>Fin.</p>',
    ),
  );
  for (const x of rows)
    assert.doesNotMatch(detail(x), /\*\*|\n- [^\n]*<\/p>/, x.id);
}
// L'étiquette ne s'affiche que sur les fiches à confirmer.
for (const x of rows) {
  assert.equal(row(x).includes("À confirmer"), !!x.recheck, x.id);
  assert.equal(detail(x).includes('class="doute"'), !!x.recheck, x.id);
}
// Un onglet compte ses lignes confirmées. Si elles restent toutes à confirmer, il n'affiche pas de nombre.
{
  const sheet = { id: "a", name: "Exemple", date: "2026-12-30", tags: [] },
    unsure = { ...sheet, id: "b", recheck: "2099-01-01" },
    counted = (list) =>
      tabs(split(list), "registre")
        .match(/>\w+( <small>\d+)?/g)
        .map((text) => text.replace(/>| <small/g, ""));
  assert.deepEqual(counted([unsure]), [
    "Fuites",
    "Entreprises",
    "Institutions0",
  ]);
  assert.deepEqual(counted([unsure, sheet]), [
    "Fuites1",
    "Entreprises1",
    "Institutions0",
  ]);
}
// Icône : Google veut un carré de plus de 48 px, dans un format qui n'est pas le SVG.
{
  const png = fs.readFileSync("dist/favicon.png"),
    [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  assert.equal(width, height);
  assert.ok(width > 48);
  assert.match(
    fs.readFileSync("dist/index.html", "utf8"),
    /<link rel="icon" href="\/favicon\.png"/,
  );
  const [, , w, h] = fs
    .readFileSync("dist/logo.svg", "utf8")
    .match(/viewBox="(.*?)"/)[1]
    .split(" ");
  assert.equal(w, h);
}
// llms.txt : chaque lien mène à une page du plan du site, ou à un fichier du site.
const llms = fs.readFileSync("dist/llms.txt", "utf8"),
  targets = [...llms.matchAll(/^- \[.+?\]\((.*?)\): ./gm)].map(([, url]) =>
    url.slice(origin.length),
  );
assert.ok(targets.length > 50);
assert.equal(targets.length, llms.match(/^- \[/gm).length);
for (const path of targets)
  assert.ok(
    path.endsWith("/") ? pages.includes(path) : fs.existsSync("dist" + path),
    path,
  );
// Tableau de la page presse : une ligne par fiche publiée, lisible par un tableur, sans formule.
{
  const sheet = fs.readFileSync("dist/data/donnees-exposees.csv", "utf8"),
    [titles, ...lines] = sheet
      .slice(1)
      .trimEnd()
      .split("\r\n")
      .map((line) => line.slice(1, -1).split('";"')),
    published = rows.filter((r) => r.published && confirmed(r)),
    [providers, links] = ["Prestataire", "Fiche du prestataire"].map((name) =>
      titles.indexOf(name),
    );
  assert.equal(sheet[0], "\ufeff");
  assert.equal(lines.length, published.length);
  lines.forEach((cells, i) => {
    const x = published[i];
    assert.equal(cells.length, titles.length, x.id);
    assert.equal(cells[0], x.name);
    assert.equal(cells.at(-2), x.urls.join(" "));
    assert.equal(cells.at(-1), `${origin}/fuites/${slug(x)}/`);
    const host = x.via
      ? rows.find((r) => r.id === x.via)
      : x.provider === true
        ? x
        : { name: x.provider || "" };
    assert.equal(cells[providers], host.name, x.id);
    assert.equal(
      cells[links],
      x.via ? `${origin}/fuites/${slug(host)}/` : "",
      x.id,
    );
    assert.ok(!cells.some((c) => /^[=+\-@\t]/.test(c)), x.id);
  });
  // Le tableau permet de refaire le compte du bilan et de la page presse.
  const leaks = lines.filter((c) => c[2].startsWith("2026") && !c[links]),
    outsourced = leaks.filter((c) => c[providers]),
    html = (name) => fs.readFileSync(`dist/${name}/index.html`, "utf8");
  assert.ok(
    html("bilan-2026").includes(
      `${outsourced.length} fuites sur ${leaks.length} `,
    ),
  );
  for (const { length } of [leaks, outsourced])
    assert.ok(html("presse").includes(`<dt>${length} fuites</dt>`));
}
// Vitesse : textes compressés, contenu inchangé non renvoyé.
const get = (path, headers) =>
  fetch("http://127.0.0.1:4321" + path, { headers });
for (const path of ["/", "/app.js", "/data/sanctions.json", "/logo.svg"]) {
  const plain = await get(path, { "Accept-Encoding": "identity" }),
    text = await plain.text(),
    tags = new Set([plain.headers.get("etag")]);
  assert.equal(plain.headers.get("content-encoding"), null, path);
  for (const encoding of ["br", "gzip"]) {
    const r = await get(path, { "Accept-Encoding": encoding });
    assert.equal(r.headers.get("content-encoding"), encoding, path);
    assert.equal(r.headers.get("vary"), "Accept-Encoding");
    assert.ok(r.headers.get("content-length") < text.length * 0.7, path);
    assert.equal(await r.text(), text);
    tags.add(r.headers.get("etag"));
    const again = await get(path, {
      "Accept-Encoding": encoding,
      "If-None-Match": r.headers.get("etag"),
    });
    assert.equal(again.status, 304, path);
    assert.equal(await again.text(), "");
  }
  assert.equal(tags.size, 3, path);
}
for (const [path, type] of [
  ["/favicon.png", "image/png"],
  ["/favicon.ico", "image/x-icon"],
  ["/apple-touch-icon.png", "image/png"],
  ["/llms.txt", "text/plain; charset=utf-8"],
  ["/data/donnees-exposees.csv", "text/csv; charset=utf-8"],
]) {
  const r = await get(path);
  assert.equal(r.status, 200, path);
  assert.equal(r.headers.get("content-type"), type);
}
// Application : le manifeste n'annonce que des images et des pages qui existent, à la bonne taille.
{
  const r = await get("/site.webmanifest"),
    { icons, screenshots, shortcuts } = await r.json();
  assert.equal(r.headers.get("content-type"), "application/manifest+json");
  for (const { src, sizes } of [...icons, ...screenshots]) {
    const png = fs.readFileSync("dist" + src);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
  for (const { url } of shortcuts) assert.ok(pages.includes(url.split("#")[0]));
  // Un vieux service worker gardé en cache continuerait de servir d'anciens styles.
  assert.equal((await get("/sw.js")).headers.get("cache-control"), "no-cache");
  assert.ok(!pages.includes("/hors-ligne/"));
}
// En-têtes de sécurité : ceux de toutes les réponses, puis ceux des pages.
for (const path of ["/", "/bilan-2026/", "/app.js", "/absente/"]) {
  const { headers } = await get(path);
  assert.equal(headers.get("x-content-type-options"), "nosniff", path);
  assert.equal(headers.get("referrer-policy"), "no-referrer", path);
  const page = path.endsWith("/") && path !== "/absente/",
    policy = headers.get("content-security-policy");
  assert.equal(headers.get("x-frame-options"), page ? "DENY" : null, path);
  assert.equal(!!policy, page, path);
  if (page) {
    assert.match(policy, /default-src 'none'.*frame-ancestors 'none'/);
    assert.doesNotMatch(policy, /https?:|\*|script-src[^;]*unsafe/);
  }
}
// Un script ou un style reste un an en cache à l'adresse qui porte son empreinte, et seulement à celle-là.
const versioned = new Set();
for (const file of ["/index.html", "/bilan-2026/index.html", "/app.js"])
  for (const [, address] of fs
    .readFileSync("dist" + file, "utf8")
    .matchAll(/"(\/[\w-]+\.(?:css|js)[^"]*)"/g))
    versioned.add(address);
assert.equal(versioned.size, 13);
for (const file of fs.readdirSync("dist").filter((f) => f.endsWith(".js")))
  assert.doesNotMatch(fs.readFileSync("dist/" + file, "utf8"), /"\.\//, file);
for (const address of versioned) {
  const age = async (path) => (await get(path)).headers.get("cache-control");
  assert.match(await age(address), /max-age=31536000, immutable/, address);
  assert.equal(await age(address.slice(0, -1) + "~"), "no-cache");
  assert.equal(await age(address.split("?")[0]), "no-cache");
}
// La liste allégée de l'accueil et des statistiques donne le même affichage que les fiches complètes.
const data = (name) =>
    JSON.parse(fs.readFileSync("dist/data/" + name + ".json")),
  light = data("registre");
assert.deepEqual(
  light.map((x) => row(x)),
  rows.map((x) => row(x)),
);
// Chaque organisme décrit a son pictogramme, et seul le navigateur, qui connaît le jour, écrit « Nouvelle ».
for (const [key, name] of [
  ["cac40", "Carrefour"],
  ["milliard", "Carrefour"],
  ["public", "La Poste (élection du timbre)"],
])
  assert.ok(row(rows.find((x) => x.name === name)).includes(`#i-${key}"`), key);
{
  const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "Europe/Paris",
    }),
    x = { ...rows[0], date: today };
  assert.ok(row(x, true).includes("Nouvelle"));
  assert.ok(!row(x).includes("Nouvelle"));
  assert.ok(!row({ ...x, date: "2026-01-01" }, true).includes("Nouvelle"));
}
assert.deepEqual(
  light.map((x) => x.also),
  rows.map((x) => x.also),
);
assert.equal(cover(light), cover(rows));
assert.equal(
  charts(data("cnil"), data("cnil-stats"), light),
  charts(data("cnil"), data("cnil-stats"), rows),
);
const font = await get("/RegistroSans-2.woff2", { "Accept-Encoding": "br" });
assert.equal(font.headers.get("content-encoding"), null);
assert.match(font.headers.get("cache-control"), /max-age=2592000/);
assert.equal(
  (await get("/app.js", { "Accept-Encoding": "br;q=0, gzip" })).headers.get(
    "content-encoding",
  ),
  "gzip",
);
const national = Object.keys(JSON.parse(fs.readFileSync("data/cnil.json")));
const months = national.filter(
  (k) => k.slice(0, 4) > national.at(-1).slice(0, 4) - 5,
).length;
const errors = [];
// Textes dont le contraste avec leur fond passe sous le seuil AA (4,5, ou 3 pour les grands titres).
const faint = () => {
  // « rgb(14, 21, 48) », ou « color(srgb 0.05 0.08 0.19) » pour un color-mix().
  const parse = (c) =>
      c
        .match(/[\d.]+/g)
        .map((n, i) => (c.startsWith("color(") && i < 3 ? n * 255 : +n)),
    light = (c) =>
      c
        .slice(0, 3)
        .map((v) => v / 255)
        .map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92))
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0),
    found = new Set(),
    walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement,
      style = getComputedStyle(el);
    if (!walker.currentNode.data.trim() || !el.getClientRects().length)
      continue;
    let box = el,
      back;
    while (
      box &&
      (back = parse(getComputedStyle(box).backgroundColor))[3] === 0
    )
      box = box.parentElement;
    const [a, b] = [
        light(parse(el instanceof SVGElement ? style.fill : style.color)),
        light(back),
      ].sort((x, y) => y - x),
      size = parseFloat(style.fontSize),
      ratio = (a + 0.05) / (b + 0.05);
    if (
      ratio <
      (size >= 24 || (size >= 18.6 && style.fontWeight >= 700) ? 3 : 4.5)
    )
      found.add(
        `${ratio.toFixed(1)} ${style.color} ${el.className?.baseVal ?? el.className} « ${walker.currentNode.data.trim().slice(0, 30)} »`,
      );
  }
  return [...found];
};
const browser = await chromium.launch({ channel: "chrome" });
// Sur chaque page ouverte plus bas, un blocage par la politique de sécurité est une erreur.
const blocked = (m) => m.text().includes("Content Security Policy"),
  newPage = browser.newPage.bind(browser);
browser.newPage = async (options) => {
  const p = await newPage(options);
  p.on("console", (m) => blocked(m) && errors.push(m.text()));
  return p;
};
try {
  // Un script ajouté dans la page ou venu d'un autre site ne s'exécute pas.
  {
    const p = await newPage();
    await p.goto("http://127.0.0.1:4321");
    const refusals = await p.evaluate(async () => {
      const seen = [];
      document.addEventListener("securitypolicyviolation", (e) =>
        seen.push(e.effectiveDirective),
      );
      const add = (tag, values) =>
        document.body.append(
          Object.assign(document.createElement(tag), values),
        );
      add("script", { textContent: "window.intrus = 1" });
      add("script", { src: "https://exemple.invalid/x.js" });
      add("img", { src: "https://exemple.invalid/x.png" });
      document.body.insertAdjacentHTML("beforeend", '<b onclick="intrus=1">x');
      document.body.lastElementChild.click();
      await new Promise((resolve) => setTimeout(resolve, 200));
      return [window.intrus, seen.sort()];
    });
    assert.deepEqual(refusals, [
      undefined,
      ["img-src", "script-src-attr", "script-src-elem", "script-src-elem"],
    ]);
    await p.close();
  }
  // Un fichier de la CNIL qui n'arrive pas ne doit pas effacer les chiffres déjà dans la page.
  for (const file of ["cnil", "cnil-stats"]) {
    const p = await browser.newPage();
    p.on("pageerror", (error) => errors.push(error));
    await p.route(`**/data/${file}.json`, (route) => route.abort());
    await p.goto("http://127.0.0.1:4321");
    await p.waitForSelector(".tabs");
    assert.equal(await p.locator("#contexte").count(), 1, file);
    assert.equal(await p.locator(".claves dd").count(), 4, file);
    await p.close();
  }
  // Sans connexion, chaque adresse affiche la page prévue, avec ses styles, et le lien y retourne.
  {
    const p = await browser.newPage(),
      context = p.context();
    p.on("pageerror", (error) => errors.push(error));
    await p.goto("http://127.0.0.1:4321");
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    // Rien d'autre n'est gardé : ni fiche, ni donnée.
    const kept = await p.evaluate(async () =>
      (
        await Promise.all(
          (await caches.keys()).map(async (key) =>
            (await caches.open(key)).keys(),
          ),
        )
      )
        .flat()
        .map((r) => new URL(r.url).pathname)
        .sort(),
    );
    assert.deepEqual(kept, [
      ...["/RegistroSans-2.woff2", "/RegistroSerif-2.woff2"],
      ...["/editorial.css", "/hors-ligne/", "/style.css", "/theme.js"],
    ]);
    await context.setOffline(true);
    for (const path of ["/statistiques/", "/"]) {
      await p.goto("http://127.0.0.1:4321" + path);
      assert.equal(await p.textContent("h1"), "Connexion impossible", path);
      assert.ok(await p.evaluate(() => document.fonts.check("16px Source")));
      assert.ok(await p.locator('html[data-theme="light"]').count());
    }
    await context.setOffline(false);
    await p.click("text=Réessayer");
    await p.waitForSelector(".tabs");
    // Le bouton n'apparaît que si le navigateur propose l'installation, et n'ouvre sa fenêtre qu'une fois.
    const install = p.locator("#installer");
    assert.equal(await install.isVisible(), false);
    await p.evaluate(() => {
      window.asked = 0;
      dispatchEvent(
        Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
          prompt: async () => window.asked++,
        }),
      );
    });
    await install.click();
    assert.equal(await p.evaluate(() => window.asked), 1);
    assert.equal(await install.isVisible(), false);
    await context.close();
    // Sur iPhone, il explique comment faire. Dans l'application installée, il disparaît.
    for (const standalone of [false, true]) {
      const phone = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      await phone.addInitScript((value) => {
        Object.defineProperty(navigator, "standalone", { value });
        Object.defineProperty(navigator, "maxTouchPoints", { value: 5 });
      }, standalone);
      await phone.goto("http://127.0.0.1:4321/methode/");
      await phone.click("#ouvrir");
      await phone.waitForLoadState("networkidle");
      assert.equal(await phone.locator("#installer").isVisible(), !standalone);
      if (!standalone) {
        await phone.click("#installer");
        assert.ok(await phone.locator("#installer-aide").isVisible());
      }
      await phone.close();
    }
    console.log("application OK");
  }
  for (const width of [1366, 390]) {
    let p = await browser.newPage({ viewport: { width, height: 900 } });
    p.setDefaultTimeout(4000);
    p.on("pageerror", (error) => errors.push(error));
    await p.goto("http://127.0.0.1:4321");
    await p.waitForSelector(".tabs");
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: "/tmp/mes" + width + ".png" });
    const fit = async () =>
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await fit();
    // Le menu : une colonne sur grand écran, un tiroir sur mobile, qui se ferme quand un lien est choisi.
    const drawer = p.locator("#menu:popover-open"),
      menu = async (selector) => {
        if (width < 1180) await p.click("#ouvrir");
        await p.click(selector);
        await drawer.waitFor({ state: "detached" });
      };
    assert.equal(await p.locator("#menu nav").isVisible(), width >= 1180);
    assert.equal(await p.locator("#ouvrir").isVisible(), width < 1180);
    if (width < 1180) {
      await p.click("#ouvrir");
      await fit();
      await p.click("#fermer");
      await drawer.waitFor({ state: "detached" });
    }
    assert.equal(await p.locator(".stories a").count(), 4);
    assert.equal(
      await p.locator(".cover h1").textContent(),
      "Données exposées",
    );
    assert.equal(await p.locator(".stories .risk").count(), 4);
    // Le haut de la page vient du build : app.js le garde, sinon ses animations repartiraient.
    assert.equal(await p.locator("main.calme").count(), 0);
    // Un titre de colonne trie la liste, puis inverse l'ordre, sans perdre le focus.
    const sortBy = async (key) => {
        await p.click(`[data-tri="${key}"]`);
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.tri),
          key,
        );
        assert.equal(await p.locator('.tri[aria-pressed="true"]').count(), 1);
      },
      cells = (selector) => p.locator(selector).allTextContents(),
      levelsShown = async () =>
        (await cells("a.row .risk")).map((name) => levels.indexOf(name)),
      names = rows
        .map((r) => r.name)
        .sort((a, b) => a.localeCompare(b, "fr"))
        .map((name) => name.trim());
    assert.equal((await cells("a.row time"))[0], date(rows[0].date));
    await sortBy("date");
    assert.equal((await cells("a.row time"))[0], date(rows.at(-1).date));
    await sortBy("risque");
    assert.deepEqual(await levelsShown(), Array(12).fill(3));
    await sortBy("risque");
    assert.ok((await levelsShown()).every((n) => n < 1));
    await sortBy("nom");
    assert.ok((await cells("a.row .nom"))[0].startsWith(names[0]));
    await sortBy("nom");
    assert.ok((await cells("a.row .nom"))[0].startsWith(names.at(-1)));
    await sortBy("date");
    await fit();
    // Entreprises, puis institutions : une ligne par organisme, qui mène à sa fiche ou s'ouvre sur elles.
    const lists = split(rows),
      line = ".orgs > ul > li",
      arrive = (name) =>
        p.waitForSelector(
          `#liste:has(#haut) .tabs [aria-current]:has-text("${name}")`,
        ),
      tab = async (name) => {
        await p.click(`.tabs a:has-text("${name}")`);
        await arrive(name);
      };
    for (const [id, name] of [
      ["entreprises", "Entreprises"],
      ["institutions", "Institutions"],
    ]) {
      await tab(name);
      await fit();
      assert.equal(await p.locator(line).count(), lists[id].length, id);
      assert.deepEqual(await cells(".tabs [aria-current] small"), [
        String(total(lists[id])),
      ]);
      assert.equal(
        (await p.textContent("header nav [aria-current]")).trim(),
        name,
      );
      await sortBy("nombre");
      const totals = (
        await cells(
          `${line} > a > strong + span, ${line} summary > strong + span`,
        )
      ).map((text) => parseInt(text));
      assert.equal(totals.length, lists[id].length);
      assert.ok(totals[0] > 1, id);
      assert.deepEqual(
        totals,
        totals.toSorted((a, b) => b - a),
      );
      await p.click(".org summary");
      assert.ok((await p.locator(".org a.row:visible").count()) >= totals[0]);
      await fit();
    }
    // La recherche et les filtres suivent d'un onglet à l'autre, et le compte des trois listes avec eux.
    const counts = async () => (await cells(".tabs small")).map(Number),
      shownLines = () => p.locator(line).count();
    await p.fill(".tools input", "iban");
    const found = await counts();
    assert.ok(found[0] > found[1] && found[1] > found[2] && found[2] > 0);
    assert.equal(await shownLines(), found[2]);
    await tab("Entreprises");
    assert.equal(await p.inputValue(".tools input"), "iban");
    assert.deepEqual(await counts(), found);
    assert.equal(await shownLines(), found[1]);
    await p.click("#filters");
    await p.check("#plusieurs");
    assert.equal(await shownLines(), await p.locator(".org").count());
    assert.ok((await counts())[1] < found[1]);
    await p.click("#reset");
    assert.deepEqual(await counts(), found);
    // Une institution cherchée parmi les entreprises : la phrase mène à l'autre liste.
    await p.fill(".tools input", "cadastre.gouv.fr");
    assert.equal(await shownLines(), 0);
    await p.click("#results p a");
    await arrive("Institutions");
    assert.equal(await shownLines(), 1);
    // Plus bas dans une longue liste, un bouton ramène en haut de la page.
    await p.fill(".tools input", "");
    const up = p.locator("#haut");
    assert.equal(await up.isVisible(), false);
    await p.evaluate(() => scrollTo(0, 4000));
    await up.click();
    await up.waitFor({ state: "hidden" });
    assert.equal(await p.evaluate(() => scrollY), 0);
    await tab("Fuites");
    assert.equal(await p.locator("a.row").count(), 12);
    // Un raccourci d'une seule touche gênerait la commande vocale : « / » ne fait rien.
    await p.keyboard.press("/");
    assert.equal(await p.locator(".tools input:focus").count(), 0);
    // Le nombre de résultats est annoncé après la saisie. La suite de la liste prend le focus.
    const said = (text) =>
      p.waitForFunction(
        (text) => document.querySelector("#annonce").textContent === text,
        text,
      );
    await p.fill(".tools input", "introuvable");
    await said("Aucun résultat");
    await p.fill(".tools input", "");
    await said(`${rows.length} résultats`);
    await p.click("#more");
    assert.equal(
      await p.evaluate(() =>
        [...document.querySelectorAll("a.row")].indexOf(document.activeElement),
      ),
      12,
    );
    // Le nom d'un prestataire donne sa fiche et celles dont le titre le cite.
    // Le nom d'un client donne la fiche du prestataire, en plus des siennes.
    for (const [mot, attendue] of [
      ["yotpo", "yotpo-2026"],
      ["macif", "almerys-2026"],
      ["patagonia", "yotpo-2026"],
    ]) {
      await p.fill("input", mot);
      // Les fiches de l'échantillon local n'ont pas de titre.
      const trouvees = rows.filter(
        (r) =>
          r.title &&
          [r.name, r.title, ...(r.also || [])].some((n) =>
            n.toLowerCase().includes(mot),
          ),
      );
      assert.ok(trouvees.some((r) => r.id === attendue));
      assert.deepEqual(
        (await p.locator("a.row .titre").allTextContents()).sort(),
        trouvees.map((r) => r.title).sort(),
      );
    }
    await p.fill("input", "free iban");
    await p.click('a[href*="free-free-mobile"]');
    await p.waitForSelector(".fiche .sensible svg");
    await fit();
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await p.click("[data-copy]");
    await said("Courrier copié");
    assert.equal(
      await p.locator("[data-copy]:focus").textContent(),
      "✓ Courrier copié",
    );
    assert.match(
      await p.evaluate(() => navigator.clipboard.readText()),
      /article 15 du règlement[^]*rendu public (le|en) .* 2024/,
    );
    await p.click(".courrier summary");
    await fit();
    await p.click("[data-add]");
    await menu('nav a[href="/#suivi"]');
    await p.waitForSelector("#choose + .chips", { state: "attached" });
    await p.reload();
    await p.waitForSelector("#choose + .chips", { state: "attached" });
    assert.equal(await p.locator("a.row").count(), 1);
    assert.match(await p.title(), /^Mes services — /);
    await fit();
    // Choisir un service change la liste sans déplacer le focus, tout effacer le ramène au choix.
    await p.click("main summary");
    await p.fill("#choose", "yotpo (avis");
    await said("1 service");
    await p.click(".chips li:not([hidden]) button");
    await said("2 résultats");
    assert.equal(
      await p.locator('.chips [aria-pressed="true"]:focus').count(),
      1,
    );
    await p.click('[data-add="*"]');
    await p.waitForSelector("a.row", { state: "detached" });
    assert.equal(await p.locator("summary:focus").count(), 1);
    await menu('nav a[href="/#registre"]');
    await p.waitForFunction(() => !document.title.includes("Mes services"));
    await p.click("#filters");
    assert.ok(
      (await p.locator("#risque").boundingBox()).width > 120,
      "filtres",
    );
    await p.selectOption("#risque", "3");
    assert.equal(await p.locator("a.row:not(:has(.r3))").count(), 0);
    await p.selectOption("#annee", "2025");
    assert.ok((await cells("a.row time")).every((t) => t.endsWith("2025")));
    await p.click("#reset");
    assert.equal(await p.inputValue("#risque"), "");
    assert.equal(await p.locator("#filters.actif").count(), 0);
    await fit();
    await p.click("#more");
    await menu('nav a[href="/statistiques/"]');
    await p.waitForSelector("main > h1 + .cifras progress");
    await fit();
    assert.equal(await p.locator(".claves dd").count(), 4);
    assert.equal(await p.locator(".columns rect[data-m]").count(), months);
    // Le tableau sous le graphique donne autant de nombres qu'il y a de barres.
    await p.click(".chiffres summary");
    assert.equal(
      (await cells(".chiffres td")).filter((text) => text !== "–").length,
      months,
    );
    await fit();
    assert.equal(await p.locator(".cifras:not(.registre) .barras").count(), 4);
    assert.equal(await p.locator(".registre .barras").count(), 2);
    await p.screenshot({ path: "/tmp/mfstats" + width + ".png" });
    await menu('nav a[href="/failles/"]');
    await p.waitForSelector(".logiciels");
    await fit();
    await menu('nav a[href="/sanctions/"]');
    await p.waitForSelector("#results .fine");
    await fit();
    await menu('nav a[href="/guides/"]');
    await p.click('.guides a[href="/guides/iban/"]');
    await p.waitForSelector('nav [aria-current][href="/guides/"]', {
      state: "attached",
    });
    assert.equal(await p.locator("nav [aria-current]").count(), 1);
    await fit();
    // Connecter votre IA : chaque bouton copie le texte de son cadre, et l'adresse est celle du serveur MCP.
    await menu('nav a[href="/connecter/"]');
    await p.waitForSelector(".connecter");
    await fit();
    await p.click(".adresse [data-copy] >> nth=0");
    await said("Copié");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      new URL("/mcp", await p.locator('[rel="canonical"]').getAttribute("href"))
        .href,
    );
    await p.click(".programme >> nth=0");
    await p.click(".programme[open] [data-copy]");
    await p.waitForFunction(async () =>
      (await navigator.clipboard.readText()).startsWith("claude mcp add "),
    );
    await fit();
    await menu('nav a[href="/methode/"]');
    await p.waitForSelector("article");
    // Bilan : un trait par fiche de l'année, et les mêmes totaux dans la légende.
    await p.goto("http://127.0.0.1:4321/");
    await p.click(".cover .annee");
    await p.waitForSelector("#scenes");
    const year = rows.filter(
        (r) => r.published && r.date.startsWith("2026") && confirmed(r),
      ),
      count = (s) => p.locator(s).count(),
      shown = () => p.locator("#scenes > section:visible").getAttribute("id");
    assert.equal(await count("defs path"), year.length);
    assert.equal(
      (await p.locator(".niveaux b").allTextContents())
        .map((n) => Number(n.replace(/\D/g, "")))
        .reduce((a, b) => a + b),
      year.length,
    );
    // Les scènes se suivent une à une, puis la dernière ramène au début.
    const scenes = await p
      .locator(".progres a")
      .evaluateAll((links) => links.map((a) => a.hash.slice(1)));
    assert.equal(scenes.length, 17);
    for (const id of scenes) {
      assert.equal(await shown(), id);
      await fit();
      await p.click("#suivante");
    }
    assert.equal(await shown(), scenes[0]);
    assert.equal(new URL(p.url()).hash, "");
    await p.keyboard.press("End");
    await p.waitForSelector('#telecharger[href^="blob:"][download$=".png"]');
    // « Aller au contenu » reste sur la scène affichée.
    await p.focus(".passer");
    await p.keyboard.press("Enter");
    assert.equal(await shown(), scenes.at(-1));
    assert.equal(
      await p.evaluate(() => document.activeElement.id),
      scenes.at(-1),
    );
    await p.click('.progres [href="#risque"]');
    await p.click('button[data-niveau="3"]');
    assert.equal(await count("use.pale"), 3);
    // Chaque repère des lignes du temps reste dans son cadre, et les mois sont alignés avec leurs traits.
    for (const id of ["deux-fois", "metabase"]) {
      await p.goto(`http://127.0.0.1:4321/bilan-2026/?v=${id}#${id}`);
      const gaps = await p.locator(`#${id}`).evaluate((scene) => {
        const left = (s) =>
            [...scene.querySelectorAll(s)].map(
              (el) => el.getBoundingClientRect().left,
            ),
          months = left("li:first-child s"),
          { left: start, right: end } = scene
            .querySelector(".ligne")
            .getBoundingClientRect();
        return {
          labels: left(".reperes span").map((x, i) => Math.abs(x - months[i])),
          out: [...scene.querySelectorAll(".ligne > *")].filter((el) => {
            const box = el.getBoundingClientRect();
            return box.left < start - 9 || box.right > end + 9;
          }).length,
        };
      });
      assert.ok(gaps.labels.length > 3);
      assert.ok(Math.max(...gaps.labels) < 1, id + " : mois décalés");
      assert.equal(gaps.out, 0, id);
    }
    // Chaque prestataire montre ses clients, et leur nombre dans le titre.
    await p.goto("http://127.0.0.1:4321/bilan-2026/#prestataires");
    for (const b of await p.locator("[data-clients]").all()) {
      await b.click();
      assert.equal(
        await count(".orbite:visible li"),
        Number(await p.textContent("#clients")),
      );
    }
    // Chaque donnée montre ses gestes, et les boutons ne bougent pas.
    await p.goto("http://127.0.0.1:4321/bilan-2026/#gestes");
    const place = () =>
      p.locator("#gestes .choix").evaluate((el) => el.offsetTop);
    const top = await place();
    for (const b of await p.locator("#gestes .choix button").all()) {
      await b.click();
      assert.equal(await count(".consignes:visible"), 1);
      assert.ok((await count(".consignes:visible li")) > 2);
      assert.equal(await place(), top);
      await fit();
    }
    // Les bloqueurs de bandeaux cookies masquent les éléments qui portent ces noms.
    for (const name of ["cnil", "cookie", "consent", "rgpd", "gdpr"])
      assert.equal(
        await count(`[id*="${name}" i], [class*="${name}" i]`),
        0,
        name,
      );
    // Une ancre ouvre une fenêtre, et un lien du sommaire la ferme sur sa scène.
    await p.goto("http://127.0.0.1:4321/bilan-2026/#lire");
    await p.waitForSelector("#sommaire[open]");
    await fit();
    await p.click('#sommaire [href="#par-mois"]');
    assert.equal(await count("dialog[open]"), 0);
    assert.equal(await shown(), "par-mois");
    await p.goto("http://127.0.0.1:4321/#stats");
    await p.waitForURL("**/statistiques/");
    // Le logo passe de la liste à la fiche, puis revient dans la liste.
    const q = await browser.newPage({ viewport: { width, height: 900 } }),
      travels = async () => {
        await q.waitForFunction(() => window.parts);
        return (await q.evaluate(() => window.parts)).includes("logo");
      };
    q.on("pageerror", (error) => errors.push(error));
    await q.addInitScript(() =>
      addEventListener("pagereveal", (e) => {
        window.parts = "";
        e.viewTransition?.ready.then(
          () =>
            (window.parts = document
              .getAnimations()
              .map((a) => a.effect.pseudoElement)
              .join()),
        );
      }),
    );
    await q.goto("http://127.0.0.1:4321/");
    await q.waitForSelector(".tabs");
    await q.click("a.row >> nth=3");
    await q.waitForSelector(".fiche");
    assert.ok(await travels(), "logo vers la fiche");
    await q.goBack();
    await q.waitForSelector(".tabs");
    assert.ok(await travels(), "logo vers la liste");
    await q.close();
    assert.deepEqual(errors, []);
    console.log(width, "OK");
  }
  // Mesure d'audience : la page sans recherche ni ancre, et rien après un refus ou un signal du navigateur.
  const visitor = async (script) => {
    const p = await (await browser.newContext()).newPage(),
      sent = [];
    if (script) await p.addInitScript(script);
    p.on("request", (r) => r.url().endsWith("/visite") && sent.push(r));
    const open = async (path, referer) => {
      sent.length = 0;
      await p.goto("about:blank");
      await p.goto("http://127.0.0.1:4321" + path, {
        referer,
        waitUntil: "networkidle",
      });
      return sent.map((r) => r.postData());
    };
    return { p, sent, open };
  };
  const { p: q, sent, open } = await visitor();
  assert.deepEqual(
    await open("/contact/?fiche=/fuites/x/#y", "https://exemple.fr/a?q=b"),
    ["page=%2Fcontact%2F&source=https%3A%2F%2Fexemple.fr"],
  );
  assert.equal((await sent[0].allHeaders()).origin, "http://127.0.0.1:4321");
  assert.equal(await (await sent[0].response()).status(), 204);
  assert.deepEqual(await open("/#suivi"), ["page=%2F&source="]);
  // Une page récupérée au survol de son lien ne compte pas comme une visite.
  await q.hover('nav a[href="/guides/"]');
  await q.waitForTimeout(600);
  assert.equal(sent.length, 1);
  await open("/mentions-legales/");
  await q.click("text=Refuser la mesure d’audience");
  assert.deepEqual(await open("/"), []);
  assert.deepEqual(await open("/mentions-legales/"), []);
  await q.click("text=Mesure refusée");
  assert.equal((await open("/")).length, 1);
  const quiet = await visitor(() =>
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
  );
  assert.deepEqual(await quiet.open("/mentions-legales/"), []);
  assert.ok(await quiet.p.locator("[data-visites]").isDisabled());
  console.log("visites OK");
  for (const colorScheme of ["light", "dark"]) {
    // Les scènes du bilan gardent leurs couleurs dans les deux thèmes, comme leurs fenêtres.
    const film = await browser.newPage({
      colorScheme,
      reducedMotion: "reduce",
    });
    for (const id of [
      ...["couverture", "millions", "secteurs", "risque", "donnees"],
      ...["entrees", "prestataires", "delais", "deux-fois", "par-mois"],
      ...["origines", "sanctions"],
      ...["rythme", "exploitees", "metabase", "gestes", "vos-donnees"],
      ...["sommaire", "toutes", "tous-secteurs"],
      ...["fiches-entrees", "lire-delais"],
      ...["fiches-deux-fois", "fiches-metabase"],
    ]) {
      await film.goto("about:blank");
      await film.goto("http://127.0.0.1:4321/bilan-2026/#" + id);
      await film.waitForSelector("#" + id);
      assert.deepEqual(await film.evaluate(faint), [], colorScheme + " " + id);
    }
    await film.close();
    const p = await browser.newPage({ colorScheme });
    for (const path of [
      "/",
      "/entreprises/",
      "/institutions/",
      "/statistiques/",
      "/sanctions/",
      "/failles/",
      "/methode/",
      "/guides/",
      "/guides/iban/",
      "/mentions-legales/",
      "/presse/",
      "/contact/",
      "/connecter/",
      "/fuites/",
      "/hors-ligne/",
      "/fuites/" + slug(rows.find((r) => r.id === "alwaysdata-2026")) + "/",
      ...rows
        .filter((r) => r.recheck)
        .slice(0, 1)
        .map((r) => "/fuites/" + slug(r) + "/"),
    ]) {
      await p.goto("http://127.0.0.1:4321" + path, {
        waitUntil: "networkidle",
      });
      assert.deepEqual(await p.evaluate(faint), [], colorScheme + " " + path);
    }
    // Tout le menu tient dans la fenêtre d'un ordinateur portable, bouton « Installer l'app » compris.
    await p.setViewportSize({ width: 1280, height: 800 });
    assert.ok(
      await p.evaluate(() => {
        const install = document.querySelector("#installer"),
          header = document.querySelector("header");
        install.hidden = false;
        const fits = header.scrollHeight <= header.clientHeight;
        install.hidden = true;
        return fits;
      }),
      "menu à 1280 × 800",
    );
    await p.setViewportSize({ width: 1280, height: 720 });
    // Le bouton prend l'autre thème, sur toutes les pages, puis rend la main à l'appareil.
    const theme = () =>
        p.evaluate(() => ({
          fond: getComputedStyle(document.body).backgroundColor,
          empreinte: getComputedStyle(document.querySelector(".brand svg"))
            .stroke,
          champs: getComputedStyle(document.documentElement).colorScheme,
          barre: document.querySelector('[name="theme-color"]').content,
          bouton: document.querySelector("#theme").ariaChecked,
          choix: localStorage.getItem("donneesexposees.theme"),
        })),
      looks = {
        light: {
          fond: "rgb(255, 255, 255)",
          empreinte: "rgb(23, 60, 166)",
          champs: "light",
          barre: "#ffffff",
          bouton: "false",
        },
        dark: {
          fond: "rgb(17, 17, 19)",
          empreinte: "rgb(124, 150, 255)",
          champs: "dark",
          barre: "#111113",
          bouton: "true",
        },
      },
      other = colorScheme === "dark" ? "light" : "dark";
    assert.deepEqual(await theme(), { ...looks[colorScheme], choix: null });
    await p.click("#theme");
    assert.deepEqual(await theme(), { ...looks[other], choix: other });
    for (const path of ["/", "/statistiques/", "/contact/"]) {
      await p.goto("http://127.0.0.1:4321" + path, {
        waitUntil: "networkidle",
      });
      assert.deepEqual(await theme(), { ...looks[other], choix: other });
      assert.deepEqual(await p.evaluate(faint), [], "choix " + other + path);
    }
    await p.emulateMedia({ media: "print" });
    assert.equal((await theme()).fond, looks.light.fond, "impression choisie");
    await p.emulateMedia({ media: "screen" });
    await p.click("#theme");
    assert.deepEqual(await theme(), { ...looks[colorScheme], choix: null });
    await p.emulateMedia({ colorScheme: other });
    await p.waitForSelector(`[data-theme="${other}"]`);
    assert.deepEqual(await theme(), { ...looks[other], choix: null });
    await p.emulateMedia({ colorScheme });
    await p.waitForSelector(`[data-theme="${colorScheme}"]`);
    await p.emulateMedia({ media: "print" });
    assert.equal(
      await p.evaluate(() => getComputedStyle(document.body).backgroundColor),
      "rgb(255, 255, 255)",
      "impression " + colorScheme,
    );
    assert.deepEqual(errors, []);
    console.log(colorScheme, "OK");
  }
  // Sans JavaScript, le site suit l'appareil et n'affiche pas le bouton.
  const plain = await browser.newPage({
    colorScheme: "dark",
    javaScriptEnabled: false,
    viewport: { width: 320, height: 700 },
  });
  await plain.goto("http://127.0.0.1:4321/methode/");
  assert.equal(await plain.locator("#theme").isVisible(), false);
  assert.equal(
    await plain
      .locator("body")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(17, 17, 19)",
  );
  // Rien ne trie : les titres des colonnes ne sont pas des boutons, et disparaissent sur mobile.
  await plain.goto("http://127.0.0.1:4321/");
  assert.equal(await plain.locator(".head button, .head:visible").count(), 0);
  assert.equal(await plain.locator("a.row:visible").count(), 12);
  assert.ok(
    await plain.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await plain.goto("http://127.0.0.1:4321/failles/");
  await plain.click(".chiffres summary");
  assert.ok(
    await plain.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  // Les adresses à copier se lisent et se sélectionnent, sans bouton.
  await plain.goto("http://127.0.0.1:4321/connecter/");
  assert.equal(await plain.locator(".adresse pre:visible").count(), 3);
  assert.equal(await plain.locator("[data-copy]:visible").count(), 0);
  assert.deepEqual(await plain.evaluate(faint), []);
  assert.ok(
    await plain.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  // Les deux listes d'organismes sont complètes, et leurs onglets mènent de l'une à l'autre.
  for (const id of ["entreprises", "institutions"]) {
    await plain.goto("http://127.0.0.1:4321/" + id + "/");
    assert.equal(
      await plain.locator(".orgs > ul > li").count(),
      split(rows)[id].length,
    );
    assert.equal(await plain.locator(".tabs a[href]").count(), 2);
    assert.ok(
      await plain.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  // Le bilan se lit alors de haut en bas, avec le texte de ses fenêtres.
  await plain.goto("http://127.0.0.1:4321/bilan-2026/");
  assert.equal(await plain.locator("#scenes > section:visible").count(), 17);
  assert.equal(await plain.locator("dialog .corps:visible").count(), 7);
  assert.equal(await plain.locator(".orbite:visible").count(), 5);
  assert.equal(await plain.locator(".consignes:visible").count(), 7);
  assert.equal(await plain.locator("#commandes").isVisible(), false);
  assert.deepEqual(await plain.evaluate(faint), []);
  assert.ok(
    await plain.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
} finally {
  await browser.close();
}
