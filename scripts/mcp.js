// Le serveur MCP, à l'adresse /mcp : un assistant comme Claude ou ChatGPT y cherche dans le registre. Un seul
// outil, en lecture seule, sans compte ni session, d'après celui de brechas.es.
// Protocole : https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http
import { readFileSync, statSync } from "node:fs";
import { normalizar } from "../public/search.js";
import {
  bySensitivity,
  confirmed,
  count,
  levels,
  risk,
  slug,
} from "../public/shared.js";
import { PATH as GUIDE } from "./connecter.js";
import { read, visitor } from "./contact.js";

const { SITE_URL = "http://127.0.0.1:4321", SITE_NAME = "Données exposées" } =
  process.env;
const base = new URL(SITE_URL).origin;
// Requêtes par adresse IP. Large, car tous ceux qui passent par Claude ou ChatGPT partagent les adresses de
// leurs serveurs, et qu'une seule question demande quatre ou cinq requêtes.
const PER_MINUTE = 300;
const MAX_BODY = 20_000;

// Depuis 2026-07-28, chaque requête porte sa version dans `_meta`. Avant, le client commence par `initialize`.
const MODERN = "2026-07-28",
  LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26"],
  VERSIONS = [MODERN, ...LEGACY],
  META = "io.modelcontextprotocol/";
const server = {
    name: "donnees-exposees",
    title: SITE_NAME,
    version: "1.0.0",
    websiteUrl: base + "/",
  },
  capabilities = { tools: {} },
  instructions = `${SITE_NAME} est un registre public des fuites de données personnelles en France. Quand une réponse s’appuie sur une fiche, donner son lien. Les fiches sont sous licence CC BY 4.0. Pour les gestes à faire après une fuite, renvoyer vers la fiche ou vers ${base}/guides/.`;

// Les fiches écrites par le build, relues quand il les refait.
const FILE = "dist/data/incidents.json";
let registry = {};
function load() {
  const { mtimeMs } = statSync(FILE);
  if (registry.mtimeMs !== mtimeMs) {
    const rows = JSON.parse(readFileSync(FILE, "utf8"));
    registry = { mtimeMs, rows, tool: describe(rows) };
  }
  return registry;
}

const TOOL = "chercher_fuites",
  MAX = 30;
const day = (description) => ({
    type: "string",
    pattern: "^20\\d\\d(-\\d\\d(-\\d\\d)?)?$",
    description: description + " Au format AAAA-MM-JJ, AAAA-MM ou AAAA.",
  }),
  words = (description) => ({ type: "string", maxLength: 100, description }),
  oneOf = (values, description) => ({
    type: "string",
    enum: [...new Set(values)].sort((a, b) => a.localeCompare(b, "fr")),
    description,
  }),
  text = (description) => ({
    type: "string",
    ...(description && { description }),
  }),
  list = (description) => ({ type: "array", items: text(), description });
