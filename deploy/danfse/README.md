# Gerador de DANFSe (WebAssembly)

O Conforma monta o DANFSe da NFS-e no navegador, com o gerador da Receita (Go, MIT) compilado para
WebAssembly. O `.wasm` tem cerca de 27,8 MiB (7,3 MiB em gzip) e **não está no git**. Esta pasta diz
qual versão é e como o arquivo chega ao deploy.

## O que está fixado

`VERSAO.json` guarda a tag, o commit, a versão do Go e o SHA-256 do `.wasm`. O build só é idêntico
com a mesma versão do Go (o `build.sh` recusa outra).

## Como gerar

```
pnpm --filter @conforma/web danfse:build
```

Isto roda `build.sh` (compila e grava `apps/web/public/danfse/danfse.wasm` e `wasm_exec.js`) e depois
`nomear.mjs`, que copia os dois com o SHA-256 no nome e grava o manifesto que a tela lê:

| Arquivo                      | Para quê                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `danfse.<sha256>.wasm`       | o gerador; o nome muda se o conteúdo mudar                                        |
| `wasm_exec.<8 do sha256>.js` | o suporte de execução do Go                                                       |
| `manifesto.json`             | `{ wasm, wasmSha256, exec }`; a tela lê este arquivo e nada mais é fixo no código |

Para conferir o SHA-256 contra o `VERSAO.json` (CI): `deploy/danfse/build.sh --conferir`. O Web Worker
também confere o SHA-256 do `.wasm` antes de instanciar, então um arquivo trocado no caminho não roda.

## Como o `.wasm` chega ao deploy (Railway)

O deploy é no Railway, que não comprime arquivo estático sozinho. Duas formas, a escolher na
integração (nada aqui configura o deploy):

1. **Build com Go no deploy.** A imagem do build instala o Go de `VERSAO.json` e roda
   `pnpm --filter @conforma/web danfse:build` antes do `next build`. O build é reproduzível, e o
   `--conferir` falha se o SHA-256 sair diferente.
2. **Artefato do CI.** O workflow compila uma vez, confere o SHA-256 com `--conferir` e publica a
   pasta `apps/web/public/danfse/` como artefato; o deploy baixa o artefato e confere o SHA-256 contra
   `VERSAO.json` antes de copiá-lo para `public/danfse/`. Evita ter o Go na imagem do deploy.

Nas duas, falta cuidar de dois pontos de infraestrutura (do `infra-railway` e do `ci-cd`):

- **Compressão.** Servir `danfse.<sha256>.wasm` com `Content-Encoding: gzip` ou `br` (7,3 MiB em vez
  de 27,8 MiB), por um proxy na frente ou por arquivo pré-comprimido.
- **Cache longo.** O nome leva o SHA-256, então `Cache-Control: public, max-age=31536000, immutable`
  vale para `/danfse/danfse.*.wasm` e `/danfse/wasm_exec.*.js`. O `manifesto.json` nunca é guardado
  (a tela o pede com `cache: "no-store"`).

## Quando o arquivo é baixado

Só quando a pessoa clica em "Abrir o DANFSe". O `.wasm` nunca entra no carregamento da página nem em
qualquer outra tela. Sem o arquivo instalado (`manifesto.json` ausente), a tela diz que o gerador não
está disponível neste ambiente e o resto da nota continua funcionando.
