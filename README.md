# Conforma

Confere a CBS e o IBS de cada NF-e, NFC-e e NFS-e da carteira de um escritório contábil com os motores oficiais da Calculadora RTC da Receita Federal (código MIT), aponta o que corrigir primeiro e gera o relatório com a marca do escritório.

O MVP está completo e em teste. Ainda não há versão em produção.

- Visão, escopo e LGPD: [`specs/000-visao-do-produto.md`](specs/000-visao-do-produto.md); cada feature tem a sua spec em [`specs/`](specs/)
- Como rodar e os comandos: [`docs/README.md`](docs/README.md)
- Como contribuir e as regras do código: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Prova do motor (spike, notas sintéticas): [`prova-motor/README.md`](prova-motor/README.md)

## Testar na sua máquina

Precisa do Docker Desktop aberto, do Node 24.22 e do pnpm. O Go 1.27 é opcional (só para o DANFSe da NFS-e).

```bash
pnpm install
pnpm demo            # banco, motores da Receita, worker e site; na primeira vez demora alguns minutos
```

1. Abra http://localhost:3000 e entre com `dono@aurora.test` e a senha `aurora-local-2026`. O escritório "Contábil Aurora" e os clientes são fictícios. `analista@aurora.test` e `leitura@aurora.test` usam a mesma senha.
2. Em **Importar notas**, envie o `deploy/local/saida/lote-de-demonstracao.zip`. São 28 notas sintéticas de três clientes.
3. Em menos de um minuto as notas estão analisadas. Veja o **Painel**, as **Pendências** (seis notas da Indústria Fictícia com a mesma CBS errada viram uma causa só) e a nota 1009, que aparece como faltando em **Pendências › Notas faltando** (o `pnpm demo` roda a conferência da numeração a cada minuto).
4. Abra uma nota com pendência para ver o lado a lado. Numa NFS-e da Transportes Ensaio, gere o DANFSe. Depois avise o cliente e gere o relatório em PDF.

Os e-mails que o sistema manda (confirmação de conta, convite) chegam em http://127.0.0.1:54324. Sem chave da OpenAI, o texto do aviso e o recado do relatório saem de um modelo pronto. Sem o WhatsApp conectado, o aviso sai por e-mail.

`pnpm demo --do-zero` apaga o banco local e recomeça do escritório de demonstração. `pnpm demo:parar` desliga o banco e os motores.

## Licença

O Conforma é software livre, sob a [GNU Affero General Public License 3.0](LICENSE). Quem oferecer o Conforma, modificado ou não, como serviço pela rede precisa publicar o código-fonte correspondente.

Os motores da Calculadora RTC e o gerador do DANFSe são da Receita Federal do Brasil, sob a licença MIT. As outras partes de terceiros estão no [`NOTICE`](NOTICE). O Conforma não tem vínculo com a Receita Federal.
