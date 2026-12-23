# syntax=docker/dockerfile:1

# ---- 1. Compilar la interfaz web (React + Vite) ----
FROM node:24-alpine AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
ARG BUILD_ID=local
ENV BUILD_ID=$BUILD_ID
RUN npm run build

# ---- 2. Solo dependencias de producción del servidor ----
FROM node:24-alpine AS server-deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# ---- 3. Imagen final ----
FROM node:24-alpine
# su-exec permite arrancar como root solo para ajustar los permisos de /data y luego
# ejecutar el servidor con el usuario sin privilegios "node".
RUN apk add --no-cache su-exec
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/data \
    WEB_DIR=/app/web/dist \
    TZ=Europe/Madrid \
    APP_TZ=Europe/Madrid
WORKDIR /app
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server/package.json ./server/package.json
COPY server/src ./server/src
COPY server/scripts ./server/scripts
COPY --from=web /app/web/dist ./web/dist
COPY docker-entrypoint.sh /usr/local/bin/appcasa-entrypoint
RUN chmod +x /usr/local/bin/appcasa-entrypoint \
 && mkdir -p /data \
 && chown -R node:node /data /app
# El contenedor arranca como root solo para ejecutar el entrypoint: este ajusta el
# propietario de /data (la carpeta del NAS puede pertenecer a otro usuario) y baja
# a "node" antes de lanzar el servidor. Si no se puede cambiar el propietario, sigue como root.
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
ENTRYPOINT ["appcasa-entrypoint"]
CMD ["node", "server/src/index.js"]
