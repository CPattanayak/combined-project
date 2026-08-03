package com.app.order.dto;

import jakarta.validation.constraints.Positive;

/** Payload for the "update page" — only quantity is editable after an order is placed. */
public class OrderUpdateRequest {

    @Positive(message = "Quantity must be positive")
    private Integer quantity;

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
}
