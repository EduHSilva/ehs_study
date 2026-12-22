# syntax=docker/dockerfile:1

# --------------------------------------------------
# BUILD - SPA Vue (web/)
# --------------------------------------------------
FROM node:22-alpine AS build

WORKDIR /app

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./

# O nginx dos microservices publica este container em /app/study/.
# VITE_API_BASE_URL="/" usa a mesma origem: /users, /tasks e /study passam
# pelo nginx -> gateway sem precisar de host/porta fixos.
ARG VITE_BASE_PATH=/app/study/
ARG VITE_API_BASE_URL=/
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_GOOGLE_DRIVE_CLIENT_ID=
ARG VITE_GOOGLE_DRIVE_API_KEY=
ARG VITE_GOOGLE_DRIVE_APP_ID=

ENV VITE_BASE_PATH=$VITE_BASE_PATH
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
ENV VITE_GOOGLE_DRIVE_CLIENT_ID=$VITE_GOOGLE_DRIVE_CLIENT_ID
ENV VITE_GOOGLE_DRIVE_API_KEY=$VITE_GOOGLE_DRIVE_API_KEY
ENV VITE_GOOGLE_DRIVE_APP_ID=$VITE_GOOGLE_DRIVE_APP_ID

RUN npm run build

# --------------------------------------------------
# RUNTIME - nginx estático
# --------------------------------------------------
FROM nginx:1.28-alpine AS runtime

COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html/app/study

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/app/study/ || exit 1
