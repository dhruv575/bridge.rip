FROM eclipse-temurin:25-jre AS java
FROM node:24-bookworm-slim
COPY --from=java /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="/opt/java/openjdk/bin:${PATH}"
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
ARG SIGNAL_VERSION=0.14.10
RUN curl -fL https://github.com/AsamK/signal-cli/releases/download/v${SIGNAL_VERSION}/signal-cli-${SIGNAL_VERSION}.tar.gz -o /tmp/signal.tar.gz && tar -xzf /tmp/signal.tar.gz -C /opt && rm /tmp/signal.tar.gz
ENV SIGNAL_CLI_BIN=/opt/signal-cli-0.14.10/bin/signal-cli
WORKDIR /app
COPY package*.json ./
COPY vendor ./vendor
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html ./
COPY server ./server
COPY src ./src
COPY public ./public
RUN npx vite build
ENV NODE_ENV=production HOST=0.0.0.0 DATA_DIR=/data PORT=4310
EXPOSE 4310
CMD ["node","--import","tsx","server/index.ts"]
