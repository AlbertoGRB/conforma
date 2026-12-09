# Email Worker da entrada de notas

Recebe os e-mails de `<apelido>@notas.<domínio>` pelo Cloudflare Email Routing, assina o e-mail cru
com HMAC-SHA256 e entrega ao webhook `POST /api/v1/webhooks/email`. Não abre o e-mail: quem lê os
anexos `.xml` e `.zip` é o servidor.

## Publicar (manual, não faz parte do CI)

1. O `WEBHOOK_URL` do `wrangler.toml` já aponta para `https://app.conformafiscal.com.br`; troque só se o endereço do sistema mudar.
2. Crie o segredo, o mesmo valor da variável `EMAIL_ENTRADA_SEGREDO` do servidor:
   `npx wrangler secret put SEGREDO_EMAIL`
3. `npx wrangler deploy`
4. No painel do Cloudflare, em Email Routing do domínio `notas.conformafiscal.com.br`, ative o catch-all e aponte
   a ação para "Enviar para um Worker" com `conforma-email-entrada`.

## Contrato com o servidor

- Corpo: os bytes exatos do e-mail (`message/rfc822`), até 25 MB; acima disso o Worker recusa.
- `x-conforma-para`: destinatário do envelope, em minúsculas.
- `x-conforma-carimbo`: segundos Unix; o servidor aceita até 5 minutos de diferença.
- `x-conforma-assinatura`: `sha256=` mais o HMAC-SHA256 em hex de `<carimbo>.<para>.<corpo>`.
- O servidor responde 2xx a tudo que não tem como dar certo, para o e-mail não ser reenviado; só 5xx
  e 429 fazem o Worker falhar.

## Trocar o segredo

Troque nos dois lados (servidor e `wrangler secret put`) ao mesmo tempo; entre uma troca e outra os
e-mails recebem 403 e ficam sem entrega.
