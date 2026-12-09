#!/usr/bin/env bash
# Sonda de CPF no log dos motores. Roda depois da suíte de integração, com os motores ainda de pé.
# Grava os logs do compose, roda o teste da sonda com MOTOR_LOGS e falha se o teste for pulado
# ou se o CPF fictício aparecer nos logs, com ou sem máscara.
# Variáveis opcionais: SAIDA (pasta dos logs), LOGS_VISIVEIS (caminhos que o teste lê, se forem
# diferentes dos de SAIDA, como no Windows).
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$raiz"
saida="${SAIDA:-${RUNNER_TEMP:-$(mktemp -d)}/logs-motores}"
mkdir -p "$saida"
compose=(docker compose --env-file deploy/motores/versao.env -f deploy/motores/compose.yml)

"${compose[@]}" logs --no-color motor-regime-regular > "$saida/regime-regular.log"
"${compose[@]}" logs --no-color motor-simples > "$saida/simples.log"
for log in regime-regular simples; do
  test -s "$saida/$log.log" || { echo "Log vazio: $log" >&2; exit 1; }
done

caminho_do_teste="${LOGS_VISIVEIS:-$saida}"
export MOTOR_LOGS="$caminho_do_teste/regime-regular.log,$caminho_do_teste/simples.log"
relatorio="$saida/sonda.json"
pnpm --filter @conforma/motor-receita exec vitest run --config vitest.integracao.config.ts \
  testes/integracao/log-e-carga.test.ts -t "não aparece no log" \
  --reporter=json --outputFile="$relatorio"

status="$(node -e '
const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
const s = r.testResults.flatMap((f) => f.assertionResults).filter((a) => a.title.includes("não aparece no log")).map((a) => a.status);
console.log(s.join(","));
' "$relatorio")"
if [ "$status" != "passed" ]; then
  echo "A sonda de CPF não passou (status: ${status:-nenhum}); teste pulado conta como falha." >&2
  exit 1
fi

# Conferência independente do teste, com e sem máscara.
while IFS= read -r cpf; do
  if grep -rqF -- "$cpf" "$saida"/*.log; then
    echo "O CPF fictício apareceu no log dos motores." >&2
    exit 1
  fi
done < <(node -e '
const s = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
console.log(s.cpf); console.log(s.cpfSemMascara);
' packages/motor-receita/testes/sonda-log.json)
echo "Sonda de CPF: passou e nenhum log traz o CPF fictício."
