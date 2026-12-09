# Arquivos (Storage) do Supabase no Railway. Contexto de build: a raiz do repositório.
# Mesma versão do local, guardando no volume do serviço em /mnt. Variáveis do serviço:
# DATABASE_URL, ANON_KEY, SERVICE_KEY e AUTH_JWT_SECRET.

# public.ecr.aws/supabase/storage-api:v1.98.8
FROM public.ecr.aws/supabase/storage-api:v1.98.8@sha256:67aa2fc7c589be6aa7d6508d700c654581691f11ac8f0e501994d58d56b33fbe

# Limite de 50 MiB, como no supabase/config.toml. O link assinado de envio vale 2 h, como no
# Supabase hospedado. "::" escuta em IPv4 e IPv6 da rede interna.
ENV STORAGE_BACKEND=file \
    FILE_STORAGE_BACKEND_PATH=/mnt \
    TENANT_ID=stub \
    GLOBAL_S3_BUCKET=stub \
    STORAGE_S3_REGION=local \
    FILE_SIZE_LIMIT=52428800 \
    UPLOAD_FILE_SIZE_LIMIT=52428800 \
    UPLOAD_FILE_SIZE_LIMIT_STANDARD=52428800 \
    ENABLE_IMAGE_TRANSFORMATION=false \
    IMAGE_TRANSFORMATION_ENABLED=false \
    S3_PROTOCOL_ENABLED=false \
    VECTOR_ENABLED=false \
    TUS_URL_PATH=/storage/v1/upload/resumable \
    SIGNED_UPLOAD_URL_EXPIRATION_TIME=7200 \
    AUTH_JWT_ALGORITHM=HS256 \
    SERVER_HOST=:: \
    SERVER_PORT=5000 \
    PORT=5000
