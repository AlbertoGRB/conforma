# Consultas (PostgREST) do Supabase no Railway. Contexto de build: a raiz do repositório.
# Mesma versão e os mesmos ajustes do local. Variáveis do serviço: PGRST_DB_URI e PGRST_JWT_SECRET.

# public.ecr.aws/supabase/postgrest:v16.6
FROM public.ecr.aws/supabase/postgrest:v16.6@sha256:5ce030c153500fe90ba157da4da8ba99ab51d3bc7b95e071bd0b544b67a632f7

# "*" escuta em IPv4 e IPv6 da rede interna.
ENV PGRST_DB_SCHEMAS=public \
    PGRST_DB_EXTRA_SEARCH_PATH=public,extensions \
    PGRST_DB_MAX_ROWS=1000 \
    PGRST_DB_ANON_ROLE=anon \
    PGRST_SERVER_HOST="*" \
    PGRST_SERVER_PORT=3000 \
    PORT=3000

CMD ["/bin/postgrest"]
