#!/usr/bin/env bash
# Compila o gerador de DANFSe da Receita (Go, MIT) para WebAssembly, na tag e no commit fixados
# em VERSAO.json, e grava danfse.wasm e wasm_exec.js em apps/web/public/danfse/ (fora do git).
#
# Uso:
#   deploy/danfse/build.sh              compila e imprime o SHA-256
#   deploy/danfse/build.sh --conferir   compila e falha se o SHA-256 diferir do VERSAO.json (CI)
#
# Variáveis opcionais:
#   GERADOR_DIR  pasta com o clone do gerador (senão clona numa pasta temporária)
#   SAIDA        pasta de saída (padrão: apps/web/public/danfse)
#
# O build é reproduzível só com a mesma versão do Go de VERSAO.json (o script recusa outra).
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
versao="$raiz/deploy/danfse/VERSAO.json"
saida="${SAIDA:-$raiz/apps/web/public/danfse}"
conferir=0
[ "${1:-}" = "--conferir" ] && conferir=1

campo() { node -e 'console.log(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))[process.argv[2]])' "$versao" "$1"; }
repositorio="$(campo repositorio)"
tag="$(campo tag)"
commit="$(campo commit)"
go_esperado="$(campo go)"
sha_esperado="$(campo sha256)"

go_atual="$(go env GOVERSION)"
if [ "$go_atual" != "$go_esperado" ]; then
  echo "Go $go_atual, mas VERSAO.json fixa $go_esperado. O .wasm só é idêntico com a mesma versão." >&2
  exit 1
fi

fontes="${GERADOR_DIR:-}"
if [ -z "$fontes" ]; then
  fontes="$(mktemp -d)/gerador-danfse"
  git clone --quiet --depth 1 --branch "$tag" "$repositorio" "$fontes"
fi

commit_atual="$(git -C "$fontes" rev-parse "$tag^{commit}")"
if [ "$commit_atual" != "$commit" ]; then
  echo "A tag $tag aponta para $commit_atual, e VERSAO.json fixa $commit. Tag movida: pare e revise." >&2
  exit 1
fi
git -C "$fontes" checkout --quiet "$tag"

mkdir -p "$saida"
(
  cd "$fontes"
  GOOS=js GOARCH=wasm CGO_ENABLED=0 go build -trimpath -buildvcs=false \
    -ldflags="-s -w -buildid=" -o "$saida/danfse.wasm" ./cmd/danfse-wasm
)

goroot="$(go env GOROOT)"
if [ -f "$goroot/lib/wasm/wasm_exec.js" ]; then
  cp "$goroot/lib/wasm/wasm_exec.js" "$saida/wasm_exec.js"
else
  cp "$goroot/misc/wasm/wasm_exec.js" "$saida/wasm_exec.js"
fi

sha_atual="$(sha256sum "$saida/danfse.wasm" | cut -d' ' -f1)"
echo "danfse.wasm: $(wc -c < "$saida/danfse.wasm") bytes, sha256 $sha_atual"

if [ "$conferir" = 1 ] && [ "$sha_atual" != "$sha_esperado" ]; then
  echo "SHA-256 diferente do VERSAO.json ($sha_esperado). Build não reproduzível ou versão trocada." >&2
  exit 1
fi
