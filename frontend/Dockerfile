# =============================================================
#  FRONTEND Dockerfile — Angular build + Nginx serve (multi-stage)
# =============================================================

# -------- STAGE 1: BUILD (Node) --------
FROM node:22-alpine AS build

WORKDIR /app

ENV HTTP_PROXY=http://10.60.235.11:3128
ENV HTTPS_PROXY=http://10.60.235.11:3128

# Copy manifest trước để cache layer cài deps.
COPY package*.json ./

# npm ci nếu có package-lock.json; ở đây chưa có lock nên dùng npm install.
RUN npm install

# Copy toàn bộ source còn lại.
COPY . .

# Build production (defaultConfiguration = production trong angular.json).
RUN npm run build


# -------- STAGE 2: SERVE (Nginx) --------
FROM nginx:alpine

# Đè config mặc định bằng config của chúng ta (có proxy /api -> backend).
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy static files TỪ stage build. Angular 17+ build ra thư mục .../browser
COPY --from=build /app/dist/hello-frontend/browser /usr/share/nginx/html

EXPOSE 80

# Image nginx đã có sẵn CMD khởi động nginx, không cần khai báo thêm.
