# Build image vs Run image — chọn base image cho từng stage

Ý tưởng cốt lõi của **multi-stage build**:

> Image để **BUILD** thì cần đầy đủ công cụ (compiler, SDK, package manager) → **NẶNG**.
> Image để **RUN** thì chỉ cần thứ tối thiểu để chạy artifact → **NHẸ**.
>
> Stage cuối cùng mới là image thật sự được ship. Mọi thứ ở các stage trước
> chỉ tồn tại lúc build rồi bị bỏ đi — không nằm trong image kết quả.

---

## 1. Backend (Java + Maven)

| Bước | Image dùng | Vì sao | Có gì bên trong |
|------|-----------|--------|-----------------|
| **BUILD** | `maven:3.9-eclipse-temurin-17` | Cần Maven + **JDK** để biên dịch `.java` → `.class` → đóng gói `app.jar` | Maven, JDK 17 (có `javac`), toàn bộ dependency tải về |
| **RUN** | `eclipse-temurin:17-jre` | Chạy 1 file `.jar` chỉ cần **JRE**, không cần compiler hay Maven | JRE 17 (chỉ `java`), không có `javac`, không có Maven |

**Nguyên tắc:** Build cần **JDK** (Java Development Kit). Run chỉ cần **JRE** (Java Runtime Environment).
JDK = JRE + công cụ phát triển (compiler...). Khi đã có jar rồi thì không cần phần "Development" nữa.

```dockerfile
# STAGE BUILD — nặng, có JDK + Maven
FROM maven:3.9-eclipse-temurin-17 AS build
...
RUN mvn clean package -DskipTests        # tạo ra target/app.jar

# STAGE RUN — nhẹ, chỉ JRE
FROM eclipse-temurin:17-jre
COPY --from=build /app/target/app.jar app.jar   # chỉ lấy jar sang
ENTRYPOINT ["java", "-jar", "app.jar"]
```

---

## 2. Frontend (Angular)

| Bước | Image dùng | Vì sao | Có gì bên trong |
|------|-----------|--------|-----------------|
| **BUILD** | `node:22-alpine` | Cần **Node + npm** để cài deps và chạy `ng build` ra file tĩnh (HTML/JS/CSS) | Node 22, npm, toàn bộ `node_modules` (rất nặng) |
| **RUN** | `nginx:alpine` | Khi đã có file tĩnh rồi, chỉ cần **web server** để phục vụ chúng. Không cần Node | Nginx (web server gọn nhẹ), KHÔNG có Node, KHÔNG có node_modules |

**Nguyên tắc:** Build cần **Node** (để biên dịch/bundle). Run chỉ cần **web server** (nginx) để serve mấy file HTML/JS/CSS tĩnh.
Sau khi build xong, Node hoàn toàn vô dụng cho việc chạy → bỏ đi.

```dockerfile
# STAGE BUILD — nặng, có Node + node_modules
FROM node:22-alpine AS build
...
RUN npm run build                        # tạo ra dist/.../browser (file tĩnh)

# STAGE RUN — nhẹ, chỉ nginx
FROM nginx:alpine
COPY --from=build /app/dist/hello-frontend/browser /usr/share/nginx/html   # chỉ lấy file tĩnh
# nginx tự chạy, không cần CMD
```

---

## 3. So sánh kích thước (đo thực tế trên dự án này)

| Service | Nếu KHÔNG tách stage (ước tính) | Có multi-stage (thực tế) |
|---------|--------------------------------|--------------------------|
| Frontend | ~1 GB (kèm Node + node_modules) | **91.9 MB** (chỉ nginx + static) |
| Backend | ~700 MB (kèm Maven + JDK) | **485 MB** (chỉ JRE + jar) |

> Frontend hưởng lợi rõ nhất vì bỏ được toàn bộ `node_modules` + Node runtime.

---

## 4. Quy tắc chung để nhớ

```
BUILD stage  →  image có ĐẦY ĐỦ công cụ phát triển  (JDK, Node, SDK, compiler)
RUN   stage  →  image CHỈ CÓ runtime tối thiểu       (JRE, nginx, web server)

   Cầu nối giữa 2 stage:  COPY --from=build <artifact> <đích>
   (chỉ mang artifact đã build sang, bỏ lại toàn bộ công cụ build)
```

**Cách tự hỏi khi chọn base image cho stage RUN:**
"Để *chạy* thứ này, tối thiểu cần gì?" — chỉ cài đúng cái đó, không hơn.

| Loại app | Build cần | Run chỉ cần |
|----------|-----------|-------------|
| Java jar | JDK + Maven/Gradle | JRE |
| Angular/React/Vue | Node + npm | nginx (web server tĩnh) |
| Go | Go toolchain | base trống (`scratch`) hoặc `alpine` — Go ra binary tĩnh |
| Python | thường giống nhau | `python-slim` (Python là interpreter, cần lúc chạy) |

> Lưu ý: không phải mọi ngôn ngữ đều tách được như Java/Node. Python/Node-SSR
> cần runtime lúc chạy nên stage run vẫn phải có interpreter — nhưng vẫn nên
> dùng bản `-slim`/`-alpine` và bỏ dev dependencies.
