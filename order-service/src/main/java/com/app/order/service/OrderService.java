package com.app.order.service;

import com.app.order.dto.OrderRequest;
import com.app.order.dto.ProductResponse;
import com.app.order.model.Order;
import com.app.order.repository.OrderRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.List;

@Service
public class OrderService {

    private final OrderRepository repository;
    private final RestTemplate restTemplate;

    @Value("${product-service.base-url}")
    private String productServiceBaseUrl;

    public OrderService(OrderRepository repository, RestTemplate restTemplate) {
        this.repository = repository;
        this.restTemplate = restTemplate;
    }

    public List<Order> findAll() {
        return repository.findAll();
    }

    public Order findById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Order not found: " + id));
    }

    /** Update page only allows changing quantity + recalculating the total; product/price stay fixed. */
    public Order updateQuantity(Long id, Integer newQuantity) {
        Order existing = findById(id);
        double unitPrice = existing.getTotalPrice() / existing.getQuantity();
        existing.setQuantity(newQuantity);
        existing.setTotalPrice(unitPrice * newQuantity);
        return repository.save(existing);
    }

    /**
     * Calls product-service to fetch live price/stock, forwarding the caller's
     * JWT bearer token so the downstream service can authenticate the request too.
     */
    public Order placeOrder(OrderRequest request, String placedBy, String bearerToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.set("Authorization", bearerToken);
        HttpEntity<Void> entity = new HttpEntity<>(headers);

        ProductResponse product = restTemplate.exchange(
                productServiceBaseUrl + "/api/products/" + request.getProductId(),
                HttpMethod.GET,
                entity,
                ProductResponse.class
        ).getBody();

        if (product == null) {
            throw new RuntimeException("Product not found: " + request.getProductId());
        }
        if (product.getQuantity() < request.getQuantity()) {
            throw new RuntimeException("Insufficient stock for product: " + product.getName());
        }

        double total = product.getPrice() * request.getQuantity();
        Order order = new Order(product.getId(), product.getName(), request.getQuantity(), total, placedBy);
        order.setStatus("CONFIRMED");
        return repository.save(order);
    }
}
