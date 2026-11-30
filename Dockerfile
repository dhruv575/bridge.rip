FROM eclipse-temurin:25-jre AS java
FROM node:24-bookworm-slim
COPY --from=java /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="/opt/java/openjdk/bin:${PATH}"
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates unzip zip && rm -rf /var/lib/apt/lists/*
ARG SIGNAL_VERSION=0.14.10
RUN curl -fL https://github.com/AsamK/signal-cli/releases/download/v${SIGNAL_VERSION}/signal-cli-${SIGNAL_VERSION}.tar.gz -o /tmp/signal.tar.gz && tar -xzf /tmp/signal.tar.gz -C /opt && rm /tmp/signal.tar.gz
# Executable libraries belong in the image, not the small, noexec /dev/shm.
# Remove the extracted resource to select libsignal's System.loadLibrary fallback.
RUN mkdir -p /opt/signal-native && \
    unzip -p /opt/signal-cli-${SIGNAL_VERSION}/lib/libsignal-client-*.jar libsignal_jni_amd64.so > /opt/signal-native/libsignal_jni.so && \
    zip -d /opt/signal-cli-${SIGNAL_VERSION}/lib/libsignal-client-*.jar libsignal_jni_amd64.so && \
    unzip -p /opt/signal-cli-${SIGNAL_VERSION}/lib/sqlite-jdbc-*.jar org/sqlite/native/Linux/x86_64/libsqlitejdbc.so > /opt/signal-native/libsqlitejdbc.so && \
    chmod 555 /opt/signal-native/*.so
ENV JAVA_TOOL_OPTIONS="-Djava.library.path=/opt/signal-native -Dorg.sqlite.lib.path=/opt/signal-native"
ENV SIGNAL_CLI_BIN=/opt/signal-cli-0.14.10/bin/signal-cli
WORKDIR /app
COPY package*.json ./
COPY packages ./packages
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html ./
COPY server ./server
COPY src ./src
COPY shared ./shared
COPY public ./public
COPY scripts/start-private.sh ./scripts/start-private.sh
COPY scripts/check-signal-runtime.ts ./scripts/check-signal-runtime.ts
RUN npx vite build
# --version does not exercise JNI; fail the build if actual initialization fails.
RUN JAVA_TOOL_OPTIONS="$JAVA_TOOL_OPTIONS -Djava.io.tmpdir=/dev/shm" $SIGNAL_CLI_BIN --config /dev/shm/signal-build-check --disable-send-log listAccounts
ENV NODE_ENV=production HOST=0.0.0.0 DATA_DIR=/data PORT=4310
EXPOSE 4310
CMD ["sh","scripts/start-private.sh"]
