# One Render web service hosts the Next.js experience and FastAPI engine.
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    NEXT_PUBLIC_API_BASE_URL=/api/v1 \
    REACHLINE_API_INTERNAL_URL=http://127.0.0.1:8000/api/v1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/apps/api

# Python runs the existing FastAPI decision engine in the same container.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}"

# Install only runtime API dependencies.
WORKDIR /app
COPY apps/api/requirements-prod.txt ./apps/api/requirements-prod.txt
RUN pip install --no-cache-dir -r ./apps/api/requirements-prod.txt
COPY apps/api/reachline_api ./apps/api/reachline_api

# Build the Next.js frontend. The browser calls /api/v1 on the same origin;
# Next.js rewrites those requests to the local FastAPI process.
WORKDIR /app/apps/web
COPY apps/web/package.json ./package.json
COPY apps/web/next.config.ts ./next.config.ts
COPY apps/web/tsconfig.json ./tsconfig.json
COPY apps/web/next-env.d.ts ./next-env.d.ts
COPY apps/web/src ./src
COPY apps/web/public ./public
RUN npm install --no-audit --no-fund \
    && npm run build

WORKDIR /app
COPY start.mjs ./start.mjs
EXPOSE 10000
CMD ["node", "/app/start.mjs"]
