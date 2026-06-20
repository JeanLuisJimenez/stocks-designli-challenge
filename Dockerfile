FROM node:22-alpine

WORKDIR /app

RUN npm install -g expo-cli@latest

COPY package.json package-lock.json* ./

RUN npm install

COPY . .

EXPOSE 8081 19000 19001 19002

ENV EXPO_DEVTOOLS_LISTEN_ADDRESS=0.0.0.0

CMD ["npx", "expo", "start", "--web", "--host", "lan"]
