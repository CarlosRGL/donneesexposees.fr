// Envoie à l'éditeur, par e-mail, une copie de chaque message du formulaire. Les mentions légales disent ce
// qu'elle contient. Elle part de l'adresse ALERTE_DE, une boîte Zimbra d'OVHcloud, par le serveur d'envoi
// d'OVHcloud. Sans ces variables, rien ne part.
import { randomUUID } from "node:crypto";
import { connect } from "node:tls";
const {
  ALERTE_DE,
  ALERTE_MOT_DE_PASSE,
  ALERTE_A,
  SMTP_HOST = "ssl0.ovh.net",
  SMTP_PORT = 465,
} = process.env;
const HOUR = 3_600_000;
const base64 = (text) => Buffer.from(text).toString("base64");
// Un en-tête n'admet que l'ASCII, et 75 caractères par mot encodé.
const encoded = (text) =>
  text
    .match(/.{1,15}/gu)
    .map((part) => `=?UTF-8?B?${base64(part)}?=`)
    .join("\r\n ");
// L'adresse vient d'un visiteur : seule une adresse simple entre dans un en-tête.
const simple = (email) => /^[\w.+-]+@[\w.-]+$/.test(email);

/** Le texte d'un message, précédé de son sujet et de ce que son auteur a rempli. */
const copy = ({ subject, page, message, email }) =>
  [
    subject,
    ...(page ? ["Fiche : " + page] : []),
    email ? "Adresse e-mail : " + email : "Sans adresse e-mail",
    "",
    message,
  ].join("\n");

/** Remet un e-mail au serveur d'envoi, chiffré dès la connexion. Échoue si le serveur ne l'accepte pas. */
async function deliver({ from, password, to, host, port, ca, timeout }, mail) {
  const domain = from.split("@")[1],
    message = [
      `From: ${encoded("Données exposées")} <${from}>`,
      `To: <${to}>`,
      ...(simple(mail.replyTo) ? [`Reply-To: <${mail.replyTo}>`] : []),
      "Subject: " + encoded(mail.subject),
      "Date: " + new Date().toUTCString().replace("GMT", "+0000"),
      `Message-ID: <${randomUUID()}@${domain}>`,
      "Auto-Submitted: auto-generated",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "",
      ...base64(mail.text).match(/.{1,76}/g),
      ".",
    ].join("\r\n"),
    socket = connect({ host, port, ca }).setEncoding("utf8"),
    chunks = socket[Symbol.asyncIterator](),
    timer = setTimeout(() => socket.destroy(Error("délai dépassé")), timeout);
  // Une coupure est signalée par la lecture en cours. Sans cette ligne, elle arrêterait aussi le serveur.
  socket.on("error", () => {});
  let received = "";
  // Une réponse finit par une ligne « 250 … ». Celles en « 250-… » annoncent une suite.
  async function reply(expected, step) {
    let end;
    while (!(end = received.match(/^(\d{3})(?: .*)?\r\n/m))) {
      const { value, done } = await chunks.next();
      if (done) throw Error("connexion coupée, " + step);
      received += value;
    }
    received = received.slice(end.index + end[0].length);
    if (end[1][0] !== expected) throw Error(`réponse ${end[1]}, ${step}`);
  }
  try {
    await reply("2", "accueil");
    for (const [step, line, expected] of [
      ["EHLO", "EHLO " + domain, "2"],
      ["AUTH", "AUTH PLAIN " + base64(`\0${from}\0${password}`), "2"],
      ["MAIL", `MAIL FROM:<${from}>`, "2"],
      ["RCPT", `RCPT TO:<${to}>`, "2"],
      ["DATA", "DATA", "3"],
      ["envoi", message, "2"],
    ]) {
      socket.write(line + "\r\n");
      await reply(expected, step);
    }
    socket.write("QUIT\r\n");
  } finally {
    clearTimeout(timer);
    socket.destroySoon();
  }
}

/** Rend la fonction à appeler avec chaque message enregistré. Elle ne bloque ni n'échoue jamais. */
export function alerter({
  from = ALERTE_DE,
  password = ALERTE_MOT_DE_PASSE,
  to = ALERTE_A,
  host = SMTP_HOST,
  port = SMTP_PORT,
  ca,
  pause = HOUR,
  timeout = 20_000,
} = {}) {
  if (!from || !password || !to) return () => {};
  let waiting = [],
    timer;
  // Le premier message part aussitôt. Ceux qui arrivent pendant la pause partent ensemble à la fin.
  async function flush() {
    timer = undefined;
    if (!waiting.length) return;
    timer = setTimeout(flush, pause);
    timer.unref();
    const messages = waiting,
      n = messages.length;
    waiting = [];
    try {
      await deliver(
        { from, password, to, host, port, ca, timeout },
        n > 1
          ? {
              subject: `Données exposées : ${n} nouveaux messages`,
              // Un e-mail groupé n'a pas un auteur unique à qui répondre.
              text: `Pour répondre, écrire à l'adresse indiquée dans chaque message.\n\n${messages.map(copy).join(`\n\n${"-".repeat(40)}\n\n`)}\n`,
            }
          : {
              subject: `Données exposées : ${messages[0].subject}`,
              replyTo: messages[0].email,
              text: copy(messages[0]) + "\n",
            },
      );
    } catch (error) {
      // Nouvel essai à la fin de la pause. Le message, lui, est déjà enregistré.
      waiting = [...messages, ...waiting];
      console.error("alerte non envoyée :", error.message);
    }
  }
  return (message) => {
    waiting.push(message);
    if (!timer) flush();
  };
}
