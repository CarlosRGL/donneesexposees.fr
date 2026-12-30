// Compte la page ouverte, sans cookie. Rien ne part si le visiteur a refusé dans les mentions légales,
// si son navigateur demande à ne pas être suivi, ou si le refus ne peut pas être enregistré.
const key = "donneesexposees.visites",
  signal = navigator.globalPrivacyControl || navigator.doNotTrack === "1";
function refused() {
  try {
    return localStorage.getItem(key) === "non";
  } catch {
    return true;
  }
}
if (!signal && !refused()) {
  // L'adresse part sans recherche ni ancre, et le site précédent sans le détail de sa page.
  let source = "";
  try {
    source = new URL(document.referrer).origin;
  } catch {}
  fetch("/visite", {
    method: "POST",
    keepalive: true,
    body: new URLSearchParams({
      page: location.pathname,
      source: source === location.origin ? "" : source,
    }),
  }).catch(() => {});
}
const button = document.querySelector("[data-visites]");
if (button) {
  const show = () => {
    button.disabled = signal;
    button.textContent = signal
      ? "Votre navigateur refuse déjà la mesure"
      : refused()
        ? "✓ Mesure refusée · Réactiver"
        : "Refuser la mesure d’audience";
  };
  button.onclick = () => {
    try {
      if (refused()) localStorage.removeItem(key);
      else localStorage.setItem(key, "non");
    } catch {
      alert("Stockage local indisponible. Votre choix n’est pas enregistré.");
    }
    show();
  };
  show();
  button.hidden = false;
}
