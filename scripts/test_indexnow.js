// L'envoi des adresses à IndexNow, avec un faux moteur et un dossier temporaire. Demande un site généré.
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import { join } from "node:path";
import { announce, KEY, pages, schedule } from "./indexnow.js";

const dir = fs.mkdtempSync(join(os.tmpdir(), "indexnow-")),
  sitemap = join(dir, "sitemap.xml"),
  write = (list) =>
    fs.writeFileSync(
      sitemap,
      `<urlset>${list.map(([path, day]) => `<url><loc>https://exemple.fr${path}</loc>${day ? `<lastmod>${day}</lastmod>` : ""}</url>`).join("")}</urlset>`,
    ),
  received = [];
let status = 200;
const engine = http.createServer(async (req, res) => {
  let text = "";
  for await (const chunk of req) text += chunk;
  received.push(JSON.parse(text));
  res.writeHead(status).end();
});
await once(engine.listen(0, "127.0.0.1"), "listening");
const options = {
    dir,
    sitemap,
    endpoint: `http://127.0.0.1:${engine.address().port}/indexnow`,
  },
  sent = () => received.at(-1).urlList.map((url) => new URL(url).pathname);
try {
  // Le premier envoi donne tout, avec l'adresse de la clé.
  write([["/", "2026-12-28"], ["/a/", "2026-12-28"], ["/methode/"]]);
  assert.equal(await announce(options), 3);
  assert.deepEqual(received, [
    {
      host: "exemple.fr",
      key: KEY,
      keyLocation: `https://exemple.fr/${KEY}.txt`,
      urlList: [
        "https://exemple.fr/",
        "https://exemple.fr/a/",
        "https://exemple.fr/methode/",
      ],
    },
  ]);

  // Un redéploiement sans changement n'envoie rien.
  assert.equal(await announce(options), 0);
  assert.equal(received.length, 1);

  // Ensuite, seules partent les pages nouvelles ou modifiées. Un refus ne les fait pas oublier.
  write([
    ["/", "2026-12-29"],
    ["/a/", "2026-12-28"],
    ["/b/", "2026-12-29"],
    ["/methode/"],
  ]);
  status = 429;
  await assert.rejects(announce(options), /429/);
  status = 202;
  assert.equal(await announce(options), 2);
  assert.deepEqual(sent(), ["/", "/b/"]);
  assert.equal(await announce(options), 0);

  // Après un échec, un nouvel essai suit, et le nombre d'essais est limité.
  write([["/c/", "2026-12-30"]]);
  status = 500;
  const before = received.length,
    { error } = console;
  console.error = () => {};
  schedule(options, { wait: 1, tries: 3 });
  await new Promise((resolve) => setTimeout(resolve, 400));
  console.error = error;
  assert.equal(received.length, before + 3);

  // Le site publie la clé, et son plan se lit en entier.
  assert.equal(fs.readFileSync(`dist/${KEY}.txt`, "utf8"), KEY);
  const xml = fs.readFileSync("dist/sitemap.xml", "utf8");
  assert.equal(Object.keys(pages(xml)).length, xml.match(/<loc>/g).length);
  console.log("indexnow OK");
} finally {
  engine.close();
  fs.rmSync(dir, { recursive: true });
}
