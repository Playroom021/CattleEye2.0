FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV NODE_ENV=production
USER node
EXPOSE 5000
CMD ["node", "server.js"]
