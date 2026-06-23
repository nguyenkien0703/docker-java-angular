# =============================================================
#  BACKEND Dockerfile — Spring Boot + Maven (multi-stage)
# =============================================================

# -------- STAGE 1: BUILD --------
# Dùng image có sẵn Maven + JDK 17 để biên dịch ra app.jar
FROM maven:3.9-eclipse-temurin-17 AS build

WORKDIR /app

# Copy riêng pom.xml trước để cache layer dependency.
# Đổi code Java sẽ KHÔNG làm tải lại deps (chỉ tải lại khi pom.xml đổi).
COPY pom.xml .
RUN mvn dependency:go-offline

# Giờ mới copy source code.
COPY src ./src

# Build ra jar, bỏ test cho nhanh khi thực hành.
RUN mvn clean package -DskipTests


# -------- STAGE 2: RUNTIME --------
# Image gọn chỉ chứa JRE 17 + file jar đã build.
FROM eclipse-temurin:17-jre

WORKDIR /app

# Copy jar TỪ stage build. finalName trong pom.xml là "app" => target/app.jar
COPY --from=build /app/target/app.jar app.jar

# Cổng Spring Boot mặc định (mang tính tài liệu).
EXPOSE 8080

# Lệnh chạy khi container start (dạng exec — nhận tín hiệu dừng tốt hơn).
ENTRYPOINT ["java", "-jar", "app.jar"]
