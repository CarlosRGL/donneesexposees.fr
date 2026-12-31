FROM node:24-alpine
RUN apk add --no-cache python3 ca-certificates
WORKDIR /app
COPY package.json ./
COPY public/ public/
COPY scripts/build.js scripts/pages.js scripts/guides.js scripts/bilan.js scripts/failles.js scripts/presse.js scripts/pied.js scripts/contact.js scripts/alerte.js scripts/visites.js scripts/indexnow.js scripts/connecter.js scripts/mcp.js scripts/server.js scripts/collect.py scripts/
COPY data/approved.json data/organismes.json data/cnil.json data/cnil-stats.json data/sanctions.json data/failles.json data/failles-2026.json data/logiciels.json data/assistants.json data/
RUN mkdir -p /state /app/dist && chown node:node /state /app/dist
USER node
# SITE_URL est à donner au lancement : l'adresse du site, en https.
ENV NODE_ENV=production STATE_DIR=/state HOST=0.0.0.0 PORT=8080 COLLECT=0 INDEXNOW=0
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD node -e "fetch('http://127.0.0.1:8080/data/incidents.json').then(r=>r.json()).then(x=>{if(!x.length)process.exit(1)})"
CMD ["sh","-c","node scripts/build.js && exec node scripts/server.js"]
