// Le formulaire de contact et la mesure d'audience, sur un serveur à part et un dossier de données
// temporaire. Un faux Umami reçoit les visites, un faux serveur d'envoi les alertes.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import tls from "node:tls";
import { alerter } from "./alerte.js";
import { DAYS } from "./contact.js";
import { truncate } from "./visites.js";

const dir = fs.mkdtempSync(join(os.tmpdir(), "contact-")),
  file = join(dir, "messages.json"),
  read = () => JSON.parse(fs.readFileSync(file, "utf8")),
  old = (days) => new Date(Date.now() - days * 86_400_000).toISOString(),
  origin = "http://127.0.0.1:4398";
fs.writeFileSync(
  file,
  JSON.stringify([
    { date: old(DAYS + 1), message: "ancien" },
    { date: old(DAYS - 1), message: "encore là" },
  ]),
);
const received = [],
  umami = http.createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    received.push([req.url, JSON.parse(text)]);
    res.end("{}");
  });
await once(umami.listen(0, "127.0.0.1"), "listening");
// Le serveur d'envoi a un vrai certificat, que seul ce test reconnaît.
const cert = join(dir, "cert.pem"),
  key = join(dir, "key.pem");
execFileSync(
  "openssl",
  [
    ..."req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=test".split(" "),
    ..."-addext subjectAltName=IP:127.0.0.1 -out".split(" "),
    ...[cert, "-keyout", key],
  ],
  { stdio: "ignore" },
);
const alerts = [],
  accept = { AUTH: "235 ok", envoi: "250 ok" };
