# Docker Practice — Todo App (Angular + Spring Boot + Postgres)

Một ứng dụng todolist CRUD đầy đủ, đóng gói bằng Docker, dùng để thực hành:
multi-stage build, networking giữa container, Postgres + volume, và database migration với Flyway.

---

## 1. Kiến trúc

```
            ┌─────────────────────────── Docker network (nội bộ) ───────────────────────────┐
            │                                                                                │
 Browser ──▶│  frontend (nginx)  ──/api/*──▶  backend (Spring Boot)  ──JDBC──▶  db (Postgres)│
   :8080    │     :80                            :8080                           :5432        │
            │   serve static                  CRUD + Flyway                  data + history   │
            │   + proxy /api                  + JPA validate                 (volume pgdata)  │
            └────────────────────────────────────────────────────────────────────────────────┘

Chỉ frontend lộ cổng ra host (8080:80). backend và db ẩn hoàn toàn trong mạng Docker.
```

**3 tầng, 3 container:**

| Service | Image (run) | Vai trò | Lộ ra host? |
|---------|-------------|---------|-------------|
| `frontend` | `nginx:alpine` | Serve static Angular + proxy `/api` sang backend | ✅ `8080:80` |
| `backend` | `eclipse-temurin:17-jre` | REST API CRUD, chạy migration, nói chuyện với DB | ❌ nội bộ |
| `db` | `postgres:16-alpine` | Lưu dữ liệu (qua volume) | ❌ nội bộ |

> Vì sao chỉ FE lộ cổng: đây là pattern bảo mật thực tế — DB và API không phơi ra Internet,
> mọi truy cập đi qua một cửa duy nhất (nginx).

---

## 2. Cấu trúc thư mục

```
docker-practice/
├── docker-compose.yml          # wiring 3 service + volume + healthcheck
├── README.md                   # file này
├── IMAGES.md                   # giải thích build image vs run image
│
├── backend/                    # Spring Boot + Maven
│   ├── Dockerfile              # multi-stage: maven(JDK) build -> JRE run
│   ├── .dockerignore
│   ├── pom.xml                 # web, data-jpa, postgresql, flyway
│   └── src/main/
│       ├── java/com/savameta/hello/
│       │   ├── HelloApplication.java   # entrypoint Spring Boot
│       │   ├── HelloController.java     # GET /api/hello (demo cũ)
│       │   ├── Todo.java                # @Entity (id, title, completed, createdAt)
│       │   ├── TodoRepository.java      # JpaRepository -> CRUD sẵn có
│       │   └── TodoController.java       # REST CRUD /api/todos
│       └── resources/
│           ├── application.properties    # config DB qua ENV + flyway + ddl validate
│           └── db/migration/
│               ├── V1__create_todo.sql       # tạo bảng todo
│               └── V2__add_created_at.sql     # thêm cột created_at
│
└── frontend/                   # Angular 18
    ├── Dockerfile              # multi-stage: node build -> nginx serve
    ├── .dockerignore
    ├── nginx.conf              # serve static + proxy /api -> backend:8080
    ├── package.json
    ├── angular.json
    ├── tsconfig.json
    └── src/
        ├── index.html
        └── main.ts             # UI todolist (list/add/toggle/delete)
```

---

## 3. Luồng một request (ví dụ tạo todo)

```
1. Browser  POST http://localhost:8080/api/todos  {title, completed}
2. nginx    khớp "location /api/" -> proxy_pass http://backend:8080
            ("backend" resolve qua Docker DNS thành IP container backend)
3. backend  TodoController.create() -> repo.save() (Spring Data JPA)
4. JPA      sinh SQL INSERT -> gửi qua JDBC tới db:5432
5. Postgres ghi row vào bảng todo (đã được Flyway tạo từ trước)
6. Trả ngược JSON về tới browser
```

---

## 4. CRUD API

Base URL (qua nginx): `http://localhost:8080/api/todos`

