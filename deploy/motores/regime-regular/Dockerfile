# syntax=docker/dockerfile:1
#
# Motor oficial do regime regular (CBS/IBS), compilado da tag da Receita.
# Contexto de build: deploy/motores (precisa do versao.env).
#   docker build -f deploy/motores/regime-regular/Dockerfile deploy/motores
# Estágios: construcao -> teste (opcional) e construcao -> runtime (padrão).

# eclipse-temurin:25-jdk-noble
FROM eclipse-temurin:25-jdk-noble@sha256:4ddc1a8bdaf283421df5487411aff10b797ccf1e06a339041005114c8f489b5c AS construcao

ARG TAG=""
ARG COMMIT=""

RUN apt-get update \
    && apt-get install -y --no-install-recommends git curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY versao.env /versao.env

WORKDIR /fonte

# Baixa o commit fixado em versao.env. A tag é só o nome da versão: em 25/11/2026 a Receita
# republicou a 1.7.2 apontando para outro commit, e o que foi testado é o commit.
RUN set -eu; \
    . /versao.env; \
    tag="${TAG:-$REGIME_REGULAR_TAG}"; \
    esperado="${COMMIT:-$REGIME_REGULAR_COMMIT}"; \
    git init --quiet .; \
    git fetch --quiet --depth 1 \
      https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git "$esperado"; \
    git checkout --quiet FETCH_HEAD; \
    real="$(git rev-parse HEAD)"; \
    if [ "$real" != "$esperado" ]; then \
      echo "ERRO: o commit baixado é $real, esperado $esperado" >&2; \
      exit 1; \
    fi; \
    printf 'tag=%s\ncommit=%s\n' "$tag" "$real" > /VERSAO; \
    rm -rf .git

# Jar e banco. O banco é gerado aqui pelo Flyway, para o runtime ficar só leitura.
RUN set -eu; \
    chmod +x mvnw; \
    mkdir -p calculadora/db; \
    ./mvnw -B -ntp -DskipTests package; \
    ./mvnw -B -ntp flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf; \
    test -s calculadora/db/calculadora-pro.db; \
    test -s target/api-regime-geral.jar

# Testes oficiais do motor (CI). Não faz parte do runtime.
FROM construcao AS teste
RUN ./mvnw -B -ntp test

# eclipse-temurin:25-jre-noble
FROM eclipse-temurin:25-jre-noble@sha256:f3dd0838e69b881cc382237d5901e74ae3705b1056ad964b2e0e523b174fef99 AS runtime

ARG TAG=""
ARG COMMIT=""

LABEL org.opencontainers.image.title="motor-regime-regular" \
      org.opencontainers.image.description="Calculadora RTC, regime regular (CBS/IBS), da Receita Federal" \
      org.opencontainers.image.source="https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${TAG}" \
      org.opencontainers.image.revision="${COMMIT}"

RUN groupadd --gid 10001 motor \
    && useradd --uid 10001 --gid 10001 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin motor

WORKDIR /app
RUN mkdir -p /app/calculadora/db

COPY --from=construcao --chmod=0444 /fonte/target/api-regime-geral.jar /app/app.jar
COPY --from=construcao --chmod=0444 /fonte/calculadora/db/calculadora-pro.db /app/calculadora/db/calculadora-pro.db
COPY --from=construcao --chmod=0444 /fonte/LICENSE /app/LICENSE
COPY --from=construcao --chmod=0444 /VERSAO /app/VERSAO

ENV SPRING_PROFILES_ACTIVE=offline \
    MANAGEMENT_SERVER_PORT=9101 \
    MANAGEMENT_SERVER_ADDRESS=127.0.0.1 \
    LOGGING_LEVEL_BR_GOV_SERPRO_RTC_DOMAIN_SERVICE_XML=OFF

USER 10001:10001

EXPOSE 8080

# Sem curl na imagem: pede a versão pelo /dev/tcp do bash.
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /api/calculadora/dados-abertos/versao HTTP/1.0\r\nHost: localhost\r\n\r\n' >&3 && head -n1 <&3 | grep -q ' 200 '"]

# Idioma e fuso do Brasil: sem isso a JVM do container responde as validações em inglês e o golden diverge.
ENTRYPOINT ["java", "-Duser.language=pt", "-Duser.country=BR", "-Duser.timezone=America/Sao_Paulo", "-Xmx768m", "-XX:+ExitOnOutOfMemoryError", "-Djava.io.tmpdir=/tmp", "--enable-native-access=ALL-UNNAMED", "-jar", "/app/app.jar"]
