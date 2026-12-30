// Mesure d'audience. Le navigateur envoie la page ouverte et le site d'où il vient (public/visites.js).
// Ce module les transmet à Umami avec une adresse IP tronquée. Sans UMAMI_URL, il ne transmet rien.
import { existsSync } from "node:fs";
import { isIPv4, isIPv6 } from "node:net";
import { body, visitor } from "./contact.js";

const { UMAMI_URL, UMAMI_WEBSITE_ID, SITE_URL } = process.env;

/** 203.0.113.7 devient 203.0.113.0. Une adresse IPv6 garde ses trois premiers groupes. */
export function truncate(ip) {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (isIPv4(v4)) return v4.replace(/\d+$/, "0");
  if (!isIPv6(ip)) return "";
  const start = ip.split("::")[0].split(":").filter(Boolean);
  return [...start, "0", "0", "0"].slice(0, 3).join(":") + "::";
}

const origin = (url) => {
  try {
    const { protocol, origin } = new URL(url);
    return /^https?:$/.test(protocol) ? origin : "";
  } catch {
    return "";
  }
};

/** Reçoit une page vue. La réponse au visiteur n'attend pas Umami, et une panne d'Umami ne la change pas. */
export async function visit(req) {
  const data = await body(req, 2000);
  if (!UMAMI_URL || !data || req.headers.origin !== new URL(SITE_URL).origin)
    return;
  const page = data.get("page") || "",
    ip = truncate(visitor(req));
  if (
    !ip ||
    !/^\/([a-z0-9-]+\/)*$/.test(page) ||
    !existsSync("dist" + page + "index.html")
  )
    return;
  // Seuls ces champs partent : le reste de ce qu'envoie le navigateur est ignoré.
  const payload = {
    website: UMAMI_WEBSITE_ID,
    hostname: new URL(SITE_URL).hostname,
    url: page,
    referrer: origin(data.get("source")),
    userAgent: req.headers["user-agent"] || "",
    ip,
  };
  fetch(UMAMI_URL + "/api/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "event", payload }),
    signal: AbortSignal.timeout(5000),
  })
    .then(async (r) => {
      const answer = await r.text();
      if (!r.ok) console.error("umami", r.status, answer.slice(0, 200));
    })
    .catch((error) => console.error("umami", error.message));
}
