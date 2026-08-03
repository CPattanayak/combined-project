FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

ARG ORDER_MF_PUBLIC_URL
ARG SHELL_URL
ENV ORDER_MF_PUBLIC_URL=$ORDER_MF_PUBLIC_URL
ENV SHELL_URL=$SHELL_URL

RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
