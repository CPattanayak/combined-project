# 🏪 Full-Stack Microservices + Micro-Frontend Store — Complete Reference Project

> **No prior microservices experience needed.** This README explains everything from
> scratch: what each piece is, why it exists, and how they all talk to each other.
> If you can install software and copy-paste commands, you can run this.

---

## 📖 Table of Contents

1. [What is this project?](#1-what-is-this-project)
2. [The big picture — one diagram](#2-the-big-picture--one-diagram)
3. [Every concept explained in plain English](#3-every-concept-explained-in-plain-english)
4. [Project folder map](#4-project-folder-map)
5. [Prerequisites — what to install first](#5-prerequisites)
6. [Step-by-step: Running it on your machine](#6-step-by-step-running-it)
   - [6b. The Maven parent POM](#6b-the-maven-parent-pom)
7. [Walking through the app as a user](#7-walking-through-the-app-as-a-user)
8. [How a click becomes a database row (full trace)](#8-how-a-click-becomes-a-database-row)
9. [Where to look when something breaks](#9-troubleshooting)
10. [Folder-by-folder deep dives](#10-deep-dive-links)

---

## 1. What is this project?

It's a small **online store** with two things you can manage: **Products** and **Orders**.
Nothing about the *business* (a shop) is the point — the point is that this project
is a complete, working example of **every major concept** used in modern enterprise
web development:

| Concept | Where it lives |
|---|---|
| Microservices (small independent backend apps) | `user-service`, `product-service`, `order-service` |
| Micro-frontends (small independent frontend apps, joined together) | `shell-app`, `product-mf`, `order-mf` |
| Webpack Module Federation (the tech that joins micro-frontends) | every `webpack.config.js` |
| Centralized login (Single Sign-On) | Keycloak (`docker/`, `keycloak/`) |
| Security tokens (JWT) | Every backend's `SecurityConfig.java`, every frontend's `authSlice.js` |
| Automatic token refresh + logout + password reset | `shell-app/src/App.jsx` |
| Global state management (Redux) | every `store/*.js` file |
| Dispatching actions to fetch/save data (`useDispatch`) | every `*Slice.js` and page component |
| Form validation (Formik + Yup) | every `*Create.jsx` / `*Update.jsx` |
| A database per service (Postgres) | `docker-compose.yml`, each service's `application.yml` |
| List / Detail / Create / Update pages ("CRUD") with routing | `ProductApp.jsx`, `OrderApp.jsx` and their 4 pages each |

You don't need a textbook because **every file below has comments explaining
what it does and why**, and this README walks you through the whole system
like a tour guide.

---

## 2. The big picture — one diagram

```
                                YOU (the browser)
                                       │
                                       ▼
                        ┌───────────────────────────┐
                        │   shell-app  (port 3000)    │   <- you open THIS in your browser
                        │   "the portal" / "the shell"│
                        │                              │
                        │  • Shows the login screen    │
                        │  • Shows the top navigation  │
                        │  • Decides: /products or     │
                        │    /orders? and loads the    │
                        │    matching micro-frontend   │
                        └───────────┬──────────────────┘
                                    │ redirects here first, for login
                                    ▼
                        ┌───────────────────────────┐
                        │   Keycloak   (port 8080)    │   <- the "bouncer" / login server
                        │   Issues a JWT (a signed,   │
                        │   tamper-proof ID card)     │
                        └───────────────────────────┘
                                    │
              the shell now HOLDS that JWT and shares it
                       with whichever micro-frontend loads
           ┌────────────────────────┼────────────────────────┐
           ▼                                                   ▼
┌─────────────────────┐                             ┌─────────────────────┐
│   product-mf          │                             │   order-mf            │
│   (port 3001)         │                             │   (port 3002)         │
│   Loaded INSIDE the   │                             │   Loaded INSIDE the   │
│   shell when you      │                             │   shell when you      │
│   click "Products"    │                             │   click "Orders"      │
│                        │                             │                        │
│   Has its OWN 4 pages: │                             │   Has its OWN 4 pages: │
│   List / Detail /      │                             │   List / Detail /      │
│   Create / Update      │                             │   Create / Update      │
└──────────┬─────────────┘                             └──────────┬─────────────┘
           │ REST API call, JWT attached                          │ REST API call, JWT attached
           ▼                                                       ▼
┌─────────────────────┐                             ┌─────────────────────┐
│  product-service       │                             │  order-service         │
│  (port 8082)           │◄────────────────────────────│  (port 8083)           │
│  Spring Boot            │  order-service asks         │  Spring Boot            │
│                          │  product-service:            │                          │
│                          │  "is this product in stock?" │                          │
└──────────┬───────────────┘                             └──────────┬───────────────┘
           │                                                         │
           ▼                                                         ▼
   PostgreSQL: productdb                                     PostgreSQL: orderdb


  (user-service, port 8081, works the same way — it manages user profile
   data like name/phone, keyed to the person's Keycloak identity)
```

**One sentence summary:** You log in once at the shell, and that single login
(a JWT) is silently reused by every micro-frontend and every backend service —
nobody ever asks you to log in twice, and no service ever sees your password.

---

## 3. Every concept explained in plain English

### Microservices
Instead of **one giant backend application** that does everything (users + products
+ orders all mixed together), we split it into **three small, independent Spring
Boot applications**, each responsible for ONE thing:
- `user-service` — knows about people (profile info)
- `product-service` — knows about products (name, price, stock)
- `order-service` — knows about orders (who bought what)

Each one has **its own database**. This means a bug or a slow query in
`order-service` can't crash `product-service` — they are entirely separate
programs, just talking to each other over the network (HTTP), the same way
your browser talks to any website.

### Micro-frontends
Same idea, but for the **user interface**. Instead of one giant React app,
we have:
- `shell-app` — the "container"/"portal" that you actually open in your browser.
  It shows the navigation bar and decides what to show in the middle.
- `product-mf` — a separate, independently-built React app that knows how to
  show/create/edit Products. It is **loaded into** the shell at runtime.
- `order-mf` — same idea, for Orders.

Each micro-frontend has **its own `package.json`, its own dependencies, its own
build process** — a different team could build and deploy `product-mf` without
ever touching `order-mf` or the shell's code. Yet to the person using the app,
it all looks like **one seamless website**.

### Webpack Module Federation
This is the actual **technology** that makes micro-frontends possible. Think of
it like this: `product-mf`, when built, produces a small file called
`remoteEntry.js` that says *"Hi, I'm productMf, and here's how to load my
ProductApp component."* The shell's `webpack.config.js` is told about that URL
(`http://localhost:3001/remoteEntry.js`), and can then write:

```js
const ProductApp = lazy(() => import("productMf/ProductApp"));
```

...exactly as if `ProductApp` were a local file, even though it's actually
being fetched from a completely different running application on a different port.

### Keycloak & JWT (the login system)
**Keycloak** is a free, open-source "bouncer" application. It's the ONLY
place in this whole system that ever sees a plaintext password. When you log
in successfully, Keycloak hands your browser a **JWT (JSON Web Token)** — think
of it as a tamper-proof, time-limited ID badge. It's a long string of text that
says (in a way that can be cryptographically verified, but not forged):
*"This is user `testuser`, they have role `USER`, and this badge expires at
3:45pm."*

From that point on, your browser attaches this badge to every request it makes
to any backend service (`Authorization: Bearer <the JWT>`). Each Spring Boot
service checks the badge is genuinely signed by Keycloak (not faked) and hasn't
expired, and if so, trusts it — **no service needs to ask Keycloak "is this
real?" on every single request**, because the signature alone proves it.

### Token refresh, logout, and password reset
JWTs expire on purpose (for security — if one leaks, it's only useful for a
short time). This project handles that automatically:
- **Refresh**: every 20 seconds, the shell quietly checks "does my badge expire
  soon?" and if so, silently swaps it for a fresh one — you never notice this happening.
- **Logout**: clicking Logout tells Keycloak to invalidate your session on its
  server (not just delete the badge locally) and sends you back to the login page.
- **Password reset**: clicking "Change Password" sends you to Keycloak's own
  secure page to do it — this app's code **never sees or touches your password**.

### Redux, `useDispatch`, and dynamic reducer injection
**Redux** is a single, shared "notebook" (called the *store*) that holds all
the app's important data — who's logged in, what products exist, what orders
exist. Any component in the app can read from this notebook (`useSelector`) or
ask for something to be written into it (`useDispatch`).

The tricky part in a micro-frontend setup: `product-mf` and `order-mf` are
**separately built** — how do they share ONE notebook with the shell? The
answer is **dynamic reducer injection**: the shell owns the one real notebook
(`store.js`), and when `product-mf` loads, it says *"please add my 'products'
section to your notebook"* (`store.injectReducer("products", productReducer)`).
This is done using React Redux's `useStore()` hook, which lets any component
grab a reference to whichever store it's currently running inside — even a
store created in a totally different application.

### Formik + Yup (form validation)
**Formik** manages all the annoying bookkeeping of a form (what's typed in each
box, has the user clicked this field yet, is it currently submitting). **Yup**
is a separate library just for describing *rules* — "name must be at least 2
characters", "price must be a positive number" — and Formik uses those rules to
show red error messages **before** the form is ever submitted to the server.

### PostgreSQL, one database per service
Each backend service has its **own** Postgres database (`userdb`, `productdb`,
`orderdb`) — they cannot see each other's tables directly. If `order-service`
needs product info, it has to **ask `product-service` over HTTP**, just like an
outside application would. This is intentional: it keeps each service truly
independent and is one of the core rules of "real" microservice architecture.

---

## 4. Project folder map

```
microservice-project/
│
├── pom.xml                        ← Maven parent POM — one build/import for all 3 backends
├── docker-compose.yml              ← Root convenience file: `docker compose up -d` runs EVERYTHING
│
├── docker/
│   ├── docker-compose.yml        ← infra only (Postgres ×3 + Keycloak)
│   ├── docker-compose.dev.yml    ← EVERYTHING, hot-reload (same as root, kept here too)
│   ├── docker-compose.prod.yml   ← EVERYTHING, production-style + reverse proxy
│   └── .env.example              ← copy to .env for prod compose
├── keycloak/realm-export.json    ← Pre-made login realm, so Keycloak is ready instantly
├── k8s/                          ← Kubernetes manifests for real cluster deployment
│
├── user-service/      ← Spring Boot. Manages user profiles.        Port 8081
├── product-service/   ← Spring Boot. Manages products.             Port 8082
├── order-service/     ← Spring Boot. Manages orders.                Port 8083
│
├── shell-app/          ← React "host". The portal you open.        Port 3000
├── product-mf/         ← React "remote". Products UI.               Port 3001
└── order-mf/            ← React "remote". Orders UI.                 Port 3002
```

Happy exploring — every single file in this repo has comments written for
someone seeing this pattern for the first time.

---

## 5. Prerequisites

Install these once:

| Tool | Why | Check it's installed |
|---|---|---|
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | Runs Postgres + Keycloak without installing them manually | `docker --version` |
| [Node.js](https://nodejs.org/) v18+ | Runs the React apps | `node --version` |
| [Java 17](https://adoptium.net/) | Runs the Spring Boot apps | `java --version` |
| Maven (usually bundled) | Builds the Spring Boot apps | `mvn --version` |

You do **not** need to install PostgreSQL or Keycloak yourself — Docker does that for you.

---

## 6. Step-by-step: Running it

### The fastest way — one command from the project root

```bash
docker compose up -d --build
```

That's it. This single `docker-compose.yml` at the repo root builds and
starts **everything** — all 3 Postgres databases, Keycloak, all 3 Spring
Boot backends (using the multi-module Maven parent `pom.xml`, see
[section 6b](#6b-the-maven-parent-pom)), and all 3 React micro-frontends
with hot reload. First run takes a few minutes (downloading images,
installing dependencies, compiling Java); after that, restarts are fast.

Once containers are healthy (`docker compose ps` should show everything
"running"/"healthy"), open **http://localhost:3000** and log in with
`testuser` / `password123`.

To stop everything: `docker compose down` (add `-v` to also wipe database data).

> For finer-grained control — infra only, or a production-style build with
> a real domain and nginx reverse proxy — see [`docker/README.md`](./docker/README.md),
> which documents three additional compose file variants.

### The manual way — for active development with the fastest possible reload

If you're actively developing and want the absolute snappiest edit-save-see
loop (no Docker rebuild step for code changes), run each piece natively
instead. Open **6 terminal windows/tabs**:

### Terminal 1 — Infrastructure (Postgres + Keycloak)
```bash
cd docker
docker compose up -d
```
Wait about 30 seconds for Keycloak to fully boot. Check it's ready by opening
**http://localhost:8080** — you should see the Keycloak home page.
The realm, login client, and two test users (`testuser`/`password123` and
`admin`/`admin123`) are **already created automatically** — nothing to configure.

### Terminal 2 — user-service
```bash
cd user-service
./mvnw spring-boot:run
```
Wait until you see `Started UserServiceApplication`.

### Terminal 3 — product-service
```bash
cd product-service
./mvnw spring-boot:run
```

### Terminal 4 — order-service
```bash
cd order-service
./mvnw spring-boot:run
```

> 💡 If `./mvnw` isn't executable, run `chmod +x mvnw` first (Mac/Linux), or use
> `mvn spring-boot:run` directly if you have Maven installed globally.

### Terminal 5 & before Terminal 6 — the micro-frontends (must start BEFORE the shell)
```bash
cd product-mf
npm install
npm start
```
This opens `http://localhost:3001` — you'll see the Products page running
**standalone** (with a fake test login, since there's no shell wrapping it yet).
That's expected and fine — it's just for isolated testing.

In another terminal:
```bash
cd order-mf
npm install
npm start
```

### Terminal 6 — the shell (start this LAST)
```bash
cd shell-app
npm install
npm start
```
This opens `http://localhost:3000` — **this is the real app you use.**
It will immediately redirect you to the Keycloak login page.

**Log in with:** `testuser` / `password123` (or `admin` / `admin123` for
delete permissions — see below).

## 6b. The Maven parent POM

The root `pom.xml` is a **Maven parent/aggregator POM** — it doesn't
contain any code itself, but ties `user-service`, `product-service`, and
`order-service` together as one multi-module project. Two practical benefits:

- **One build command**: `mvn clean install` from the repo root builds and
  tests all three services in one go, instead of `cd`-ing into each folder separately.
- **One place to import**: open the repo root folder in IntelliJ / Eclipse /
  VS Code as a Maven project, and all three services appear as modules of
  one project automatically — no need to open three separate projects.
- **Shared version management**: Spring Boot's version, Java version, and
  the Postgres driver's version are declared ONCE in the root `pom.xml`,
  instead of being copy-pasted (and risking drift) across three files. Each
  service's own `pom.xml` is now noticeably shorter as a result.

Each service's `pom.xml` still exists and is still independently
buildable/runnable (`cd user-service && ./mvnw spring-boot:run` still
works exactly as before) — the parent just adds convenience on top, it
doesn't take anything away.

---

## 7. Walking through the app as a user

1. **Login screen** — Keycloak's own page. Enter `testuser` / `password123`.
2. You land on **`/products`** — the Product List page, loaded from `product-mf`
   but displayed inside the shell's navigation bar.
3. Click **"+ New Product"** → goes to `/products/new` → fill in the Formik
   form → try leaving Name blank and see the validation error appear instantly.
4. Submit → you're redirected to `/products/:id`, the **Detail page**, showing
   what you just created (freshly fetched from `product-service`'s database).
5. Click **"Edit this product"** → `/products/:id/edit` — the form is
   **pre-filled** with the existing values, change the price, submit → you're
   sent back to the Detail page showing the update.
6. Click **"Orders"** in the top nav → the shell swaps in `order-mf` entirely
   — same List/Detail/Create/Update pattern, but this time placing an order
   for a **Product ID** actually calls `order-service`, which itself calls
   `product-service` behind the scenes to check stock and get the live price.
7. Click **"Change Password"** in the top-right → sent to Keycloak's own
   secure password change page.
8. Click **"Logout"** → your session is destroyed on the Keycloak server, and
   you're returned to the login screen.
9. **Try waiting** — the JWT auto-refreshes silently every time it's close to
   expiring, so a long browsing session never interrupts you. If you leave the
   tab open for many hours past the refresh token's own expiry, the next
   action will simply bounce you back to the login page instead of showing a
   broken error.

If you log in as `admin` instead of `testuser`, you'll also see a **Delete**
button on the Products list — that's Keycloak's `ADMIN` role being checked in
`ProductList.jsx` (`roles.includes("ADMIN")`).

---

## 8. How a click becomes a database row (full trace)

Let's trace **exactly** what happens when you submit the "New Product" form,
so you can see how every piece from this README connects in practice:

```
1. You type "Coffee Mug", price 12.99, quantity 50, and click "Create Product"

2. Formik/Yup (product-mf/src/components/ProductCreate.jsx)
   → checks your input against the Yup schema
   → all valid → calls handleSubmit()

3. handleSubmit() calls:  dispatch(createProduct({ name, price, quantity, ... }))
   → this is the useDispatch + createAsyncThunk pattern

4. createProduct thunk (product-mf/src/store/productSlice.js)
   → reads the current JWT from Redux: getState().auth.token
   → makes an HTTP POST to http://localhost:8082/api/products
   → attaches header: Authorization: Bearer <the JWT>

5. product-service receives the request
   → SecurityConfig.java verifies the JWT's signature against Keycloak's
     public key (proves it's genuine and unexpired)
   → ProductController.java's create() method runs
   → @Valid triggers server-side validation (ProductRequest.java) —
     a SECOND check, independent of Yup, because you should never
     trust the frontend alone
   → ProductService.java saves a new Product row via ProductRepository

6. Spring Data JPA (ProductRepository) issues an INSERT SQL statement
   → lands in PostgreSQL's "productdb" database, "products" table

7. product-service responds 201 Created with the saved product (now has an id)

8. Back in product-mf: the thunk resolves, Redux Toolkit's extraReducers
   pushes the new product into the "items" list in the store

9. ProductCreate.jsx checks createProduct.fulfilled.match(resultAction)
   → true → navigate(`/products/${newProduct.id}`)

10. React Router swaps in ProductDetail.jsx, which dispatches
    fetchProductById(id) → same JWT-authenticated flow → shows the new product
```

Every step in this list is real, working code in this repository — nothing
is simplified or faked for the demo.

---

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Shell shows blank page / console error "Cannot find module productMf/ProductApp" | `product-mf` wasn't started, or was started AFTER the shell | Start `product-mf` and `order-mf` before `shell-app` |
| "Failed to fetch" errors on every API call | A Spring Boot service isn't running, or Keycloak isn't ready yet | Check each terminal for "Started XApplication"; check `docker ps` shows all containers healthy |
| Redirect loop on login | Keycloak realm not imported correctly | `docker compose down -v && docker compose up -d` to reset and re-import cleanly |
| 401 Unauthorized from a backend | Token expired and refresh failed (e.g. you left the tab asleep for hours) | This is expected — the app will detect it and send you back to login |
| CORS error in browser console | A backend's `application.yml` `cors.allowed-origins` doesn't include your frontend's port | Confirm you're using the default ports (3000/3001/3002) or edit the yml files to match |
| `Connection refused` to `localhost:8080` in a backend service's logs, when running via Docker Compose | Inside a container, `localhost` means "this container itself," not the `keycloak` container — a backend can't reach Keycloak's JWK endpoint to validate tokens | Already fixed in this version: `application.yml` now reads `KEYCLOAK_ISSUER_URI`/`KEYCLOAK_JWK_SET_URI` env vars (defaulting to `localhost` for native runs), and every compose file sets them to `http://keycloak:8080/...` for containerized runs. If you see this error, check the affected service's `environment:` block in whichever compose file you're using actually includes these two vars |
| `database "userdb" does not exist` (or productdb/orderdb) after pulling an updated copy of this project | Postgres was consolidated from 4 containers to 1 (see `docker/README.md`) — an OLD data volume from before that change doesn't have the new databases, and the creation script only runs on a genuinely empty volume | `docker compose down -v` (wipes old volumes) then `docker compose up -d --build` for a clean start |
| 404 on `/api/products` or `/api/orders` even though the backend is definitely running | A trailing slash — `/api/products/` — doesn't match Spring Boot 3's route for `/api/products` by default (Spring 6/Boot 3 disabled lenient trailing-slash matching as a security hardening change) | Already fixed in this version: `productSlice.js`/`orderSlice.js` use `authClient(token).get("")` / `.post("")` (empty string) for base-path calls, not `.get("/")` — axios concatenates `baseURL + url` literally, so `"/"` was producing the trailing slash |
| Maven can't find Java 17 | Wrong JDK version active | `java --version` should show 17.x; install via [Adoptium](https://adoptium.net/) if not |

---

## 10. Deep-dive links

Each folder has its own focused README with file-by-file explanations:

- [`shell-app/README.md`](./shell-app/README.md) — the portal, login, routing, token refresh
- [`product-mf/README.md`](./product-mf/README.md) — Products micro-frontend, Redux, Formik
- [`order-mf/README.md`](./order-mf/README.md) — Orders micro-frontend
- [`user-service/README.md`](./user-service/README.md) — user profile backend
- [`product-service/README.md`](./product-service/README.md) — products backend
- [`order-service/README.md`](./order-service/README.md) — orders backend, inter-service calls
- [`docker/README.md`](./docker/README.md) — infrastructure, dev-full stack, prod-style stack
- [`keycloak/README.md`](./keycloak/README.md) — the realm config explained
- [`k8s/README.md`](./k8s/README.md) — deploying the whole system to Kubernetes

## 11. Ways to run this project

| Path | Command | What you get |
|---|---|---|
| **A. One command, everything** (recommended default) | `docker compose up -d --build` from the repo root | Full stack, hot-reload frontends, no local Java/Node/Maven needed |
| **B. Manual/native, fastest edit loop** | `docker compose up -d` in `docker/` + manual `npm start` / `mvnw spring-boot:run` in each folder | Fastest iteration for active development, hardcoded `localhost` URLs |
| **C. Production-style, single machine** | `docker compose -f docker/docker-compose.prod.yml up -d --build` | Optimized builds, nginx reverse proxy, real domain names via `.env` |
| **D. CDN-delivered frontends + containerized backends (local)** | `docker compose -f docker-compose.cdn.yml up -d --build` | Real backend microservices (unchanged) + frontends served from local MinIO instead of nginx containers — see `docs/CDN_DEPLOYMENT.md` |
| **E. QA cluster (Kubernetes + in-cluster MinIO)** | `REGISTRY=myregistry.io bash scripts/deploy-qa.sh` | Backend + frontends both on Kubernetes, frontends served from self-hosted MinIO — see `docs/ENVIRONMENTS.md` and `docs/K8S_MINIO_CDN.md` |
| **F. Production (Kubernetes backend + Cloudflare Pages frontend)** | `REGISTRY=myregistry.io SHELL_PAGES_URL=... bash scripts/deploy-prod.sh` | Backend on Kubernetes (exposed cost-free via Cloudflare Tunnel), frontends on Cloudflare Pages's global edge — see `docs/ENVIRONMENTS.md` and `docs/CLOUDFLARE_DEPLOYMENT.md` |

**The key architectural point tying B/C/D together:** in local dev, the
shell finds `product-mf` at a hardcoded `http://localhost:3001`. That
obviously can't work once these apps live in separate containers or
Kubernetes pods on different machines. So starting from option C, every
Module Federation URL (`PRODUCT_MF_URL`, `SHELL_URL`, etc.) is instead
**injected as a Docker build argument** and baked into the production
JavaScript bundle at build time — see `shell-app/webpack.prod.js` and
`shell-app/Dockerfile` for exactly how. This is the one thing that changes
as you move from "my laptop" to "the real world"; everything else about the
architecture (Redux injection, JWT flow, CRUD pages) stays identical.

`KEYCLOAK_URL`, `PRODUCT_API_URL`, and `ORDER_API_URL` are handled
differently — deliberately NOT build-time env vars like the ones above.
These are read at **runtime** from `window.__APP_CONFIG__`, set by a
small `config.js` file loaded before the app bundle and swapped per
environment right before deploy (not baked into the JS at build time).
Neither Cloudflare Tunnel nor the Kubernetes Ingress solve this on their
own — those only make the backend *reachable*; something still has to
tell the *frontend bundle* to look there instead of `localhost`. See
`docs/RUNTIME_URL_FIX.md` if you're wiring up a new environment and auth
or API calls seem to silently target `localhost` in a deployed build.