| Method | Path | Mô tả | Body |
|--------|------|-------|------|
| GET | `/api/todos` | Lấy tất cả | — |
| GET | `/api/todos/{id}` | Lấy 1 | — |
| POST | `/api/todos` | Tạo mới | `{"title":"...","completed":false}` |
| PUT | `/api/todos/{id}` | Cập nhật | `{"title":"...","completed":true}` |
| DELETE | `/api/todos/{id}` | Xóa | — |

---

## 5. Database & Migration (Flyway)

**Phân vai schema:**
- **Flyway** = làm chủ schema. Mỗi thay đổi = 1 file `V{n}__{mô_tả}.sql` trong `backend/src/main/resources/db/migration/`.
- **Hibernate** = chỉ `validate` (đối chiếu Entity với bảng thật lúc start). KHÔNG tự sửa schema.

**Flyway hoạt động thế nào:**
- Lúc backend start, Flyway quét thư mục `db/migration`, chạy các file *chưa chạy* theo thứ tự version.
- Ghi lại lịch sử vào bảng `flyway_schema_history` (mỗi file chỉ chạy đúng 1 lần).

**Quy tắc vàng:** file migration đã chạy là **bất biến** — đừng sửa nội dung (checksum đổi → Flyway báo lỗi).
Muốn đổi schema thì luôn tạo file `V` mới.

**Thêm migration mới:**
```
1. Tạo backend/src/main/resources/db/migration/V3__<mô_tả>.sql
2. Nếu đổi cấu trúc bảng -> cập nhật Entity Todo.java cho khớp (vì ddl-auto=validate)
3. docker compose up --build   (Flyway tự chạy V3)
```

---

## 6. Cấu hình qua biến môi trường (12-factor)

`backend` đọc kết nối DB từ ENV (set trong `docker-compose.yml`), không hardcode:

| ENV | Giá trị trong compose |
|-----|----------------------|
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://db:5432/todo` |
| `SPRING_DATASOURCE_USERNAME` | `todo` |
| `SPRING_DATASOURCE_PASSWORD` | `todo` |

> Cùng một image backend chạy được nhiều môi trường (dev/staging/prod) chỉ bằng đổi ENV.

---

## 7. Khởi động đúng thứ tự (healthcheck)

`db` có healthcheck (`pg_isready`). `backend` khai báo:
```yaml
depends_on:
  db:
    condition: service_healthy
```
→ backend chỉ start khi Postgres THỰC SỰ sẵn sàng nhận kết nối, tránh crash vì DB chưa lên.
(`depends_on` thường chỉ đợi container *start*, không đợi *sẵn sàng*.)

---

## 8. Persistence (volume)

```yaml
volumes:
  pgdata:          # named volume
```
Data Postgres nằm trong volume `pgdata`, tách khỏi vòng đời container:
- `docker compose down` → xóa container, **GIỮ** data.
- `docker compose down -v` → xóa luôn volume → **MẤT** data.

---

## 9. Các lệnh thường dùng

```bash
cd docker-practice

# Build + chạy toàn bộ stack, rồi mở http://localhost:8080
docker compose up --build

# Chạy nền
docker compose up -d --build

# Xem log (theo dõi realtime)
docker compose logs -f backend

# Dừng & xóa container (GIỮ data)
docker compose down

# Dừng & xóa cả data
docker compose down -v

# Vào psql trong container db
docker compose exec db psql -U todo -d todo

# Xem lịch sử migration
docker compose exec db psql -U todo -d todo -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;"

# Test nhanh CRUD bằng curl
curl -s -X POST http://localhost:8080/api/todos -H 'Content-Type: application/json' -d '{"title":"demo","completed":false}'
curl -s http://localhost:8080/api/todos
```

---

## 10. Yêu cầu môi trường

- Docker + Docker Compose v2
- Không cần cài Java/Node/Maven trên máy — mọi thứ build bên trong container.

Xem thêm `IMAGES.md` để hiểu vì sao mỗi stage chọn base image khác nhau.
