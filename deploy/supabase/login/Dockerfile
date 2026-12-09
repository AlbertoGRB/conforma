# Login (GoTrue) do Supabase no Railway. Contexto de build: a raiz do repositório.
# Mesma versão e os mesmos ajustes do Auth local (supabase/config.toml). O que muda por ambiente
# (endereços, banco, segredo do JWT e SMTP) entra pelas variáveis do serviço.

# public.ecr.aws/supabase/gotrue:v2.198.0
FROM public.ecr.aws/supabase/gotrue:v2.198.0@sha256:ba8c0c82c574756c835c696df2a2c698020cc408a42034013d3712e34de7964d

# Host vazio: escuta em todas as interfaces, IPv4 e IPv6 da rede interna.
ENV GOTRUE_API_HOST="" \
    GOTRUE_API_PORT=9999 \
    PORT=9999 \
    GOTRUE_DB_DRIVER=postgres \
    GOTRUE_DB_MAX_POOL_SIZE=10 \
    GOTRUE_DISABLE_SIGNUP=false \
    GOTRUE_JWT_ADMIN_ROLES=service_role \
    GOTRUE_JWT_AUD=authenticated \
    GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
    GOTRUE_JWT_EXP=3600 \
    GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
    GOTRUE_EXTERNAL_PHONE_ENABLED=false \
    GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=false \
    GOTRUE_MAILER_AUTOCONFIRM=false \
    GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED=true \
    GOTRUE_MAILER_OTP_EXP=3600 \
    GOTRUE_MAILER_OTP_LENGTH=6 \
    GOTRUE_MAILER_SUBJECTS_CONFIRMATION="Confirme seu e-mail no Conforma" \
    GOTRUE_MAILER_SUBJECTS_RECOVERY="Troque sua senha do Conforma" \
    GOTRUE_SMTP_MAX_FREQUENCY=1s \
    GOTRUE_RATE_LIMIT_EMAIL_SENT=100 \
    GOTRUE_RATE_LIMIT_TOKEN_REFRESH=150 \
    GOTRUE_RATE_LIMIT_VERIFY=300 \
    GOTRUE_RATE_LIMIT_OTP=300 \
    GOTRUE_PASSWORD_MIN_LENGTH=10 \
    GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true \
    GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=10 \
    GOTRUE_SECURITY_MANUAL_LINKING_ENABLED=false \
    GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION=false

CMD ["auth"]
