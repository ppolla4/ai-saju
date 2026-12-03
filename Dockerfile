# PDF 저장에 Chromium이 필요해서 Playwright 공식 이미지를 쓴다.
FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save playwright@1.65.2
COPY . .
ENV PORT=10000 TRUST_PROXY=1 DATA_DIR=/var/data/reports
EXPOSE 10000
CMD ["node", "server.js"]
