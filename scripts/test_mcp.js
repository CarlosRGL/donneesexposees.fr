// Le serveur MCP, sur un serveur à part. Demande un site généré.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { confirmed, risk, slug } from "../public/shared.js";

const dir = fs.mkdtempSync(join(os.tmpdir(), "mcp-")),
  rows = JSON.parse(fs.readFileSync("dist/data/incidents.json")),
  origin = "http://127.0.0.1:4396",
  address = (x) => `${origin}/fuites/${slug(x)}/`,
  MODERN = "2026-07-28",
  META = "io.modelcontextprotocol/",
  meta = {
    [META + "protocolVersion"]: MODERN,
    [META + "clientCapabilities"]: {},
  };
const server = spawn(process.execPath, ["scripts/server.js"], {
  env: { ...process.env, PORT: 4396, STATE_DIR: dir, SITE_URL: origin },
  stdio: ["ignore", "pipe", "inherit"],
});
let id = 0;
const post = (body, headers, ip = "203.0.113.1") =>
  fetch(origin + "/mcp", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "X-Forwarded-For": ip,
      ...headers,
    },
  });
const ask = async (method, params, headers) => {
  const r = await post({ jsonrpc: "2.0", id: ++id, method, params }, headers),
    body = await r.json();
  assert.equal(body.id, id);
  assert.equal(r.headers.get("content-type"), "application/json");
  return { status: r.status, ...body };
};
/** Une requête au format de juillet 2026 : la version est dans le message et dans les en-têtes. */
const recent = (method, params, headers) =>
  ask(
    method,
    { ...params, _meta: meta },
    {
      "MCP-Protocol-Version": MODERN,
      "Mcp-Method": method,
      ...(params?.name && { "Mcp-Name": params.name }),
      ...headers,
    },
  );
const call = async (criteria) => {
  const { result } = await ask("tools/call", {
    name: "chercher_fuites",
    arguments: criteria,
  });
  if (result.isError) return result.content[0].text;
  assert.deepEqual(
    JSON.parse(result.content[0].text),
    result.structuredContent,
  );
  return result.structuredContent;
};

