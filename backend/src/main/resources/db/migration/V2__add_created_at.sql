-- V2: thêm cột created_at để minh họa "evolve schema" qua migration.
-- Đây chính là điểm mạnh của Flyway: thay đổi schema được version hóa,
-- chạy tuần tự, và tái lập được trên mọi môi trường (dev/staging/prod).

ALTER TABLE todo
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT now();
