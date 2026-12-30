// Failles de sécurité publiées dans le monde, page adaptée de brechas.es (MIT). Ses nombres viennent de la
// collecte (flaws, dans collect.py). Le serveur refait la page à chaque nouveau relevé.
import { columns, fmt } from "../public/editorial.js";
import { date, esc, link, time } from "../public/shared.js";
import software from "../data/logiciels.json" with { type: "json" };

export const PATH = "/failles/";
const EUVD = "https://euvd.enisa.europa.eu/";
const mark = (shape) =>
  `<svg class="marque" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;

/** Un relevé où il manque un logiciel ou un nombre lève une erreur : le serveur garde alors la page du build. */
export function flaws(data) {
  const growth = data.total / data.avant,
    change =
      growth >= 2
        ? "×" + fmt(Math.round(growth * 10) / 10)
        : `${growth < 1 ? "−" : "+"}${Math.round(Math.abs(growth - 1) * 100)}\u00a0%`,
    list = Object.entries(software)
      .map(([id, about]) => ({ id, ...about, ...data.logiciels[id] }))
      .sort((a, b) => b.failles - a.failles),
    max = list[0].failles;
  const caption = `Dans le monde entier, par mois. Sous chaque année, son total. Données au ${date(data.jour, "long")}.`;
  return {
    title: "Failles de sécurité par mois et par logiciel",
    description:
      "Les failles de sécurité publiées chaque mois dans le monde, celles de Microsoft, Android, Apple ou WordPress, et les dernières que des pirates exploitent.",
    content: `<div class="cifras failles"><h1>${growth > 1 ? "On découvre de plus en plus de failles de sécurité" : "Les failles de sécurité publiées dans le monde"}</h1>
<p class="entradilla">Une faille est un défaut dans un logiciel. Tant qu’il n’est pas corrigé par une mise à jour, un pirate peut s’en servir pour entrer dans un appareil ou voler des données.</p>
<dl class="claves"><div><dt>failles publiées en un an</dt><dd>${fmt(data.total)}</dd></div><div><dt>par rapport à l’année précédente</dt><dd>${change}</dd></div><div><dt>signalées en un an comme exploitées par des pirates</dt><dd>${fmt(data.exploitees)}</dd></div></dl>
<figure class="grafica" role="figure" aria-label="${caption}">${columns(data.mois, "failles", "Failles de sécurité publiées dans le monde chaque mois").html}<figcaption class="aclaracion">${caption}</figcaption></figure>
<section aria-labelledby="logiciels"><h2 id="logiciels">Utilisez-vous l’un de ces logiciels\u00a0?</h2><p class="aclaracion">Failles publiées en un an. En rouge, celles signalées comme exploitées pendant la même période, même si elles sont plus anciennes.</p>
<ul class="logiciels">${list
      .map(
        ({ id, nom, couleur, logo, failles, exploitees: n }) =>
          `<li>${mark(`<path id="l-${id}" fill="${couleur}" d="${logo}"/>`)}<h3>${nom}</h3><strong>${fmt(failles)}</strong><progress aria-hidden="true" max="${max}" value="${Math.max(failles, max * 0.012)}"></progress><small${n ? ' class="exploitees"' : ""}>${n ? `${fmt(n)} exploitée${n > 1 ? "s" : ""}` : "Aucune exploitée"}</small></li>`,
      )
      .join("")}</ul></section>
<section aria-labelledby="recentes"><h2 id="recentes">Les dernières exploitées</h2><p class="aclaracion">Les huit plus récentes dans ces logiciels. Chaque lien mène à la fiche de la faille dans la base européenne, en anglais.</p>
<ul class="recentes">${data.recentes
      .map(
        ({ cve, logiciel, produit, jour }) =>
          `<li>${mark(`<use href="#l-${logiciel}"/>`)}<span><b>${software[logiciel].nom}</b> <span lang="en">${esc(produit)}</span></span>${link(EUVD + "vulnerability/" + esc(cve), esc(cve))}${time(jour)}</li>`,
      )
      .join("")}</ul></section>
<section class="conseil" aria-labelledby="mises-a-jour"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 3.5 6v5c0 5 4 9 8.5 10 4.5-1 8.5-5 8.5-10V6L12 3Z"/><path class="accent" d="M8.4 11.8l2.6 2.6 4.6-5"/></svg><div><h2 id="mises-a-jour">Faites vos mises à jour</h2><p>Activez les mises à jour automatiques du téléphone, de l’ordinateur et du navigateur. Si vous avez un site web, activez aussi celles de ses extensions. Les professionnels peuvent suivre les ${link("https://cert.cyber.gouv.fr/alerte/", "alertes du CERT-FR")}</p></div></section>
<p class="aclaracion">Un logiciel très examiné a plus de failles publiées, sans être moins sûr pour autant. Une même faille peut en toucher plusieurs. <a href="/methode/#failles">Comment elles sont comptées</a></p>
<p class="fuente">${link(EUVD, "Source\u00a0: base européenne des vulnérabilités (EUVD), ENISA")}<a href="/data/failles.json" download>Données (JSON)</a></p></div>`,
  };
}
