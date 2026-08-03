# PROD image — two stages:
#   1) "build" installs deps and runs webpack in production mode
#   2) final image only contains the small, static, already-built files,
#      served by nginx (lightweight, fast, no Node.js needed at runtime)

FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

# These ARGs are passed in at "docker build --build-arg ..." time (see
# README for the exact command) and become environment variables that
# webpack.prod.js reads to bake the correct URLs into the built files.
ARG SHELL_PUBLIC_URL
ARG PRODUCT_MF_URL
ARG ORDER_MF_URL
ENV SHELL_PUBLIC_URL=$SHELL_PUBLIC_URL
ENV PRODUCT_MF_URL=$PRODUCT_MF_URL
ENV ORDER_MF_URL=$ORDER_MF_URL

RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
