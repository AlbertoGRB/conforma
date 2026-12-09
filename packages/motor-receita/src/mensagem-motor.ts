// Mensagens do motor podem trazer valor de campo do XML (o erro de padrão do XSD imprime o
// valor recusado, por exemplo um CPF mal formado). Nada disso pode sair do adaptador.

const LIMITE = 500;
const ELEMENTOS = /'(\{"[^"]*":[A-Za-z0-9_.-]+\}(,\s*)?)+'/g;
const CPF_CNPJ = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d{11,14}/g;

export function mensagemDeXml(texto: string): string {
  const faceta = /cvc-[\w.-]*valid\b/.exec(texto);
  if (faceta) {
    // Erro de valor do campo: guarda a posição e o código, descarta o resto.
    const prefixo = texto.slice(0, faceta.index + faceta[0].length);
    return limpar(`${redigirAspas(prefixo)}: valor do campo omitido`);
  }
  return limpar(redigirAspas(texto));
}

export function mensagemGeral(texto: string): string {
  return limpar(texto);
}

function redigirAspas(texto: string): string {
  const guardados: string[] = [];
  const protegido = texto.replace(ELEMENTOS, (trecho) => {
    guardados.push([...trecho.matchAll(/:([A-Za-z0-9_.-]+)}/g)].map((m) => m[1]).join(", "));
    return `@@${guardados.length - 1}@@`;
  });
  const redigido = protegido.replace(/'[^']*'/g, "[omitido]").replace(/"[^"]*"/g, "[omitido]");
  return redigido.replace(/@@(\d+)@@/g, (_t, i: string) => guardados[Number(i)] ?? "");
}

function limpar(texto: string): string {
  // eslint-disable-next-line no-control-regex
  const semControle = texto.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  const semDocumento = semControle.replace(CPF_CNPJ, "***");
  return semDocumento.length > LIMITE ? `${semDocumento.slice(0, LIMITE)}...` : semDocumento;
}
