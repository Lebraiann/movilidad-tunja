# Se construye desde la raíz: docker build -f apps/api/Dockerfile .
FROM node:24-slim AS manifiestos
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/datos/package.json packages/datos/
COPY packages/shared/package.json packages/shared/

FROM manifiestos AS compilar
RUN npm ci --ignore-scripts -w @movilidad/api
COPY packages packages
COPY apps/api apps/api
RUN npm run build -w @movilidad/api

FROM manifiestos
ENV NODE_ENV=production
RUN npm ci --ignore-scripts --omit=dev -w @movilidad/api && npm cache clean --force
COPY data data
COPY --from=compilar /app/apps/api/dist apps/api/dist
USER node
WORKDIR /app/apps/api
CMD ["node", "dist/main.js"]
