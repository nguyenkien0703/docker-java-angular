package com.savameta.hello;

import org.springframework.data.jpa.repository.JpaRepository;

// JpaRepository<Todo, Long> tự cung cấp sẵn: findAll, findById, save, deleteById...
// Không cần viết SQL — Spring Data sinh implementation lúc runtime.
public interface TodoRepository extends JpaRepository<Todo, Long> {
}
