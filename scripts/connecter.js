// La page « Connecter votre IA », adaptée de brechas.es (MIT) : comment ajouter le serveur de mcp.js à un
// assistant. Les noms de boutons viennent de la documentation de chaque éditeur, citée sous les étapes :
// les vérifier avant de les changer.
import assistants from "../data/assistants.json" with { type: "json" };
import { esc, link } from "../public/shared.js";

export const PATH = "/connecter/";
const NAME = "donnees-exposees";

const mark = (id) =>
    `<svg class="marque" viewBox="0 0 24 24" aria-hidden="true"><path fill="${assistants[id].couleur}" d="${assistants[id].logo}"/></svg>`,
  copy = (text, label, look = "") =>
    `<div class="copie${look}"><pre>${esc(text)}</pre><button class="secondaire" data-copy>${label}</button></div>`,
  steps = (items) =>
    `<ol class="etapes">${items.map(([title, text]) => `<li><div><h3>${title}</h3>${text}</div></li>`).join("")}</ol>`,
  program = (id, name, text) =>
    `<details class="programme"><summary>${mark(id)}${name}</summary>${text}</details>`;

/** `address` : l'adresse du serveur MCP. `page` : celle de cette page, que l'assistant peut lire. */
export function connect(address, page) {
  const paste = copy(address, "Copier l’adresse", " adresse"),
    message = `Connecte-toi à Données exposées, le registre public des fuites de données personnelles en France, pour que je puisse t’interroger dessus.

C’est un serveur MCP distant :
- Nom : ${NAME}
- Adresse : ${address}
- Type : HTTP (Streamable HTTP), sans compte ni mot de passe

Si tu peux l’ajouter toi-même, fais-le pour tous mes projets et dis-moi s’il faut redémarrer quelque chose. Sinon, explique-moi étape par étape comment l’ajouter dans cette application. Les instructions sont sur ${page}

Quand tu me réponds avec des données du registre, donne le lien de chaque fiche.`;
  return {
    title: "Interrogez le registre depuis votre IA",
    description:
      "Reliez Claude, ChatGPT, Vibe ou un autre assistant au registre des fuites de données en France. Gratuit, sans compte et en lecture seule.",
    content:
      `<article class="connecter"><h1>Interrogez le registre depuis votre IA</h1><p>Reliez Claude, ChatGPT ou un autre assistant au registre, puis posez vos questions avec vos mots. C’est gratuit et sans compte sur ce site. L’assistant peut lire les fiches, pas les modifier.</p>
<section class="demande"><h2>Copiez ce message</h2><p>Collez-le dans votre assistant. Claude Code, Codex et Cursor peuvent se connecter seuls. Les autres vous diront où cliquer. Les étapes sont aussi plus bas.</p><div class="copie message"><pre>${esc(message)}</pre><button data-copy>Copier le message</button></div></section>
<h2 class="assistant">${mark("claude")}Dans Claude</h2>${steps([
        [
          "Ouvrez vos connecteurs",
          `<p>Allez sur ${link("https://claude.ai/customize/connectors", "claude.ai/customize/connectors")}. Cliquez sur <strong>+ Add</strong>, puis sur <strong>Add custom connector</strong>.</p>`,
        ],
        [
          "Collez l’adresse",
          `${paste}<p>Cliquez sur <strong>Continue</strong>, choisissez <strong>No sign-in</strong>, puis cliquez sur <strong>Add</strong>.</p>`,
        ],
        [
          "Activez-le dans la conversation",
          "<p>Cliquez sur le bouton <strong>+</strong> du chat, ouvrez <strong>Connectors</strong> et activez-le.</p>",
        ],
      ])}<p class="aide">Un compte gratuit accepte un seul connecteur personnalisé. Dans une entreprise, un administrateur doit l’ajouter. Les boutons peuvent s’afficher en français. Source : ${link("https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp", "l’aide d’Anthropic")}</p>
<h2 class="assistant">${mark("chatgpt")}Dans ChatGPT</h2>${steps([
        [
          "Ouvrez les plugins sur le site web",
          `<p>Allez sur ${link("https://chatgpt.com/plugins", "chatgpt.com/plugins")}. Cliquez sur <strong>+</strong>, puis sur <strong>Add custom MCP server</strong>.</p>`,
        ],
        [
          "Collez l’adresse",
          `${paste}<p>Donnez un nom, collez l’adresse dans <strong>Server URL</strong> et choisissez <strong>No authentication</strong>. Acceptez l’avertissement, puis cliquez sur <strong>Create as a plugin</strong>.</p>`,
        ],
        [
          "Installez-le et posez votre question",
          "<p>Installez-le depuis vos plugins. Dans une nouvelle conversation, tapez <strong>@</strong> et choisissez-le.</p>",
        ],
      ])}<p class="aide">L’aide d’OpenAI ne cite que les offres Business, Enterprise et Edu. Si le bouton n’apparaît pas, votre offre ou votre entreprise ne le permet sans doute pas. Source : ${link("https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt", "l’aide d’OpenAI")}</p>
<h2 class="assistant">${mark("vibe")}Dans Vibe (Le Chat)</h2>${steps([
        [
          "Ouvrez les connecteurs",
          `<p>Allez sur ${link("https://chat.mistral.ai/", "chat.mistral.ai")} et ouvrez <strong>Connectors</strong> dans la barre latérale. Cliquez sur <strong>+ Add Connector</strong>, puis sur <strong>Custom MCP Connector</strong>.</p>`,
        ],
        [
          "Collez l’adresse",
          `${paste}<p>Donnez le nom <strong>${NAME}</strong>, collez l’adresse dans <strong>Server URL</strong>, puis cliquez sur <strong>Connect</strong>.</p>`,
        ],
        [
          "Activez-le dans la conversation",
          "<p>Cliquez sur le bouton <strong>+</strong> du chat, ouvrez <strong>Tools</strong> et activez-le.</p>",
        ],
      ])}<p class="aide">Le Chat, l’assistant de Mistral, s’appelle maintenant Vibe. Dans une entreprise, un administrateur doit ajouter le connecteur. Source : ${link("https://docs.mistral.ai/vibe/work/web/connectors/mcp-connectors", "la documentation de Mistral")}</p>
<h2>Si vous programmez</h2><div class="programmes">${program(
        "claude-code",
        "Claude Code",
        `<p>Dans le terminal :</p>${copy(`claude mcp add --transport http --scope user ${NAME} ${address}`, "Copier la commande")}`,
      )}${program(
        "chatgpt",
        "Codex",
        `<p>Dans le terminal :</p>${copy(`codex mcp add ${NAME} --url ${address}`, "Copier la commande")}`,
      )}${program(
        "cursor",
        "Cursor",
        `<p>Dans le fichier <code>~/.cursor/mcp.json</code> :</p>${copy(JSON.stringify({ mcpServers: { [NAME]: { url: address } } }, null, 2), "Copier le réglage")}`,
      )}${program(
        "vscode",
        "VS Code",
        `<p>Dans la palette de commandes, lancez <strong>MCP: Add Server</strong>, choisissez <strong>HTTP</strong>, puis collez l’adresse :</p>${paste}`,
      )}<details class="programme"><summary><svg class="marque neutre" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.8 5l-3.6 14"/></svg>Autre programme</summary><p>Cherchez l’ajout d’un serveur MCP distant, de type HTTP ou « Streamable HTTP », sans authentification.</p>${paste}<p>Le serveur a un seul outil, <code>chercher_fuites</code>. Il filtre par organisme, mot, date, risque, donnée et secteur.</p></details></div>
<h2>Que lui demander</h2><ul class="questions"><li>« Quelles fuites ont touché SFR, et quelles données ont été exposées ? »</li><li>« Quelles fuites de ce mois-ci contiennent des IBAN ? »</li><li>« Combien de fuites à risque très élevé dans la santé en 2026 ? »</li></ul><p>Si vous nommez un organisme, l’assistant reçoit le texte des fiches et leurs sources. Pour une question plus large, il reçoit des résumés, avec le lien de chaque fiche.</p>
<h2>Avant de vous fier à la réponse</h2><ul><li>Un assistant peut se tromper ou oublier un détail. Ouvrez la fiche avant de citer un fait.</li><li>Le registre est partiel. Un organisme absent a pu avoir une fuite. Le risque est <a href="/methode/#risque">notre estimation</a>.</li><li>L’étiquette <a href="/methode/#a-confirmer">« À confirmer »</a> signale une attaque établie, sans que l’on sache si des données ont été volées.</li><li>N’écrivez pas vos données personnelles. L’éditeur de votre assistant traite la conversation selon ses propres règles. Nous recevons seulement la recherche, et nous ne l’enregistrons pas. <a href="/mentions-legales/#donnees">Vos données</a></li><li>Pour suivre les services que vous utilisez, passez par <a href="/#suivi">Mes services</a> : la liste reste dans votre navigateur.</li></ul></article>`
        .replace(/ (?=[?!»]|[:;] )/g, "\u00a0")
        .replaceAll("« ", "«\u00a0"),
  };
}
