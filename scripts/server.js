import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import { fill, prefill, purge, receive } from "./contact.js";
import { flaws, PATH as FLAWS } from "./failles.js";
import { schedule } from "./indexnow.js";
import { mcp, PATH as MCP } from "./mcp.js";
import { visit } from "./visites.js";
const {
  HOST = "127.0.0.1",
  PORT = "4321",
  STATE_DIR = ".veille",
  SITE_URL = "http://127.0.0.1:4321",
} = process.env;
const DAY = 86400;
const common = {
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  // Le navigateur n'utilisera que HTTPS pour ce domaine pendant un an, même si un lien dit « http ».
  ...(SITE_URL.startsWith("https:") && {
    "Strict-Transport-Security": "max-age=" + 365 * DAY,
  }),
};
// En plus, avec chaque page. Le navigateur refuse tout ce que cette liste ne permet pas : script écrit
// dans la page, ressource d'un autre site, affichage du site dans un cadre. Un nouveau service extérieur
// doit donc y être ajouté. Les attributs « style » restent permis : ils portent les nombres des dessins.
const shield = {
  "Content-Security-Policy": [
    "default-src 'none'",
    "script-src 'self' 'inline-speculation-rules'",
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Frame-Options": "DENY", // pour les navigateurs qui ignorent frame-ancestors
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy":
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
};
const clean = () => {
  try {
    purge(STATE_DIR);
  } catch (error) {
    console.error("messages.json", error);
  }
};
clean();
setInterval(clean, 3600000).unref();
async function contact(req, res) {
  const { status, values, error } = await receive(req, STATE_DIR);
  if (!error) {
    res.writeHead(303, { Location: "/contact/envoye/" });
    return res.end();
  }
  const html = fill(
    await readFile("dist/contact/index.html", "utf8"),
    values,
    error,
  );
  res.writeHead(status, {
    "Content-Type": types[".html"],
    "Cache-Control": "no-store",
    ...shield,
  });
  res.end(html);
}
/** La page des failles, avec le dernier relevé de la collecte. S'il manque ou se lit mal, celle du build. */
async function refreshed(html) {
  try {
    const file = await readFile(join(STATE_DIR, "failles.json"), "utf8"),
      { content } = flaws(JSON.parse(file));
    return html.replace(
      /(<main[^>]*>)[^]*(?=<\/main>)/,
      (_, tag) => tag + content,
    );
  } catch (error) {
    if (error.code !== "ENOENT") console.error("failles.json", error);
    return html;
  }
}
function collect() {
  // Une fois par jour, le relevé des failles prend cinq minutes, ou un quart d'heure si la base européenne refuse.
  execFile(
    "python3",
    ["scripts/collect.py"],
    { timeout: 1500000 },
    (error, stdout, stderr) => {
      console.log(stdout);
      if (error || stderr) console.error(error, stderr);
      setTimeout(collect, 3600000).unref();
    },
  );
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".xml": "application/xml",
  ".png": "image/png",
  ".csv": "text/csv; charset=utf-8",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};
// Les pages et les données sont revérifiées à chaque visite (réponse 304 sans contenu si elles n'ont pas
// changé). L'adresse des scripts et des styles contient l'empreinte de leur contenu (voir build.js) :
// ils restent un an en cache, mais seulement si l'empreinte demandée est bien celle du fichier envoyé.
// Pendant un déploiement, l'ancien conteneur ne fait donc pas garder un vieux fichier sous une adresse neuve.
// Les polices et les images restent en cache : renommer une police quand son contenu change.
const ages = { ".woff2": 30 * DAY, ".png": DAY, ".svg": DAY, ".ico": DAY };
// La qualité 5 prend moins de 2 ms sur le plus gros fichier, contre une centaine à la qualité maximale.
const pack = {
  br: (body) =>
    promisify(brotliCompress)(body, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
    }),
  gzip: promisify(gzip),
};
const packed = (req) => {
  const accepted = (req.headers["accept-encoding"] || "")
    .toLowerCase()
    .split(",")
    .filter((s) => !/;\s*q=0(\.0*)?\s*$/.test(s))
    .map((s) => s.split(";")[0].trim());
  return Object.keys(pack).find((name) => accepted.includes(name));
};
async function send(req, res, extension, body, version) {
  const text = ![".woff2", ".png"].includes(extension),
    encoding = text && packed(req),
    hash = createHash("sha1").update(body).digest("base64url"),
    etag = `W/"${hash}${encoding ? "-" + encoding : ""}"`,
    headers = {
      "Content-Type": types[extension] || "text/plain",
      "Cache-Control":
        version?.length === 10 && hash.startsWith(version)
          ? `public, max-age=${365 * DAY}, immutable`
          : ages[extension]
            ? "public, max-age=" + ages[extension]
            : "no-cache",
      ETag: etag,
      ...(extension === ".html" && shield),
    };
  if (text) headers.Vary = "Accept-Encoding";
  const known = (req.headers["if-none-match"] || "")
    .split(",")
    .map((s) => s.trim());
  if (known.includes(etag)) {
    res.writeHead(304, headers);
    return res.end();
  }
  if (encoding) {
    body = await pack[encoding](body);
    headers["Content-Encoding"] = encoding;
  }
  headers["Content-Length"] = Buffer.byteLength(body);
  res.writeHead(200, headers);
  res.end(body);
}
const server = createServer(async (req, res) => {
  let path = "";
  for (const [name, value] of Object.entries(common))
    res.setHeader(name, value);
  try {
    const url = new URL(req.url, "http://localhost");
    path = url.pathname;
    if (path === MCP) return await mcp(req, res);
    if (req.method === "POST" && path === "/contact/")
      return await contact(req, res);
    if (req.method === "POST" && path === "/visite") {
      await visit(req);
      res.writeHead(204);
      return res.end();
    }
    const file = path.endsWith("/") ? path + "index.html" : path;
    const live = [
      "/data/cnil.json",
      "/data/cnil-stats.json",
      "/data/sanctions.json",
      "/data/failles.json",
    ].includes(file);
    const values =
      path === "/contact/" &&
      prefill(url.searchParams, new URL(SITE_URL).origin);
    const body = values
      ? fill(await readFile("dist" + file, "utf8"), values)
      : path === FLAWS
        ? await refreshed(await readFile("dist" + file, "utf8"))
        : live
          ? await readFile(join(STATE_DIR, file.slice(6))).catch(() =>
              readFile("dist" + file),
            )
          : await readFile("dist" + file);
    await send(req, res, extname(file), body, url.searchParams.get("v"));
  } catch (error) {
    if (req.method === "POST") {
      console.error(error);
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end(
        "Votre message n’a pas été enregistré. Réessayez plus tard.",
      );
    }
    // « /fuites/annee/2026 » mène à « /fuites/annee/2026/ ».
    if (/^\/[^/]/.test(path) && existsSync(join("dist", path, "index.html"))) {
      res.writeHead(301, { Location: path + "/" });
      return res.end();
    }
    res.writeHead(404);
    res.end("Page introuvable");
  }
}).listen(Number(PORT), HOST, () => {
  console.log("http://" + HOST + ":" + PORT);
  if (process.env.COLLECT === "1") collect();
  if (process.env.INDEXNOW === "1")
    schedule({
      dir: STATE_DIR,
      sitemap: "dist/sitemap.xml",
      endpoint: "https://api.indexnow.org/indexnow",
    });
});
// Docker envoie SIGTERM à chaque déploiement. Finir les réponses en cours et fermer les connexions
// évite que Traefik en réutilise une vers ce conteneur après son arrêt.
process.on("SIGTERM", () => server.close(() => process.exit()));
