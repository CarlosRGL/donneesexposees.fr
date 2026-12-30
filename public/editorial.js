import {
  esc,
  slug,
  time,
  link,
  risk,
  badge,
  levels,
  lower,
  mark,
  group,
  bySensitivity,
  confirmed,
} from "./shared.js";
const headline = (x) =>
  x.title ||
  bySensitivity(x.tags)
    .slice(0, 2)
    .map((t, i) => (i ? lower(t) : t))
    .join(" et ");
// Trois crêtes du logo : le dessin complet est illisible à cette taille.
const ridges =
  '<svg class="empreinte" width="24" height="25" viewBox="0 0 72 76" aria-hidden="true"><g transform="rotate(22 36 38)"><path d="M7.5 51c4.3-6.1 5.3-11.4 5.3-18a23.2 23.2 0 1 1 46.4 0c0 8.7.7 12.4 3.2 18"/><path class="rouge" d="M15.2 61a46 46 0 0 0 8.6-20.5M24.4 33a11.6 11.6 0 1 1 23.2 0c0 12.3 1.7 21.3 7 30M34 62c1.6-9 2-19 2-29"/></g></svg>';
export function cover(all, title = "Données exposées") {
  const rows = all.filter(confirmed);
  const now = new Date(),
    end = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const start = new Date(Date.parse(end) - 29 * 86400000)
    .toISOString()
    .slice(0, 10);
  const recent = rows
    .filter((x) => x.date.length === 10 && x.date >= start && x.date <= end)
    .sort((a, b) => risk(b) - risk(a) || b.date.localeCompare(a.date))
    .slice(0, 4);
  const latest = recent.length ? recent : rows.slice(0, 4);
  return `<section class="cover"><svg class="empreinte" width="64" height="68" viewBox="0 0 72 76" aria-hidden="true"><use href="#empreinte"/></svg><h1>${esc(title)}</h1><p>Registre public des fuites de données<br>personnelles en France</p><div class="entrees"><a class="annee" href="/bilan-2026/">${ridges}Le bilan 2026 <span aria-hidden="true">→</span></a><a href="/methode/">Notre démarche &nbsp; →</a></div></section>
<section class="highlights"><h2>${recent.length ? "Les plus graves des 30 derniers jours" : "Derniers incidents documentés"}</h2><ul class="stories">${latest
    .map(
      (x, i) =>
        `<li style="--rang:${i}"><a href="/fuites/${slug(x)}/"><strong>${mark(x)}${esc(x.name)}</strong><span><span class="trait">${esc(headline(x))}</span></span><div>${badge(x)}${time(x.date)}</div></a></li>`,
    )
    .join("")}</ul></section>`;
}

const SOURCE =
  "https://www.data.gouv.fr/datasets/notifications-a-la-cnil-de-violations-de-donnees-a-caractere-personnel";
export const fmt = (n) => n.toLocaleString("fr-FR");
const pct = (n, total) => {
  const p = total ? (n / total) * 100 : 0;
  return (p > 0 && p < 1 ? "<1" : Math.round(p)) + " %";
};
const month = (k, options = { month: "long" }) =>
  new Date(k + "-01T12:00Z").toLocaleString("fr-FR", options);
const elision = (word) => (/^[aeiouyéè]/i.test(word) ? "d’" : "de ") + word;
const sum = (data, keys) => keys.reduce((s, k) => s + (data[k] || 0), 0);

