// Signale les pages nouvelles ou modifiées à Bing et aux autres moteurs d'IndexNow, qui se les partagent.
// Il ne part que des adresses du plan du site, donc déjà publiques. Sans INDEXNOW=1, rien ne part.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Publique : les moteurs lisent /<KEY>.txt pour vérifier que la demande vient bien du site.
export const KEY = "ba71bde664a15dcb65faab182a33bac0";
const MINUTE = 60_000;
const TRIES = 5;

/** Adresse → date de modification, d'après le plan du site. */
export const pages = (xml) =>
  Object.fromEntries(
    [
      ...xml.matchAll(
        /<url><loc>(.*?)<\/loc>(?:<lastmod>(.*?)<\/lastmod>)?<\/url>/g,
      ),
    ].map(([, url, modified = ""]) => [url, modified]),
  );

/** Envoie ce qui a changé depuis le dernier envoi accepté. Rend le nombre d'adresses envoyées. */
export async function announce({ dir, endpoint, sitemap }) {
  const file = join(dir, "indexnow.json"),
    current = pages(readFileSync(sitemap, "utf8"));
  let known = {};
  try {
    known = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // Premier envoi, ou fichier abîmé : tout repart.
  }
  const urlList = Object.keys(current).filter(
    (url) => current[url] !== known[url],
  );
  if (!urlList.length) return 0;
  const { host, origin } = new URL(urlList[0]),
    answer = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key: KEY,
        keyLocation: `${origin}/${KEY}.txt`,
        urlList,
      }),
      signal: AbortSignal.timeout(30_000),
    });
  // 202 : adresses reçues, clé pas encore vérifiée.
  if (![200, 202].includes(answer.status))
    throw Error("réponse " + answer.status);
  writeFileSync(file + ".tmp", JSON.stringify(current));
  renameSync(file + ".tmp", file);
  return urlList.length;
}

/** Au démarrage du serveur. L'attente laisse l'ancien conteneur s'arrêter : il ne connaît pas les pages neuves. */
export function schedule(options, { wait = 10 * MINUTE, tries = TRIES } = {}) {
  setTimeout(async () => {
    try {
      const sent = await announce(options);
      console.log("indexnow", sent, "adresses envoyées");
    } catch (error) {
      console.error("indexnow", error.message);
      if (tries > 1) schedule(options, { wait: wait * 2, tries: tries - 1 });
    }
  }, wait).unref();
}