let answers = { ...accept, envoi: "" }; // d'abord un service qui ne répond plus après l'envoi
const smtp = tls.createServer(
  { cert: fs.readFileSync(cert), key: fs.readFileSync(key) },
  async (socket) => {
    const mail = {},
      say = (line) => line && socket.write(line + "\r\n"),
      decode = (text) => Buffer.from(text, "base64").toString();
    let data;
    socket.on("error", () => {});
    say("220 test");
    for await (const line of createInterface({ input: socket })) {
      if (data && line !== ".") data.push(line);
      else if (data) {
        const [head, text] = data.join("\n").split("\n\n");
        for (const [word] of head.matchAll(/=\?.*?\?=/g))
          assert.ok(word.length <= 75, word);
        assert.doesNotMatch(head, /[^\n -~]/);
        mail.subject = head
          .replace(/\n /g, "")
          .match(/^Subject: (.*)/m)[1]
          .replace(/=\?UTF-8\?B\?(.*?)\?=/g, (_, word) => decode(word));
        mail.replyTo = head.match(/^Reply-To: (.*)/m)?.[1];
        mail.text = decode(text);
        alerts.push(mail);
        data = undefined;
        say(answers.envoi);
      } else if (line.startsWith("EHLO")) say("250-test\r\n250 AUTH PLAIN");
      else if (line.startsWith("AUTH PLAIN ")) {
        mail.auth = decode(line.slice(11)).split("\0");
        say(answers.AUTH);
      } else if (line === "DATA") {
        data = [];
        say("354 suite");
      } else if (line === "QUIT") socket.end("221 fin\r\n");
      else {
        const [, step, address] = line.match(/^(\w+) \w+:<(.*)>$/);
        mail[step] = address;
        say("250 ok");
      }
    }
  },
);
smtp.on("tlsClientError", () => {});
await once(smtp.listen(0, "127.0.0.1"), "listening");
const SMTP_PORT = String(smtp.address().port),
  until = async (done) => {
    for (let i = 0; i < 100 && !done(); i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
  };
const server = spawn("node", ["scripts/server.js"], {
  env: {
    PATH: process.env.PATH,
    PORT: "4398",
    STATE_DIR: dir,
    SITE_URL: "https://exemple.fr",
    UMAMI_URL: "http://127.0.0.1:" + umami.address().port,
    UMAMI_WEBSITE_ID: "site-test",
    ALERTE_DE: "site@exemple.fr",
    ALERTE_MOT_DE_PASSE: "mot-de-passé",
    ALERTE_A: "editeur@exemple.fr",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT,
    NODE_EXTRA_CA_CERTS: cert,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const good = {
  subject: "Corriger une fiche",
  page: "https://exemple.fr/fuites/x/",
  message: "Le nombre de comptes est faux :\r\nvoir le communiqué.",
  email: "",
};
const send = (values, ip = "203.0.113.1") =>
  fetch(origin + "/contact/", {
    method: "POST",
    body: new URLSearchParams({ ...good, ...values }),
    headers: { "X-Forwarded-For": "198.51.100.9, " + ip },
    redirect: "manual",
  });
try {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", reject);
  });
  assert.deepEqual(
    read().map((m) => m.message),
    ["encore là"],
  );
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);

  // Ni un robot ni un envoi refusé ne déclenchent d'alerte. Ils passent avant le premier message :
  // après lui, la pause d'une heure cacherait une alerte de trop.
  assert.equal((await send({ subject: "Autre", suite: "robot" })).status, 303);
  assert.equal(
    (await send({ subject: "Autre", message: "court" })).status,
    422,
  );
  assert.equal(read().length, 1);

  const sent = await send({ email: "a@exemple.fr" });
  assert.equal(sent.status, 303);
  assert.equal(sent.headers.get("location"), "/contact/envoye/");
  // Le site de ce test est en HTTPS : toute réponse demande au navigateur de s'y tenir.
  assert.equal(
    sent.headers.get("strict-transport-security"),
    "max-age=31536000",
  );
  assert.equal(
    (await fetch(origin + sent.headers.get("location"))).status,
    200,
  );
  const saved = read().at(-1);
  assert.equal(
    saved.message,
    "Le nombre de comptes est faux :\nvoir le communiqué.",
  );
  assert.deepEqual(Object.keys(saved), [
    "date",
    "subject",
    "page",
    "message",
    "email",
  ]);

  // L'alerte contient le message, et « Répondre » écrit à son auteur.
  await until(() => alerts.length);
  assert.deepEqual(alerts, [
    {
      auth: ["", "site@exemple.fr", "mot-de-passé"],
      MAIL: "site@exemple.fr",
      RCPT: "editeur@exemple.fr",
      subject: "Données exposées : Corriger une fiche",
      replyTo: "<a@exemple.fr>",
      text: "Corriger une fiche\nFiche : https://exemple.fr/fuites/x/\nAdresse e-mail : a@exemple.fr\n\nLe nombre de comptes est faux :\nvoir le communiqué.\n",
    },
  ]);

  // Une erreur rend le formulaire avec la saisie, sans exécuter son HTML.
  const wrong = await send({
      message: "</textarea><script>alert(1)</script>",
      email: "pas une adresse",
    }),
    html = await wrong.text();
  assert.equal(wrong.status, 422);
  assert.match(
    wrong.headers.get("content-security-policy"),
    /default-src 'none'.*form-action 'self'/,
  );
  assert.match(
    html,
    /role="alert">L’adresse e-mail n’est pas valide\. Exemple/,
  );
  assert.match(html, /&lt;script&gt;alert\(1\)/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /value="pas une adresse"/);
  const quote = '"><script>alert(2)</script>',
    quoted = await (await send({ page: quote, email: quote })).text();
  assert.equal(quoted.split("&quot;&gt;&lt;script&gt;alert(2)").length, 3);
  assert.doesNotMatch(quoted, /<script>alert/);
  assert.equal((await send({ message: "court" })).status, 422);
  assert.equal((await send({ message: "a".repeat(3001) })).status, 422);
  assert.equal((await send({ subject: "inconnu" })).status, 422);
  assert.equal((await send({ message: "a".repeat(50_000) })).status, 413);
  assert.equal((await send({ suite: "robot" })).status, 303);
  assert.equal(read().length, 2);

  // Cinq envois par heure et par adresse IP, celle que Traefik ajoute en dernier.
  for (let i = 0; i < 4; i++) assert.equal((await send({})).status, 303);
  assert.equal((await send({})).status, 429);
  assert.equal((await send({}, "203.0.113.2")).status, 303);
  assert.equal(read().length, 7);
  assert.equal(alerts.length, 1);

  // Une boîte pleine refuse le message au lieu de perdre les précédents.
  const full = JSON.stringify([{ date: old(1), message: "a".repeat(399_950) }]);
  fs.writeFileSync(file, full);
  assert.equal((await send({}, "203.0.113.3")).status, 503);
  assert.equal(fs.readFileSync(file, "utf8"), full);

  // Le lien d'une fiche remplit son adresse, et seulement une adresse de fiche.
  const page = async (query) =>
    (await (await fetch(origin + "/contact/?fiche=" + query)).text()).match(
      /name="page"[^>]*value="(.*?)"/,
    )[1];
  assert.equal(
    await page("/fuites/x-2026/"),
    "https://exemple.fr/fuites/x-2026/",
  );
  assert.equal(await page('"><script>'), "");
  assert.equal(await page("//evil.example/"), "");
  // « Signaler une fuite », dans le pied de page, choisit déjà le sujet.
  const subject = async (query) =>
    (await (await fetch(origin + "/contact/" + query)).text()).match(
      /<option selected>(.*?)<\/option>/,
    )?.[1];
  assert.equal(
    await subject("?sujet=fuite"),
    "Signaler une fuite absente du registre",
  );
  assert.equal(await subject("?sujet=autre"), undefined);

  for (const path of [
    "/messages.json",
    "/data/messages.json",
    "/state/messages.json",
    "/..%2fmessages.json",
    "/%2e%2e/messages.json",
  ])
    assert.equal((await fetch(origin + path)).status, 404, path);
  console.log("contact OK");

  // Les messages arrivés pendant la pause partent ensemble. Un envoi raté est retenté avec eux.
  const settings = {
      from: "a@exemple.fr",
      password: "secret",
      to: "b@exemple.fr",
      host: "127.0.0.1",
      port: SMTP_PORT,
      ca: fs.readFileSync(cert),
      pause: 400,
    },
    note = (subject, email = "") => ({
      subject,
      page: "",
      message: "Texte " + subject,
      email,
    }),
    lines = () => alerts.map((mail) => mail.text.match(/(?<=^Texte ).+/gm));
  const quiet = console.error,
    errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  try {
    for (const [reply, problem] of [
      [accept.envoi],
      ["451 plus tard", /réponse 451, envoi/],
      ["", /délai dépassé/],
    ]) {
      alerts.length = errors.length = 0;
      answers = { ...accept, envoi: reply };
      // Large, sauf pour le service muet : un ordinateur chargé répond parfois en 100 ms.
      const alert = alerter({
        ...settings,
        timeout: reply ? 5000 : 200,
      });
      for (const subject of ["un", "deux", "trois"])
        alert(note(subject, subject + "@exemple.fr"));
      await until(() => alerts.length && (!problem || errors.length));
      answers = accept;
      await until(() => alerts.length > 1);
      assert.deepEqual(
        lines(),
        problem
          ? [["un"], ["un", "deux", "trois"]]
          : [["un"], ["deux", "trois"]],
      );
      // Un e-mail groupé ne répond à personne en particulier : il donne l'adresse de chacun.
      assert.deepEqual(
        alerts.map((mail) => mail.replyTo),
        ["<un@exemple.fr>", undefined],
      );
      assert.match(alerts[1].text, /deux@exemple\.fr[^]*trois@exemple\.fr/);
      assert.equal(errors.length, problem ? 1 : 0);
      if (problem) assert.match(errors[0], problem);
      // Plus rien en attente : la pause suivante n'envoie pas d'e-mail vide.
      await new Promise((resolve) => setTimeout(resolve, 600));
      assert.equal(alerts.length, 2);
    }
    // Une adresse absente ou bricolée n'entre pas dans les en-têtes.
    for (const [email, shown] of [
      ["", /^Sans adresse e-mail$/m],
      ["a@b.fr>,<c@d.fr", /^Adresse e-mail : a@b\.fr>,<c@d\.fr$/m],
      ["é@exemple.fr", /^Adresse e-mail : é@exemple\.fr$/m],
    ]) {
      alerts.length = 0;
      alerter({ ...settings, pause: 60_000 })(note("un", email));
      await until(() => alerts.length);
      assert.equal(alerts[0].replyTo, undefined);
      assert.match(alerts[0].text, shown);
      assert.doesNotMatch(alerts[0].text, /^Fiche/m);
    }
    // Mot de passe refusé : l'étape est dans le journal, pas le mot de passe.
    alerts.length = errors.length = 0;
    answers = { ...accept, AUTH: "535 refus" };
    alerter({ ...settings, pause: 60_000 })(note("un"));
    await until(() => errors.length);
    assert.deepEqual(errors, ["alerte non envoyée : réponse 535, AUTH"]);
    // Un serveur au certificat inconnu ne reçoit rien, pas même le mot de passe.
    errors.length = 0;
    answers = accept;
    alerter({ ...settings, ca: undefined, pause: 60_000 })(note("un"));
    await until(() => errors.length);
    assert.match(errors.join(), /self-signed certificate/);
    // Un serveur injoignable n'arrête pas le site.
    errors.length = 0;
    alerter({ ...settings, port: 1, pause: 60_000 })(note("un"));
    await until(() => errors.length);
    assert.match(errors.join(), /ECONNREFUSED/);
    for (const missing of ["password", "from", "to"])
      alerter({ ...settings, [missing]: "" })(note("un"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(alerts.length, 0);
  } finally {
    console.error = quiet;
  }
  console.log("alertes OK");

  assert.equal(truncate("203.0.113.77"), "203.0.113.0");
  assert.equal(truncate("::ffff:203.0.113.77"), "203.0.113.0");
  assert.equal(truncate("2001:db8:12:34:5:6:7:8"), "2001:db8:12::");
  assert.equal(truncate("2001:db8::7"), "2001:db8:0::");
  assert.equal(truncate("n'importe quoi"), "");
  const visit = (values, headers) =>
    fetch(origin + "/visite", {
      method: "POST",
      body: new URLSearchParams({ page: "/contact/", ...values }),
      headers: {
        Origin: "https://exemple.fr",
        "User-Agent": "Navigateur",
        "X-Forwarded-For": "198.51.100.9, 203.0.113.77",
        ...headers,
      },
    });
  // Ignorées : un autre site, une page inconnue, une adresse bricolée.
  await visit({}, { Origin: "https://ailleurs.example" });
  for (const page of ["/inconnue/", "/contact/?q=secret", "/../data/", ""])
    assert.equal((await visit({ page })).status, 204);
  // Le navigateur ne choisit ni le site mesuré, ni l'adresse IP, ni un champ de plus.
  await visit({
    source: "https://www.google.com/search?q=secret",
    website: "autre",
    ip: "1.2.3.4",
    id: "suivi",
  });
  for (let i = 0; i < 50 && !received.length; i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(received, [
    [
      "/api/send",
      {
        type: "event",
        payload: {
          website: "site-test",
          hostname: "exemple.fr",
          url: "/contact/",
          referrer: "https://www.google.com",
          userAgent: "Navigateur",
          ip: "203.0.113.0",
        },
      },
    ],
  ]);
  // Umami en panne ne gêne personne.
  umami.close();
  umami.closeAllConnections();
  assert.equal((await visit({})).status, 204);
  assert.equal((await fetch(origin + "/contact/")).status, 200);
  console.log("visites OK");

  // SIGTERM, envoyé par Docker à chaque déploiement, arrête le serveur sans attendre d'être tué.
  const start = Date.now();
  server.kill();
  assert.deepEqual(await once(server, "exit"), [0, null]);
  assert.ok(Date.now() - start < 8000);
  console.log("arrêt OK");
} finally {
  server.kill();
  umami.close();
  smtp.close();
  fs.rmSync(dir, { recursive: true });
}
