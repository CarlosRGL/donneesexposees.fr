// Installation du site comme application, adaptée de brechas.es (MIT) : enregistre le service worker et
// montre le bouton du menu, seulement si le navigateur permet d'installer.
navigator.serviceWorker?.register("/sw.js").catch(() => {});
const button = document.querySelector("#installer"),
  help = document.querySelector("#installer-aide");
let offer;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  offer = e;
  button.hidden = false;
});
addEventListener("appinstalled", () => (button.hidden = true));
// Sur iPhone et iPad, un site ne peut pas ouvrir cette fenêtre : le bouton explique comment faire.
// « standalone » n'existe que là, et vaut « true » dans l'application déjà installée.
if (navigator.standalone === false && navigator.maxTouchPoints > 1) {
  button.hidden = false;
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", help.id);
}
button.addEventListener("click", () => {
  if (offer) {
    // Une proposition ne sert qu'une fois. Le navigateur en envoie une autre si l'installation reste possible.
    offer.prompt().catch(() => {});
    offer = undefined;
    button.hidden = true;
    return;
  }
  help.hidden = !help.hidden;
  button.setAttribute("aria-expanded", !help.hidden);
});
