package com.app.order.repository;

import com.app.order.model.Order;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {
    // findById(Long) and existsById(Long) are already provided by JpaRepository.
}
