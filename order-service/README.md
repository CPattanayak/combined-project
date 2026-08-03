# order-service — Orders Backend

**Port:** 8083 · **Database:** `orderdb` (Postgres, port 5435 on your machine) ·
**Framework:** Spring Boot 3, Java 17

## What makes this service different

`order-service` is the one service in this project that **talks to another
microservice**. When you place an order, this service can't just trust
whatever product name/price the frontend sends — instead it calls
`product-service` itself, over plain HTTP, to get the real, current data.
This is the cleanest example in the whole project of how independent
microservices cooperate without sharing a database.

## The request lifecycle for "place an order"

```
1. order-mf sends: POST /api/orders  { productId: 5, quantity: 2 }
   with header: Authorization: Bearer <the user's JWT>

2. order-service's SecurityConfig.java verifies that JWT (same mechanism
   as product-service — see that service's README for the full explanation)

3. OrderController.placeOrder() extracts the SAME JWT from the incoming
   request's Authorization header (httpRequest.getHeader("Authorization"))

4. OrderService.placeOrder() uses RestTemplate to call:
     GET http://localhost:8082/api/products/5
   ...forwarding that SAME JWT along, so product-service ALSO authenticates
   this as a legitimate, logged-in request (not an anonymous internal call)

5. product-service responds with the product's real name, price, and
   current stock quantity

6. OrderService checks: is quantity(2) <= stock available? If not, rejects
   with an error. If OK, calculates total = price * quantity SERVER-SIDE
   (never trusting a "total" field the frontend might have sent)

7. Saves a new Order row via OrderRepository — a completely separate
   database (orderdb) from product-service's (productdb)

8. Responds 201 Created back to order-mf
```

## File-by-file guide

### `OrderServiceApplication.java`
Notice the extra `@Bean public RestTemplate restTemplate()` here —
`RestTemplate` is Spring's classic tool for one backend service to call
another backend service over HTTP, just like a browser would. This bean is
injected into `OrderService.java`.

### `config/SecurityConfig.java`
Identical pattern to `product-service`'s — validates the incoming JWT.

### `model/Order.java`
The JPA Entity. Notice it stores `productName` and `totalPrice` **as they
were at order time** (a snapshot), not just a `productId` reference — this
is intentional and realistic: if a product's price changes next week, past
orders should still show what was actually paid, not the current price.

### `dto/OrderRequest.java` / `dto/OrderUpdateRequest.java`
`OrderRequest` is what's needed to CREATE an order (`productId`,
`quantity`). `OrderUpdateRequest` is deliberately smaller — it only allows
changing `quantity`, reflecting the business rule that you can't "edit"
which product an order was for after the fact.

### `dto/ProductResponse.java`
A small class shaped to match what `product-service`'s API returns. This is
purely for order-service's own internal use, to deserialize the JSON it
gets back when calling `GET /api/products/{id}` on the other service.

### `service/OrderService.java`
The interesting method is `placeOrder()`:
```java
HttpHeaders headers = new HttpHeaders();
headers.set("Authorization", bearerToken);   // forward the SAME token
HttpEntity<Void> entity = new HttpEntity<>(headers);

ProductResponse product = restTemplate.exchange(
    productServiceBaseUrl + "/api/products/" + request.getProductId(),
    HttpMethod.GET, entity, ProductResponse.class
).getBody();

if (product.getQuantity() < request.getQuantity()) {
    throw new RuntimeException("Insufficient stock...");
}
```
This is the whole "microservices cooperate over the network, not by sharing
a database" idea, made concrete.

### `controller/OrderController.java`
Also has `GET /{id}` (Detail page) and `PUT /{id}` (Update page — quantity
only) alongside the original list/create endpoints.

## Endpoints

| Method | Path | Auth required? | Purpose |
|---|---|---|---|
| GET | `/api/orders/health` | No | Health check |
| GET | `/api/orders` | Yes | List all (List page) |
| GET | `/api/orders/{id}` | Yes | One order (Detail page) |
| POST | `/api/orders` | Yes | Place order (Create page) — calls product-service internally |
| PUT | `/api/orders/{id}` | Yes | Change quantity (Update page) |

## Configuration note

`application.yml` has a `product-service.base-url` setting pointing to
`http://localhost:8082`. In a real production deployment (e.g. Kubernetes),
this would instead be a service-discovery name like
`http://product-service.default.svc.cluster.local`, but `localhost` keeps
this project simple to run on one machine.
