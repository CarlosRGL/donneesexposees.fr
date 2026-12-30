// Dit un message aux lecteurs d'écran, sans déplacer le focus : ils lisent la zone #annonce de
// public/index.html quand son texte change. `pause` laisse finir une saisie, pour ne pas commenter chaque lettre.
const region = document.querySelector("#annonce");
let clock;
export function announce(text, pause = 100) {
  clearTimeout(clock);
  // Vider la zone d'abord : le même message deux fois de suite est alors lu deux fois.
  region.textContent = "";
  clock = setTimeout(() => (region.textContent = text), pause);
}