// Les nombres d'un graphique mensuel : un mois par ligne, une année par colonne.
const numbers = (data, serie, label) => {
  const years = [...new Set(serie.map((k) => k.slice(0, 4)))],
    months = Array.from({ length: 12 }, (_, i) =>
      String(i + 1).padStart(2, "0"),
    );
  return `<details class="chiffres"><summary>Voir les chiffres</summary><table><caption class="sr">${label}</caption><thead><tr><th scope="col">Mois</th>${years.map((y) => `<th scope="col">${y}</th>`).join("")}</tr></thead><tbody>${months
    .map(
      (m) =>
        `<tr><th scope="row">${month("2026-" + m)}</th>${years
          .map((y) => data[`${y}-${m}`])
          .map((n) => `<td>${n === undefined ? "–" : fmt(n)}</td>`)
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></details>`;
};
// Graphique mensuel sur cinq ans, adapté de brechas.es (MIT). Un mois deux fois plus haut que le suivant est
// tronqué. Le tableau qui le suit donne ses nombres à qui ne peut pas survoler les barres.
export function columns(data, unit, label) {
  const keys = Object.keys(data).sort(),
    current = keys.at(-1).slice(0, 4),
    serie = keys.filter((k) => k.slice(0, 4) > current - 5),
    sorted = serie.map((k) => data[k]).sort((a, b) => b - a);
  let cut = 0;
  while (sorted[cut + 1] && sorted[cut] > 2 * sorted[cut + 1]) cut++;
  const top = sorted[cut],
    base = 10 ** Math.floor(Math.log10(top)),
    step = [0.2, 0.5, 1, 2, 5].map((f) => f * base).find((v) => top / v <= 4),
    height = 240,
    air = 26,
    r1 = (n) => Math.round(n * 10) / 10,
    y = (n) => r1(height - (Math.min(n, top) / top) * (height - air)),
    x = (units) => +((units / serie.length) * 100).toFixed(2) + "%";
  let svg = "",
    labels = "";
  for (let v = step; v <= top; v += step) {
    svg += `<line class="mark" x1="0" x2="100%" y1="${y(v)}" y2="${y(v)}"/>`;
    labels += `<text class="scale" x="0" y="${y(v) - 6}">${fmt(v)}</text>`;
  }
  svg += `<svg width="100%" height="${height}">`;
  serie.forEach((k, i) => {
    const n = data[k],
      clipped = n > top,
      peak = clipped || (!cut && n === top),
      end = i > serie.length * 0.8;
    svg += `<rect${k.startsWith(current) ? ' class="current"' : ""} data-m="${k}" x="${x(i + 0.14)}" y="${clipped ? 4 : y(n)}" width="${x(0.72)}" height="${height}"><title>${month(k, { month: "long", year: "numeric" })} : ${fmt(n)} ${unit}</title></rect>`;
    if (clipped)
      svg += `<rect class="break" x="${x(i)}" y="${air + 4}" width="${x(1)}" height="5"/>`;
    if (peak)
      labels += clipped
        ? `<text class="peak" x="${x(i + (end ? 0 : 1))}" dx="${end ? -7 : 7}" y="${air - 6}" text-anchor="${end ? "end" : "start"}">${fmt(n)}</text>`
        : `<text class="peak" x="${x(i + (end ? 0.86 : 0.5))}" y="${y(n) - 9}" text-anchor="${end ? "end" : "middle"}">${fmt(n)}</text>`;
  });
  svg += `</svg>${labels}<line class="base" x1="0" x2="100%" y1="${height}" y2="${height}"/>`;
  serie.forEach((k, i) => {
    if (i && !k.endsWith("-01")) return;
    // Une année qui vient de commencer est tout à droite : son texte s'aligne sur le bord pour ne pas dépasser.
    const year = k.slice(0, 4),
      place =
        i > serie.length * 0.85
          ? 'x="100%" text-anchor="end"'
          : `x="${x(i)}" dx="6"`;
    svg += `<line class="base" x1="${x(i)}" x2="${x(i)}" y1="${height}" y2="${height + 8}"/><text class="year" ${place} y="${height + 22}">${year}</text><text ${place} y="${height + 40}">${fmt(
      sum(
        data,
        keys.filter((m) => m.startsWith(year)),
      ),
    )}</text>`;
  });
  const name = `${label} de ${serie[0].slice(0, 4)} à ${current}`;
  return {
    clipped: serie.filter((k) => data[k] > top),
    html: `<div class="columns"><svg width="100%" height="${height + 50}" role="img" aria-label="${name}. Chiffres dans le tableau qui suit.">${svg}</svg></div>${numbers(data, serie, name)}`,
  };
}

export function bars(items, total, cls = () => "") {
  const max = Math.max(...items.map(([, n]) => n), 1);
  return `<ul class="barras">${items
    .map(
      ([name, n], i) =>
        `<li class="${cls(i)}"><span>${name}</span><progress aria-hidden="true" max="${max}" value="${n ? Math.max(n, max * 0.012) : 0}"></progress><b>${fmt(n)}</b><small>${pct(n, total)}</small></li>`,
    )
    .join("")}</ul>`;
}
const top5 = (list) => list.slice(0, 5).map(([k, n]) => [esc(k), n]);
// Le RGAA demande que le nom de la figure répète sa légende mot pour mot : la légende s'arrête donc au titre.
const figure = (title, note, body) =>
  `<figure class="grafica" role="figure" aria-label="${title}"><figcaption><h3>${title}</h3></figcaption><p class="aclaracion">${note}</p>${body}</figure>`;

/** Les chiffres de la CNIL ; `brief` s'arrête aux quatre principaux, pour l'accueil. */
export function context(data, stats, brief = false) {
  const keys = Object.keys(data).sort();
  if (keys.length < 13)
    return '<section class="cifras"><p>Statistiques de la CNIL indisponibles. Rechargez la page pour réessayer.</p></section>';
  const last = keys.at(-1),
    year = last.slice(0, 4),
    previous = String(year - 1),
    months = keys.filter((k) => k.startsWith(year)),
    total = sum(data, months),
    same = sum(
      data,
      months.map((k) => previous + k.slice(4)),
    ),
    delta = (a, b) =>
      `${pct(Math.abs(a - b), b)} de ${a < b ? "moins" : "plus"}`,
    full = last.endsWith("-12"),
    period =
      months.length === 1
        ? `en ${month(last)} ${year}`
        : full
          ? `en ${year}`
          : `de janvier à ${month(last)} ${year}`,
    Period = period[0].toUpperCase() + period.slice(1),
    reference = full ? `en ${previous}` : `à la même période de ${previous}`,
    s = stats?.[year],
    chart = columns(
      data,
      "notifications",
      "Notifications reçues par la CNIL chaque mois",
    ),
    cut = chart.clipped.map((k) =>
      month(k, { month: "long", year: "numeric" }),
    ),
    big = s?.personnes.at(-1)[1];
  const figures = () => `${figure(
    "Notifications reçues chaque mois",
    `Sous chaque année, son total. ${full ? "" : `${year} s’arrête en ${month(last)}.`}`,
    chart.html +
      `<p class="aclaracion">Quand un sous-traitant est touché, chaque organisme client peut envoyer sa propre notification. ${cut.length ? `La barre ${elision(cut.join(" et "))} est tronquée pour garder les autres mois lisibles. ` : ""}<a href="/methode/#statistiques">Comment lire ces données</a></p>`,
  )}${
    s
      ? `<div class="pareja">${figure("Comment elles se produisent", `Les cinq origines les plus citées ${period}.`, bars(top5(s.origines), s.n))}${figure(
          "Combien de personnes sont touchées",
          "Selon l’estimation de l’organisme qui notifie.",
          bars(
            [...s.personnes].reverse().map(([k, n]) => [esc(k), n]),
            s.n,
            (i) => ["nivel0", "nivel1", "nivel2", "neutro", "pale"][i],
          ),
        )}</div>
<div class="pareja">${figure(
          "Secteurs les plus touchés",
          `Par nombre de notifications ${period}.`,
          bars(top5(s.secteurs), s.n, () => "neutro"),
        )}${figure(
          "Données les plus exposées",
          "Une notification peut citer plusieurs types de données.",
          bars(top5(s.donnees), s.n, () => "neutro"),
        )}</div>`
      : ""
  }
<p class="fuente">${link(SOURCE, `Source\u00a0: CNIL, notifications reçues de ${month(keys[0], { month: "long", year: "numeric" })} à ${month(last, { month: "long", year: "numeric" })}`)}<a href="/data/cnil.json" download>Série mensuelle (JSON)</a>${s ? '<a href="/data/cnil-stats.json" download>Détail par année (JSON)</a>' : ""}</p></section>`;
  return `<section class="cifras" aria-labelledby="contexte"><h2 id="contexte">Le contexte, en chiffres</h2>
<p class="entradilla">${Period}, la CNIL a reçu <strong>${delta(total, same)} de notifications de violations de données</strong> qu’${reference}.</p>
<dl class="claves"><div><dt>${link(SOURCE, `notifications en ${month(last)} ${year}`)}<small><b>${delta(data[last], data[keys.at(-2)])}</b> qu’en ${month(keys.at(-2))}</small></dt><dd>${fmt(data[last])}</dd></div>
<div><dt>notifications ${period}<small><b>${fmt(same)}</b> ${reference}</small></dt><dd>${fmt(total)}</dd></div>${
    s
      ? `<div><dt>citent un acte malveillant, externe ou interne<small><b>${fmt(s.malveillant)}</b> sur ${fmt(s.n)} notifications</small></dt><dd>${pct(s.malveillant, s.n)}</dd></div>
<div><dt>concernent plus de 5&nbsp;000 personnes<small><b>${fmt(big)}</b> notifications ${period}</small></dt><dd>${pct(big, s.n)}</dd></div>`
      : ""
  }</dl>
${
  brief
    ? '<p class="fuente"><a href="/statistiques/">Toutes les statistiques</a></p></section>'
    : figures()
}`;
}

export function charts(data, stats, all) {
  const rows = all.filter(confirmed);
  if (rows.length < 10) return context(data, stats);
  const tags = Object.entries(
    group(
      rows.flatMap((x) => x.tags),
      (s) => s,
    ),
  )
    .map(([k, v]) => [k, v.length])
    .sort((a, b) => b[1] - a[1]);
  return (
    context(data, stats) +
    `<section class="cifras registre"><h2>Les ${rows.length} incidents du registre</h2><p class="entradilla">Sélection non exhaustive, comptée à part des notifications de la CNIL. <a href="/bilan-2026/">Le bilan 2026</a></p><div class="pareja">${figure(
      "Risque estimé",
      'Niveau le plus élevé parmi les données de chaque fiche. <a href="/methode/#risque">Méthode</a>',
      bars(
        levels
          .map((name, i) => [
            `<span class="risk r${i}">${name}</span>`,
            rows.filter((x) => risk(x) === i).length,
          ])
          .reverse(),
        rows.length,
        (i) => ["nivel0", "nivel1", "nivel2", "pale"][i],
      ),
    )}${figure(
      "Données les plus fréquentes",
      "Une fiche peut citer plusieurs types de données.",
      bars(top5(tags), rows.length, () => "neutro"),
    )}</div></section>`
  );
}
