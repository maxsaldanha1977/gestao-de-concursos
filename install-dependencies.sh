#!/bin/sh
set -eu

# O volume node_modules é independente do código montado em /app.
marker=node_modules/.dependencies.sha256
runtime=$(node -p 'JSON.stringify([process.version, process.platform, process.arch])')
npm_version=$(npm --version)
manifests=$(sha256sum package.json package-lock.json)
signature=$(printf '%s\n' "$runtime" "$npm_version" "$manifests" | sha256sum)
if [ -f node_modules/.package-lock.json ] && [ -x "node_modules/.bin/$1" ] &&
   [ "$(cat "$marker" 2>/dev/null || true)" = "$signature" ]; then
  echo "Dependências npm atualizadas. Reutilizando o volume."
  exit 0
fi

npm ci
mkdir -p node_modules
printf '%s\n' "$signature" > "$marker"
