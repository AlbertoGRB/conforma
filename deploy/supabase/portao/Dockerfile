# Portão público do Supabase no Railway (Caddy). Contexto de build: a raiz do repositório.
# Variáveis do serviço: ANON_KEY e SERVICE_ROLE_KEY (segredos, gerados na criação), LOGIN_URL,
# CONSULTAS_URL e ARQUIVOS_URL (endereços da rede interna).

# caddy:2.11.9-alpine
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

COPY deploy/supabase/portao/Caddyfile /etc/caddy/Caddyfile
COPY supabase/templates /srv/modelos

ENV PORT=8000

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
