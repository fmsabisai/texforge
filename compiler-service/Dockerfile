# TeXForge compiler service: full TeX Live + a small Node.js compile API.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

FROM texlive/texlive:latest-full

# Pygments for minted, fontconfig for system fonts used by XeLaTeX/LuaLaTeX.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3-pygments fontconfig ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && fc-cache -f >/dev/null 2>&1 || true

# Node runtime copied from the official image (no distro Node needed).
COPY --from=deps /usr/local/bin/node /usr/local/bin/node

# Unprivileged user that runs every compile.
RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin texforge

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

# Pre-build the LuaLaTeX font cache so the first lualatex job is not slow.
ENV HOME=/home/texforge TEXMFVAR=/home/texforge/.texlive/texmf-var
USER texforge
RUN luaotfload-tool --update >/dev/null 2>&1 || true

ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["node", "src/server.js"]
