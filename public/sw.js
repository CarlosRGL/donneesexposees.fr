/* global version, files */
// Service worker, adapté de brechas.es (MIT). Il ne garde que la page « Connexion impossible », avec ses
// styles et ses polices. Le registre est toujours demandé au serveur : pas de fiche périmée, ni de trace
// des fiches ouvertes sur l'appareil. build.js écrit en tête de ce fichier `files`, les adresses à garder,
// et `version`, l'empreinte de leur contenu, qui renouvelle le tout.
const OFFLINE = "/hors-ligne/",
  store = "hors-ligne-" + version;
addEventListener("install", (e) => {
  skipWaiting();
  e.waitUntil(
    caches
      .open(store)
      .then((cache) =>
        cache.addAll([new Request(OFFLINE, { cache: "reload" }), ...files]),
      ),
  );
});
addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("hors-ligne-") && key !== store)
          await caches.delete(key);
      // La page est demandée pendant que le service worker démarre, pour ne pas la retarder.
      // Sur Firefox, un échec de cette demande afficherait sa page d'erreur au lieu de la nôtre.
      const preload = registration.navigationPreload;
      await (navigator.userAgent.includes("Firefox/")
        ? preload?.disable()
        : preload?.enable());
      await clients.claim();
    })(),
  ),
);
const kept = (key) => caches.match(key, { ignoreVary: true });
async function navigate(e) {
  const control = new AbortController();
  let timer;
  try {
    return await Promise.race([
      (async () =>
        (await e.preloadResponse) ||
        fetch(e.request, { signal: control.signal }))(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          control.abort();
          reject(Error("Délai dépassé"));
        }, 10000);
      }),
    ]);
  } catch (error) {
    const page = await kept(OFFLINE);
    if (page) return page;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
addEventListener("fetch", (e) => {
  const { request } = e,
    { origin, pathname, search } = new URL(request.url);
  if (request.method !== "GET" || origin !== location.origin) return;
  if (request.mode === "navigate") e.respondWith(navigate(e));
  else if (files.includes(pathname + search))
    e.respondWith(kept(request).then((found) => found || fetch(request)));
});
