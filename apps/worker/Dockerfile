FROM node:20-alpine

WORKDIR /app

# Python 3 only needed if running local SQLite adapter; production uses PostgreSQL
RUN apk add --no-cache python3

COPY package.json ./
COPY packages ./packages
COPY apps/api/src/db ./apps/api/src/db
COPY apps/worker ./apps/worker

ENV NODE_ENV=production
ENV APP_TIMEZONE=Asia/Kolkata
ENV ENABLE_MOCK_PROVIDER=false

CMD ["node", "apps/worker/src/worker.mjs"]
