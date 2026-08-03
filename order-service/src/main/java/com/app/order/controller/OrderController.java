package com.app.order.controller;

import com.app.order.dto.OrderRequest;
import com.app.order.dto.OrderUpdateRequest;
import com.app.order.model.Order;
import com.app.order.service.OrderService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService service;

    public OrderController(OrderService service) {
        this.service = service;
    }

    @GetMapping("/health")
    public ResponseEntity<String> health() {
        return ResponseEntity.ok("order-service is up");
    }

    @GetMapping
    public ResponseEntity<List<Order>> getAll() {
        return ResponseEntity.ok(service.findAll());
    }

    /** The "detail page" backend call. */
    @GetMapping("/{id}")
    public ResponseEntity<Order> getOne(@PathVariable Long id) {
        return ResponseEntity.ok(service.findById(id));
    }

    /** The "update page" backend call — quantity only, price recalculated server-side. */
    @PutMapping("/{id}")
    public ResponseEntity<Order> update(@PathVariable Long id, @Valid @RequestBody OrderUpdateRequest request) {
        return ResponseEntity.ok(service.updateQuantity(id, request.getQuantity()));
    }

    @PostMapping
    public ResponseEntity<Order> placeOrder(@Valid @RequestBody OrderRequest request,
                                             @AuthenticationPrincipal Jwt jwt,
                                             HttpServletRequest httpRequest) {
        String bearerToken = httpRequest.getHeader("Authorization");
        Order order = service.placeOrder(request, jwt.getSubject(), bearerToken);
        return ResponseEntity.status(HttpStatus.CREATED).body(order);
    }
}
