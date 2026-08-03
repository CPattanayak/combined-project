package com.app.product.service;

import com.app.product.dto.ProductRequest;
import com.app.product.model.Product;
import com.app.product.repository.ProductRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ProductService {

    private final ProductRepository repository;

    public ProductService(ProductRepository repository) {
        this.repository = repository;
    }

    public List<Product> findAll() {
        return repository.findAll();
    }

    public Product findById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Product not found: " + id));
    }

    public Product create(ProductRequest req, String createdBy) {
        Product product = new Product(req.getName(), req.getDescription(), req.getPrice(), req.getQuantity(), createdBy);
        return repository.save(product);
    }

    public Product update(Long id, ProductRequest req) {
        Product existing = findById(id);
        existing.setName(req.getName());
        existing.setDescription(req.getDescription());
        existing.setPrice(req.getPrice());
        existing.setQuantity(req.getQuantity());
        return repository.save(existing);
    }

    public void delete(Long id) {
        repository.deleteById(id);
    }
}