/** L'outil, avec les secteurs et les données que citent les fiches. */
const describe = (rows) => ({
  name: TOOL,
  title: "Chercher dans le registre des fuites",
  description: `Cherche dans ${SITE_NAME}, registre public des fuites de données personnelles en France. Les critères sont facultatifs et se cumulent. Les fiches vont de la plus récente à la plus ancienne.
Avec « organisme », chaque fiche contient le récit et les sources. Sans lui, un résumé : pour le détail d’une fiche, refaire la recherche avec le nom exact de l’organisme.
« total » compte toutes les fiches trouvées, même celles qui ne sont pas sur cette page.
Avant de répondre :
- Le registre n’est pas exhaustif. Une recherche sans résultat ne prouve pas l’absence de fuite.
- Une fiche ne prouve pas que les données d’une personne en particulier ont été touchées.
- Une fiche où « a_confirmer » est vrai décrit une attaque établie dont le vol de données n’est pas confirmé. Ne pas la présenter comme une fuite.
- Donner le lien de chaque fiche citée.`,
  inputSchema: {
    type: "object",
    properties: {
      organisme: words(
        "Nom de l’organisme touché, ou une partie de ce nom. Le nom d’un prestataire trouve sa fiche et celles de ses clients.",
      ),
      texte: words(
        "Mots à trouver dans le titre ou le récit, par exemple « rançongiciel ».",
      ),
      date_debut: day("Fuites rendues publiques à partir de cette date."),
      date_fin: day("Fuites rendues publiques jusqu’à cette date incluse."),
      risque: {
        type: "string",
        enum: levels,
        description:
          "Risque estimé par le registre d’après les données citées.",
      },
      donnee: oneOf(
        rows.flatMap((x) => x.tags),
        "Catégorie de données citée par la fiche.",
      ),
      secteur: oneOf(
        rows.map((x) => x.sector),
        "Secteur de l’organisme.",
      ),
      limite: {
        type: "integer",
        minimum: 1,
        maximum: MAX,
        default: 10,
        description: "Nombre de fiches par page.",
      },
      page: {
        type: "integer",
        minimum: 1,
        default: 1,
        description: "Page de résultats.",
      },
    },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    properties: {
      total: {
        type: "integer",
        description: "Fiches trouvées, sans celles qui restent à confirmer.",
      },
      total_a_confirmer: {
        type: "integer",
        description: "Fiches trouvées qui restent à confirmer.",
      },
      fiches: {
        type: "array",
        items: {
          type: "object",
          properties: {
            organisme: text(),
            titre: text(),
            date: text("Jour, ou mois, où l’incident a été rendu public."),
            secteur: text(),
            donnees: list("Données citées, les plus sensibles d’abord."),
            risque: { type: "string", enum: levels },
            a_confirmer: {
              type: "boolean",
              description: "Vrai si le vol de données n’est pas confirmé.",
            },
            url: text("Lien de la fiche, à donner à l’utilisateur."),
            recit: text(
              "Ce qui s’est passé. Comme les champs suivants, seulement avec « organisme ».",
            ),
            prestataire: text(
              "Prestataire par lequel la fuite est passée. « inconnu » si une source en parle sans le nommer.",
            ),
            fiche_prestataire: text(
              "Lien de la fiche du prestataire. Les deux fiches décrivent alors une même fuite.",
            ),
            autres_organismes: list(
              "Clients du prestataire touchés par la même fuite.",
            ),
            sources: list("Adresses des sources."),
          },
          required: [
            "organisme",
            "date",
            "secteur",
            "donnees",
            "risque",
            "a_confirmer",
            "url",
          ],
          additionalProperties: false,
        },
      },
    },
    required: ["total", "total_a_confirmer", "fiches"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
});

/** Ce qui ne va pas dans les critères, en une phrase que l'assistant peut suivre pour se corriger. */
function problem(criteria, rules) {
  for (const [name, value] of Object.entries(criteria)) {
    const rule = Object.hasOwn(rules, name) && rules[name];
    if (!rule)
      return `Le critère « ${name} » n’existe pas. Critères possibles : ${Object.keys(rules).join(", ")}.`;
    if (rule.enum) {
      if (!rule.enum.includes(value))
        return `« ${name} » doit valoir ${rule.enum.join(", ")}.`;
    } else if (rule.type === "integer") {
      const { minimum, maximum = Infinity } = rule;
      if (!Number.isInteger(value) || value < minimum || value > maximum)
        return `« ${name} » doit être un nombre entier ${rule.maximum ? `de ${minimum} à ${maximum}` : `à partir de ${minimum}`}.`;
    } else if (
      typeof value !== "string" ||
      value.length > (rule.maxLength ?? 10)
    )
      return `« ${name} » doit être un texte de ${rule.maxLength ?? 10} caractères au plus.`;
    else if (rule.pattern && !new RegExp(rule.pattern).test(value))
      return `« ${name} » doit être une date au format AAAA-MM-JJ, AAAA-MM ou AAAA.`;
  }
}

// La recherche porte sur des débuts de mots : « ants » trouve France Titres (ANTS), pas « restaurants ».
const split = (s) =>
    normalizar(s)
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  small = new Set("a au aux d de des du en et l la le les un une".split(" "));
function contains(parts, query) {
  const all = split(query),
    kept = all.filter((word) => !small.has(word)),
    text = " " + split(parts.filter(Boolean).join(" ")).join(" ");
  return (kept.length ? kept : all).every((word) => text.includes(" " + word));
}
/** Compare deux dates sur leur partie commune : « 2026-12 » est à la fois avant et après le 15 décembre. */
const compare = (a, b) => {
  const n = Math.min(a.length, b.length);
  return a.slice(0, n).localeCompare(b.slice(0, n));
};

function search(rows, criteria) {
  const { organisme, texte, date_debut, date_fin, risque, donnee, secteur } =
      criteria,
    { limite = 10, page = 1 } = criteria,
    host = (x) => x.via && rows.find((y) => y.id === x.via),
    provider = (x) =>
      host(x)?.name ?? (x.provider === true ? x.name : x.provider),
    address = (x) => `${base}/fuites/${slug(x)}/`,
    found = rows.filter(
      (x) =>
        (!organisme ||
          contains(
            [x.name, x.short, provider(x), ...(x.also || [])],
            organisme,
          )) &&
        (!texte || contains([x.title, x.note], texte)) &&
        (!date_debut || compare(x.date, date_debut) >= 0) &&
        (!date_fin || compare(x.date, date_fin) <= 0) &&
        (!risque || levels[risk(x)] === risque) &&
        (!donnee || x.tags.includes(donnee)) &&
        (!secteur || x.sector === secteur),
    ),
    total = count(found);
  return {
    total,
    total_a_confirmer: found.length - total,
    fiches: found.slice((page - 1) * limite, page * limite).map((x) => ({
      organisme: x.name,
      titre: x.title,
      date: x.date,
      secteur: x.sector,
      donnees: bySensitivity(x.tags),
      risque: levels[risk(x)],
      a_confirmer: !confirmed(x),
      url: address(x),
      ...(organisme && {
        recit: x.note,
        prestataire: provider(x),
        fiche_prestataire: host(x) && address(host(x)),
        autres_organismes: x.also,
        sources: x.urls,
      }),
    })),
  };
}

/** Une erreur du protocole. Un critère mal rempli n'en est pas une : l'assistant doit pouvoir la lire. */
class Refusal extends Error {
  constructor(status, code, message, data) {
    super(message);
    Object.assign(this, { status, code, data });
  }
}
function call({ name, arguments: given }) {
  const { rows, tool } = load();
  if (name !== tool.name) throw new Refusal(200, -32602, "Unknown tool");
  // Certains assistants envoient les critères inutiles, vides.
  const criteria = Object.fromEntries(
      Object.entries(given || {}).filter(([, v]) => v !== null && v !== ""),
    ),
    wrong = problem(criteria, tool.inputSchema.properties);
  if (wrong) return { content: [{ type: "text", text: wrong }], isError: true };
  // JSON.stringify retire les champs vides. Les anciens clients ne lisent que le texte.
  const text = JSON.stringify(search(rows, criteria));
  return {
    content: [{ type: "text", text }],
    structuredContent: JSON.parse(text),
  };
}
const tools = () => ({ tools: [load().tool] }),
  // Le client peut garder ces réponses une heure : elles ne changent qu'avec le site.
  cached = { ttlMs: 3_600_000, cacheScope: "public" };
const modern = {
    "tools/list": () => ({ ...tools(), ...cached }),
    "tools/call": call,
    "server/discover": () => ({
      supportedVersions: VERSIONS,
      capabilities,
      instructions,
      ...cached,
    }),
  },
  legacy = {
    "tools/list": tools,
    "tools/call": call,
    ping: () => ({}),
    initialize: ({ protocolVersion: asked }) => ({
      protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0],
      capabilities,
      serverInfo: server,
      instructions,
    }),
  };

// « =?base64?…?= » : la forme que prend un en-tête quand sa valeur n'est pas en ASCII.
const plain = (value) => {
  const [, coded] = /^=\?base64\?(.*)\?=$/.exec(value) || [];
  return coded ? Buffer.from(coded, "base64").toString() : value;
};
function answer({ method, params }, headers) {
  const input = params || {},
    meta = input._meta || {},
    sent = headers["mcp-protocol-version"],
    asked = meta[META + "protocolVersion"],
    version = asked ?? sent,
    same = (name, value) => {
      if (value === undefined || plain(headers[name]) !== value)
        throw new Refusal(400, -32020, `Header mismatch: ${name}`);
    };
  if (asked !== undefined || sent === MODERN)
    same("mcp-protocol-version", asked);
  if (version !== undefined && !VERSIONS.includes(version))
    throw new Refusal(400, -32022, "Unsupported protocol version", {
      supported: VERSIONS,
      requested: version,
    });
  const recent = version === MODERN,
    known = recent ? modern : legacy;
  if (recent) {
    same("mcp-method", method);
    if (method === "tools/call") same("mcp-name", input.name);
    if (!meta[META + "clientCapabilities"])
      throw new Refusal(400, -32602, "Missing clientCapabilities in _meta");
  }
  if (!Object.hasOwn(known, method))
    throw new Refusal(recent ? 404 : 200, -32601, "Method not found");
  const result = known[method](input);
  return recent
    ? {
        resultType: "complete",
        ...result,
        _meta: { [META + "serverInfo"]: server },
      }
    : result;
}

// L'adresse IP reste en mémoire une minute au plus.
const seen = new Map();
setInterval(() => seen.clear(), 60_000).unref();

export const PATH = "/mcp";
export async function mcp(req, res) {
  // Tout site peut interroger ce serveur depuis un navigateur : il n'a ni compte, ni cookie, ni donnée privée.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const reply = (status, body, headers) => {
    res.writeHead(status, {
      ...(body && { "Content-Type": "application/json" }),
      ...headers,
    });
    res.end(body && JSON.stringify({ jsonrpc: "2.0", ...body }));
  };
  if (req.method === "OPTIONS")
    return reply(204, undefined, {
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Max-Age": "86400",
    });
  // Une personne qui ouvre cette adresse arrive sur la page qui l'explique.
  if (req.method !== "POST")
    return (req.headers.accept || "").includes("text/html")
      ? reply(302, undefined, { Location: GUIDE })
      : reply(405, undefined, { Allow: "POST" });
  const ip = visitor(req),
    n = (seen.get(ip) || 0) + 1;
  seen.set(ip, n);
  if (n > PER_MINUTE)
    return reply(
      429,
      { error: { code: -32000, message: "Too many requests" } },
      { "Retry-After": "60" },
    );
  let id;
  try {
    const body = await read(req, MAX_BODY);
    if (body === null) throw new Refusal(413, -32600, "Request too large");
    let message;
    try {
      message = JSON.parse(body);
    } catch {
      throw new Refusal(400, -32700, "Parse error");
    }
    if (
      message?.jsonrpc !== "2.0" ||
      typeof message.method !== "string" ||
      !["undefined", "number", "string"].includes(typeof message.id)
    )
      throw new Refusal(400, -32600, "Invalid request");
    id = message.id;
    // Une notification n'attend pas de réponse.
    if (id === undefined) return reply(202);
    reply(200, { id, result: answer(message, req.headers) });
  } catch (error) {
    if (!(error instanceof Refusal)) console.error("mcp", error);
    const {
      status = 500,
      code = -32603,
      message,
      data,
    } = error instanceof Refusal ? error : { message: "Internal error" };
    reply(status, { id, error: { code, message, data } });
  }
}
