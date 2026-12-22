FROM node:24-bookworm-slim

# Java runs PlantUML, Graphviz lays diagrams out, DejaVu is the font it measures with.
RUN apt-get update \
  && apt-get install -y --no-install-recommends default-jre-headless graphviz fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
# Made first, or --chmod=644 would apply to the folder too and lock it.
RUN mkdir tools
ADD --checksum=sha256:e9bc9e6b2eb715e8c0c929f3dcb5fc1923be13f37599b09c293c66d354e88686 --chmod=644 \
  https://github.com/plantuml/plantuml/releases/download/v1.2026.10/plantuml.jar tools/plantuml.jar

COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build && mkdir -p data && chown node:node data

# Settings for a small server. GROQ_API_KEY and APP_PASSWORD are set on the host, never here.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000 \
  RENDER_CONCURRENCY=1 RENDER_MAX_HEAP=256m RENDER_TIMEOUT_MS=120000
USER node
EXPOSE 10000
CMD ["node", "--import", "tsx", "server/src/index.ts"]
