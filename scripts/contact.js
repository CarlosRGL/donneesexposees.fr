// Formulaire de contact. Les messages attendent dans STATE_DIR/messages.json, que le site ne sert jamais.
// Ils se lisent avec `npm run messages` et s'effacent seuls au bout de DAYS jours.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { esc } from "../public/shared.js";
import { alerter } from "./alerte.js";

export const DAYS = 90;
const PER_HOUR = 5; // envois acceptés par adresse IP
const MAX_BODY = 40_000;
const MAX_FILE = 400_000; // l'API Dokploy coupe la lecture d'un fichier à 512 Ko
const missing = "Signaler une fuite absente du registre";
const subjects = [
  "Corriger une fiche",
  "Demander un droit de réponse",
  missing,
  "Question sur mes données",
  "Autre",
];

/** Le formulaire, vide à la construction du site, rempli par le serveur après une erreur. */
export const form = ({ subject, page, message, email } = {}, error = "") =>
  `<form class="contact" method="post" action="/contact/">${error ? `<p class="erreur" role="alert">${esc(error)}</p>` : ""}
<label for="subject">Sujet</label><select id="subject" name="subject">${subjects.map((s) => `<option${s === subject ? " selected" : ""}>${s}</option>`).join("")}</select>
<label for="page">Adresse de la fiche <span>(facultatif)</span></label><input id="page" name="page" maxlength="300" value="${esc(page || "")}">
<label for="message">Message</label><p class="aide" id="aide-message">De 20 à 3\u00a0000 caractères. Pour une correction, donnez une source publique. Pour un droit de réponse, indiquez votre nom et l’organisme que vous représentez. N’envoyez ni mot de passe, ni document, ni donnée issue d’une fuite.</p><textarea id="message" name="message" rows="8" minlength="20" maxlength="3000" required aria-describedby="aide-message">
${esc(message || "")}</textarea>
<label for="email">Votre adresse e-mail <span>(facultatif)</span></label><p class="aide" id="aide-email">Sans elle, vous ne recevrez pas de réponse. Exemple\u00a0: nom@exemple.fr</p><input id="email" name="email" type="email" maxlength="254" autocomplete="email" aria-describedby="aide-email" value="${esc(email || "")}">
<p class="piege" aria-hidden="true"><label>Laissez ce champ vide <input name="suite" tabindex="-1" autocomplete="off"></label></p>
<button>Envoyer</button></form>`;

/** Page du formulaire dont les champs sont remplis. */
export const fill = (html, values, error) =>
  html.replace(/<form class="contact"[^]*?<\/form>/, () => form(values, error));

/** Un lien « Signaler une erreur » arrive avec l'adresse de sa fiche, « Signaler une fuite » avec son sujet. */
export function prefill(query, origin) {
  const page = query.get("fiche") || "";
  if (/^\/fuites\/[a-z0-9-]+\/$/.test(page)) return { page: origin + page };
  return query.get("sujet") === "fuite" && { subject: missing };
}

const file = (dir) => join(dir, "messages.json");
function load(dir) {
  try {
    return JSON.parse(readFileSync(file(dir), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}
function save(dir, text) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(file(dir) + ".tmp", text, { mode: 0o600 });
  renameSync(file(dir) + ".tmp", file(dir));
}
const recent = (messages, now) =>
  messages.filter((m) => now - Date.parse(m.date) < DAYS * 86_400_000);
/** Efface les messages trop anciens et crée le fichier s'il manque. */
export function purge(dir, now = Date.now()) {
  save(dir, JSON.stringify(recent(load(dir), now), null, 1));
}

/** Le texte envoyé, ou `null` s'il dépasse la taille admise. */
export async function read(req, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}
/** Les champs d'un formulaire, ou `null` s'ils dépassent la taille admise. */
export async function body(req, max = MAX_BODY) {
  const text = await read(req, max);
  return text === null ? null : new URLSearchParams(text);
}

// Traefik ajoute l'adresse du visiteur en dernier.
export const visitor = (req) =>
  (req.headers["x-forwarded-for"] || "").split(",").at(-1).trim() ||
  req.socket.remoteAddress;

const alert = alerter();
const sent = new Map();
setInterval(() => sent.clear(), 3_600_000).unref();

/** Reçoit un envoi. Rend `{ status, values, error }`, sans erreur quand le message est enregistré. */
export async function receive(req, dir) {
  if (Number(req.headers["content-length"]) > MAX_BODY)
    return { status: 413, error: "Votre message est trop long." };
  const data = await body(req);
  if (!data) return { status: 413, error: "Votre message est trop long." };
  const field = (name) => (data.get(name) || "").replace(/\r\n?/g, "\n").trim(),
    values = {
      subject: field("subject"),
      page: field("page"),
      message: field("message"),
      email: field("email"),
    },
    refuse = (status, error) => ({ status, values, error });
  if (!subjects.includes(values.subject))
    return refuse(422, "Choisissez un sujet dans la liste.");
  if (values.message.length < 20)
    return refuse(422, "Votre message doit compter au moins 20 caractères.");
  if (values.message.length > 3000 || values.page.length > 300)
    return refuse(
      422,
      values.message.length > 3000
        ? "Votre message dépasse 3\u00a0000 caractères. Raccourcissez-le."
        : "L’adresse de la fiche dépasse 300 caractères. Copiez-la depuis votre navigateur, ou laissez ce champ vide.",
    );
  if (
    values.email &&
    (values.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))
  )
    return refuse(
      422,
      "L’adresse e-mail n’est pas valide. Exemple\u00a0: nom@exemple.fr",
    );
  // Seul un robot remplit le champ caché : il croit avoir réussi.
  if (field("suite")) return { status: 303 };
  // L'adresse reste en mémoire une heure au plus.
  const ip = visitor(req),
    count = sent.get(ip) || 0;
  if (count >= PER_HOUR)
    return refuse(
      429,
      "Vous avez envoyé plusieurs messages. Réessayez dans une heure.",
    );
  const now = new Date(),
    text = JSON.stringify(
      [...recent(load(dir), now), { date: now.toISOString(), ...values }],
      null,
      1,
    );
  if (Buffer.byteLength(text) > MAX_FILE)
    return refuse(
      503,
      "Votre message n’a pas été enregistré : la boîte de réception est pleine. Réessayez plus tard.",
    );
  save(dir, text);
  sent.set(ip, count + 1);
  alert(values);
  return { status: 303 };
}
