// La page des failles, sur un serveur à part et un dossier de données temporaire. Demande un site généré.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { flaws } from "./failles.js";

const dir = fs.mkdtempSync(join(os.tmpdir(), "failles-")),
  built = JSON.parse(fs.readFileSync("data/failles.json")),
  software = JSON.parse(fs.readFileSync("data/logiciels.json")),
  all = (text, pattern) =>
    [...text.matchAll(pattern)].map(([, found]) => found),
  origin = "http://127.0.0.1:4397",
  get = async (path) => (await fetch(origin + path)).text();

// Une tuile par logiciel, de la plus haute à la plus basse, et un logo pour chaque ligne de la liste.
{
  const { content } = flaws(built),
    logos = all(content, /<path id="(l-\w+)"/g),
    totals = all(content, /<\/h3><strong>(.*?)<\/strong>/g).map((n) =>
      Number(n.replace(/\D/g, "")),
    );
  assert.deepEqual(
    logos.toSorted(),
    Object.keys(software)
      .map((id) => "l-" + id)
      .toSorted(),
  );
  assert.deepEqual(
    totals,
    totals.toSorted((a, b) => b - a),
  );
  const used = all(content, /<use href="#(.*?)"/g);
  assert.equal(used.length, 8);
  assert.ok(used.every((id) => logos.includes(id)));
  assert.equal(
    all(content, /euvd\.enisa\.europa\.eu\/vulnerability\/(CVE-\d{4}-\d+)"/g)
      .length,
    8,
  );
}
// Le titre et l'écart avec l'année précédente suivent les nombres.
for (const [avant, title, change] of [
  [50, "On découvre de plus en plus", "×2"],
  [80, "On découvre de plus en plus", "+25\u00a0%"],
  [125, "Les failles de sécurité publiées", "−20\u00a0%"],
]) {
  const { content } = flaws({ ...built, total: 100, avant });
  assert.match(content, new RegExp("<h1>" + title));
  assert.ok(content.includes(`<dd>${change}</dd>`), change);
}
// En janvier, l'année est au bord droit du graphique : son étiquette ne doit pas en sortir.
{
  const january = flaws({ ...built, mois: { ...built.mois, "2027-01": 10 } });
  assert.match(january.content, /class="year" x="100%" text-anchor="end"/);
}
// Le nom d'un produit vient de la base européenne : il ne doit pas pouvoir écrire dans la page.
{
  const [first, ...rest] = built.recentes,
    { content } = flaws({
      ...built,
      recentes: [{ ...first, cve: '"><b>', produit: "<script>" }, ...rest],
    });
  assert.doesNotMatch(content, /<script>|"><b>"/);
}

const server = spawn(process.execPath, ["scripts/server.js"], {
  env: { ...process.env, PORT: 4397, STATE_DIR: dir, SITE_URL: origin },
  stdio: ["ignore", "pipe", "ignore"],
});
try {
  await once(server.stdout, "data");
  const page = fs.readFileSync("dist/failles/index.html", "utf8"),
    file = join(dir, "failles.json"),
    around = (html) => html.replace(/<main[^]*<\/main>/, "");
  assert.equal(await get("/failles/"), page);

  // Le relevé de la collecte remplace le contenu de la page, et rien d'autre.
  const next = { ...built, jour: "2027-02-03", total: built.total + 7 };
  fs.writeFileSync(file, JSON.stringify(next));
  const fresh = await get("/failles/");
  assert.ok(fresh.includes("Données au 3 février 2027"));
  assert.ok(fresh.includes(flaws(next).content));
  assert.equal(around(fresh), around(page));
  assert.deepEqual(JSON.parse(await get("/data/failles.json")), next);

  // Fichier coupé, ou écrit avant l'ajout d'un logiciel : la page du build reste.
  const { linux, ...others } = built.logiciels;
  for (const text of ["{", JSON.stringify({ ...next, logiciels: others })]) {
    fs.writeFileSync(file, text);
    assert.equal(await get("/failles/"), page);
  }
  console.log("failles OK");
} finally {
  server.kill();
  fs.rmSync(dir, { recursive: true });
}
