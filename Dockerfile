FROM node:24-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

FROM base AS build
WORKDIR /app
COPY . /app

RUN corepack enable
RUN apk add --no-cache python3 alpine-sdk

RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile

RUN pnpm deploy --filter=@imput/cobalt-api --prod /prod/api

FROM base AS api
WORKDIR /app

# Cobalt API and YouTube's trusted-session generator run in the same
# container so both make outbound requests from the same public IP.
RUN apk add --no-cache \
      python3 \
      py3-pip \
      xvfb \
      nss \
      freetype \
      harfbuzz \
      ca-certificates \
      ttf-freefont \
      chromium \
      git

RUN git clone --depth 1 https://github.com/imputnet/yt-session-generator.git /opt/yt-session-generator \
    && python3 -m venv /opt/yt-session-generator/venv \
    && /opt/yt-session-generator/venv/bin/pip install --no-cache-dir -r /opt/yt-session-generator/requirements.txt

COPY --from=build --chown=node:node /prod/api /app
COPY start.sh /app/start.sh

ENV YOUTUBE_SESSION_SERVER=http://127.0.0.1:8080
ENV YOUTUBE_SESSION_FORCE=1
# Enable YouTube HLS to reduce partial downloads on long videos.
ENV ENABLE_DEPRECATED_YOUTUBE_HLS=always
# Allow videos up to 12 hours; actual download still depends on YouTube access and host limits.
ENV DURATION_LIMIT=43200
ENV DISPLAY=:99
ENV CHROME_BIN=/usr/bin/chromium-browser

RUN chmod +x /app/start.sh

USER root
EXPOSE 9000
CMD ["/app/start.sh"]
