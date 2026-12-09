# Banco do Supabase no Railway. Contexto de build: a raiz do repositório.
# Mesma imagem do banco local da CLI do Supabase, onde rodam os testes pgTAP.
# O volume do Railway entra em /var/lib/postgresql/data e já vem com um lost+found, que o initdb
# recusa; por isso os dados ficam na subpasta pgdata (PGDATA e o zz-railway.conf).
# Variáveis do serviço: POSTGRES_PASSWORD e JWT_SECRET (segredos, gerados na criação).

# public.ecr.aws/supabase/postgres:17.12.0.002
FROM public.ecr.aws/supabase/postgres:17.12.0.002@sha256:0b64586fb84124b9070525a6528616594a1aa84a75d84cd4c3d43acc8de3ba92

COPY deploy/supabase/banco/esquema.sql /etc/postgresql.schema.sql
COPY deploy/supabase/banco/zz-railway.conf /etc/postgresql-custom/conf.d/zz-railway.conf

ENV POSTGRES_USER=supabase_admin \
    POSTGRES_DB=postgres \
    POSTGRES_HOST=/var/run/postgresql \
    PGDATA=/var/lib/postgresql/data/pgdata \
    JWT_EXP=3600 \
    POSTGRES_INITDB_ARGS="--allow-group-access --locale-provider=icu --encoding=UTF-8 --icu-locale=en_US.UTF-8"

CMD ["postgres", "-D", "/etc/postgresql"]