try {
  await once(server.stdout, "data");

  // Un client d'avant juillet 2026 commence par « initialize ». Une version inconnue reçoit la plus récente.
  for (const [asked, given] of [
    ["2025-06-18", "2025-06-18"],
    ["2025-11-25", "2025-11-25"],
    ["2024-11-05", "2025-11-25"],
    [MODERN, "2025-11-25"],
  ]) {
    const { status, result } = await ask("initialize", {
      protocolVersion: asked,
      capabilities: {},
      clientInfo: { name: "essai", version: "1" },
    });
    assert.equal(status, 200);
    assert.equal(result.protocolVersion, given, asked);
    assert.equal(result.serverInfo.name, "donnees-exposees");
  }
  const note = await post({
    jsonrpc: "2.0",
    method: "notifications/initialized",
  });
  assert.equal(note.status, 202);
  assert.equal(await note.text(), "");
  assert.deepEqual((await ask("ping")).result, {});

  // Un client récent peut appeler l'outil sans rien demander avant.
  {
    const found = await recent("server/discover"),
      { result } = found;
    assert.equal(found.status, 200);
    assert.equal(result.resultType, "complete");
    assert.ok(result.supportedVersions.includes(MODERN));
    assert.equal(result._meta[META + "serverInfo"].name, "donnees-exposees");
    const listed = (await recent("tools/list")).result;
    assert.deepEqual(listed.tools, (await ask("tools/list")).result.tools);
    assert.ok(listed.ttlMs > 0 && listed.cacheScope === "public");
    const params = { name: "chercher_fuites", arguments: { limite: 1 } };
    for (const name of ["chercher_fuites", "=?base64?Y2hlcmNoZXJfZnVpdGVz?="]) {
      const { result: one } = await recent("tools/call", params, {
        "Mcp-Name": name,
      });
      assert.equal(one.resultType, "complete");
      assert.equal(one.structuredContent.fiches.length, 1);
    }
  }
  // Ses en-têtes doivent dire la même chose que son message.
  for (const [headers, code] of [
    [{ "Mcp-Method": "tools/list" }, -32020],
    [{ "Mcp-Name": "autre" }, -32020],
    [{ "MCP-Protocol-Version": "2025-11-25" }, -32020],
  ]) {
    const { status, error } = await recent(
      "tools/call",
      { name: "chercher_fuites" },
      headers,
    );
    assert.deepEqual([status, error.code], [400, code]);
  }
  {
    const old = "1900-01-01",
      { status, error } = await ask(
        "tools/list",
        { _meta: { ...meta, [META + "protocolVersion"]: old } },
        { "MCP-Protocol-Version": old },
      );
    assert.deepEqual([status, error.code], [400, -32022]);
    assert.equal(error.data.requested, old);
    assert.ok(error.data.supported.includes(MODERN));
    const bare = await ask(
      "tools/list",
      { _meta: { [META + "protocolVersion"]: MODERN } },
      { "MCP-Protocol-Version": MODERN, "Mcp-Method": "tools/list" },
    );
    assert.deepEqual([bare.status, bare.error.code], [400, -32602]);
    const lost = await ask("tools/list", {}, { "MCP-Protocol-Version": old });
    assert.deepEqual([lost.status, lost.error.code], [400, -32022]);
  }
  for (const name of ["resources/list", "constructor", "initialize"]) {
    const { status, error } = await recent(name);
    assert.deepEqual([status, error.code], [404, -32601], name);
  }
  assert.equal((await ask("resources/list")).error.code, -32601);
  assert.equal(
    (await ask("tools/call", { name: "effacer" })).error.code,
    -32602,
  );

  // Un message mal formé ne casse rien.
  for (const [text, status, code] of [
    ["{", 400, -32700],
    ["null", 400, -32600],
    ["[]", 400, -32600],
    ['{"jsonrpc":"2.0","id":null,"method":"ping"}', 400, -32600],
    [`{"jsonrpc":"2.0","id":1,"method":"${"a".repeat(30_000)}"}`, 413, -32600],
  ]) {
    const r = await post(text);
    assert.deepEqual([r.status, (await r.json()).error.code], [status, code]);
  }
  for (const params of [null, "texte", 5, [], { name: null, _meta: null }])
    assert.equal((await ask("tools/call", params)).error.code, -32602);

  // Les catégories proposées sont celles des fiches.
  const [tool] = (await ask("tools/list")).result.tools,
    { properties } = tool.inputSchema;
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.deepEqual(
    new Set(properties.donnee.enum),
    new Set(rows.flatMap((x) => x.tags)),
  );
  assert.deepEqual(
    new Set(properties.secteur.enum),
    new Set(rows.map((x) => x.sector)),
  );

  // Sans critère : tout le registre, la fiche la plus récente d'abord, et les fiches à confirmer à part.
  {
    const all = await call({}),
      sure = rows.filter(confirmed);
    assert.equal(all.total, sure.length);
    assert.equal(all.total_a_confirmer, rows.length - sure.length);
    assert.deepEqual(
      all.fiches.map((x) => x.url),
      rows.slice(0, 10).map(address),
    );
    assert.ok(all.fiches.every((x) => !("recit" in x) && !("sources" in x)));
    assert.deepEqual(
      all.fiches.map((x) => x.a_confirmer),
      rows.slice(0, 10).map((x) => !confirmed(x)),
    );
    const next = await call({ limite: 7, page: 3 });
    assert.deepEqual(
      next.fiches.map((x) => x.url),
      rows.slice(14, 21).map(address),
    );
    assert.deepEqual((await call({ page: 9999 })).fiches, []);
    // Chaque lien mène à une fiche, et les critères vides ne comptent pas.
    for (const { url } of next.fiches)
      assert.equal((await fetch(url)).status, 200);
    assert.deepEqual(await call({ organisme: "", risque: null }), all);
    assert.equal(
      (await ask("tools/call", { name: tool.name })).error,
      undefined,
    );
  }
  // Les réponses suivent le schéma annoncé : un champ de plus ferait échouer certains assistants.
  {
    const { fiches } = await call({ organisme: "almerys", limite: 30 }),
      known = tool.outputSchema.properties.fiches.items;
    for (const x of fiches) {
      for (const [name, value] of Object.entries(x)) {
        const { type } = known.properties[name];
        assert.equal(Array.isArray(value) ? "array" : typeof value, type, name);
      }
      for (const name of known.required) assert.ok(name in x, name);
    }
  }
  // Un nom d'organisme donne le récit et les sources.
  {
    const x = rows.find((r) => r.id === "yotpo-2026"),
      { fiches } = await call({ organisme: "yotpo", limite: 30 }),
      found = fiches.find((y) => y.url === address(x));
    assert.equal(found.recit, x.note);
    assert.deepEqual(found.sources, x.urls);
    assert.deepEqual(found.autres_organismes, x.also);
    // Une fiche de client mène à celle de son prestataire.
    const guest = rows.find((r) => r.via),
      host = rows.find((r) => r.id === guest.via),
      detail = (await call({ organisme: guest.name, limite: 30 })).fiches.find(
        (y) => y.url === address(guest),
      );
    assert.equal(detail.prestataire, host.name);
    assert.equal(detail.fiche_prestataire, address(host));
  }
  // Les accents, les majuscules et les articles ne gênent pas. Un mot se cherche par son début.
  const names = async (organisme) =>
    (await call({ organisme, limite: 30 })).fiches.map((x) => x.organisme);
  assert.deepEqual(await names("la SOCIÉTÉ d’exemple introuvable"), []);
  assert.ok((await names("l’ants")).includes("France Titres (ANTS)"));
  assert.ok(!(await names("ants")).some((name) => /restaurant/i.test(name)));
  assert.deepEqual(await names("FEDERATION tennis table"), [
    ...new Array(
      rows.filter((x) => /fédération.*tennis de table/i.test(x.name)).length,
    ).fill("Fédération française de tennis de table (FFTT)"),
  ]);
  assert.ok((await call({ texte: "rançongiciel" })).total > 0);
  // Dates, risque, donnée et secteur se cumulent. Une fiche datée du mois compte pour tout ce mois.
  {
    const total = async (criteria) => {
        const { total, total_a_confirmer } = await call(criteria);
        return total + total_a_confirmer;
      },
      many = (rule) => rows.filter(rule).length;
    assert.equal(
      await total({
        date_debut: "2026",
        date_fin: "2026",
        risque: "Très élevé",
        secteur: "Santé",
      }),
      many(
        (x) =>
          x.date.startsWith("2026") && risk(x) === 3 && x.sector === "Santé",
      ),
    );
    assert.equal(
      await total({ date_debut: "2026-12-10", donnee: "IBAN" }),
      many(
        (x) =>
          (x.date >= "2026-12-10" || x.date === "2026-12") &&
          x.tags.includes("IBAN"),
      ),
    );
    assert.equal(
      await total({ date_fin: "2026-03-15" }),
      many((x) => x.date <= "2026-03-15"),
    );
  }
  // Un critère mal rempli : la réponse dit quoi corriger, sans erreur de protocole.
  for (const [criteria, hint] of [
    [{ nom: "x" }, /« nom » n’existe pas.*organisme/],
    [{ constructor: "x" }, /« constructor » n’existe pas/],
    [{ risque: "high" }, /Modéré/],
    [{ donnee: "iban" }, /IBAN/],
    [{ date_debut: "12/2026" }, /AAAA-MM-JJ/],
    [{ organisme: 5 }, /texte de 100 caractères/],
    [{ organisme: "a".repeat(101) }, /texte de 100 caractères/],
    [{ limite: 31 }, /de 1 à 30/],
    [{ limite: "10" }, /nombre entier/],
    [{ page: 0 }, /à partir de 1/],
  ])
    assert.match(await call(criteria), hint, JSON.stringify(criteria));

  // Un navigateur arrive sur la page d'explication. Un ancien client qui veut un flux apprend qu'il n'y en a pas.
  const open = (method, accept) =>
      fetch(origin + "/mcp", {
        method,
        headers: { Accept: accept },
        redirect: "manual",
      }),
    page = await open("GET", "text/html,*/*");
  assert.equal(page.status, 302);
  assert.equal(page.headers.get("location"), "/connecter/");
  assert.equal((await open("GET", "text/event-stream")).status, 405);
  assert.equal((await open("DELETE", "*/*")).status, 405);
  // Un assistant qui tourne dans un navigateur demande d'abord s'il en a le droit.
  const asked = await open("OPTIONS", "*/*");
  assert.equal(asked.status, 204);
  assert.equal(asked.headers.get("access-control-allow-origin"), "*");
  assert.equal(asked.headers.get("access-control-allow-headers"), "*");

  // La page donne l'adresse du serveur qui la sert.
  const site = fs.readFileSync("dist/connecter/index.html", "utf8"),
    [, home] = site.match(/<link rel="canonical" href="(.*)\/connecter\/"/);
  assert.ok(site.includes(`<pre>${home}/mcp</pre>`));

  // Trop de requêtes en une minute depuis une adresse : les autres continuent.
  const ping = { jsonrpc: "2.0", id: 1, method: "ping" },
    from = (ip) => post(ping, {}, ip).then((r) => r.status),
    states = [];
  for (let i = 0; i < 301; i++) states.push(await from("203.0.113.9"));
  assert.deepEqual(new Set(states.slice(0, 300)), new Set([200]));
  assert.equal(states.at(-1), 429);
  assert.equal(await from("203.0.113.10"), 200);
  console.log("mcp OK");
} finally {
  server.kill();
  fs.rmSync(dir, { recursive: true });
}
