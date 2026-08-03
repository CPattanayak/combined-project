# docker/ — Infrastructure and Full-Stack Local Deployments

> 💡 **Fastest path:** there's also a `docker-compose.yml` at the **repo
> root** (one level up from this folder) that runs the entire stack with
> one command: `docker compose up -d --build` from the project root. It's
> functionally identical to `docker-compose.dev.yml` in this folder, just
> placed where most people instinctively look first. Use whichever you prefer.

This folder now has **three** compose files for three different needs:

| File | Use case |
|---|---|
| `docker-compose.yml` | Just the infrastructure (Postgres ×3 + Keycloak) — pair with running each app manually via `npm start` / `mvnw spring-boot:run`, as in the main README's walkthrough |
| `docker-compose.dev.yml` | EVERYTHING (infra + backends + frontends), all with hot-reload — good for a full team sharing one consistent dev stack |
| `docker-compose.prod.yml` | EVERYTHING built as optimized production images, fronted by a local nginx reverse proxy — a good "staging" step before deploying to real Kubernetes (see `../k8s/`) |

## ⚠️ Backend build context — read this if you edit the Dockerfiles

Since the three Spring Boot services now share a **Maven parent POM**
(`../pom.xml` — see the root README's "6b. The Maven parent POM" section),
each service's own `Dockerfile` needs to see that parent file to resolve
correctly. This means their Docker build CONTEXT must be the **repo root**,
not the service's own folder:

```bash
# Correct — repo root as context:
docker build -f user-service/Dockerfile -t user-service .

# Wrong — will fail, can't find ../pom.xml:
cd user-service && docker build -t user-service .
```

Both `docker-compose.dev.yml` (in this folder) and `docker-compose.prod.yml`
are already configured correctly for this (`context: ..`, `dockerfile:
user-service/Dockerfile`) — you only need to worry about this if you're
building images manually outside of Compose.

## `docker-compose.yml` — infra only (original, simplest)


## ⚠️ If you're upgrading from an older copy of this project — read this first

Earlier versions of this project ran **4 separate Postgres containers**
(`postgres-user`, `postgres-product`, `postgres-order`, `keycloak-db`), each
with its own Docker volume. This version consolidates them into **ONE**
Postgres container (just named `postgres`) hosting 4 separate databases —
see the memory-savings explanation below. If you have old containers/volumes
from a previous run, they won't automatically merge — clean them out first:

```bash
docker compose down -v          # stops everything AND deletes old volumes
docker volume ls | grep pg_     # confirm no old postgres-user/product/order volumes remain
docker compose up -d --build    # fresh start with the new consolidated setup
```

The `-v` flag is important here — without it, Docker will happily leave the
old, now-unused volumes sitting on disk taking up space, AND the new
`postgres` container's init script (which creates the 4 databases) only
runs on a genuinely empty volume, so a stale volume could cause confusing
"database does not exist" errors.

## What each container is (current, consolidated setup)

| Container | What it is | Why it exists |
|---|---|---|
| `postgres` | **ONE** PostgreSQL server, exposed on port **5432**, hosting FOUR separate databases (`userdb`, `productdb`, `orderdb`, `keycloak`) | Shared storage for all 3 backend services AND Keycloak — see below for why this is one container instead of four |
| `keycloak` | The Keycloak login/identity server, port **8080** | Issues and validates JWTs for the whole system |

### Why one Postgres container instead of four?

Running 4 separate full Postgres server processes on a local machine (each
with its own `shared_buffers`, background workers, and connection pool
overhead) adds up to meaningfully more memory usage than most laptops need
to spend just idling infrastructure — especially alongside 3 Spring Boot
JVMs and 3 Node dev servers all running at once. Consolidating to one
Postgres **process** serving 4 separate **databases** keeps every service
just as logically isolated (no service can see another's tables — a
`productdb` connection has zero visibility into `orderdb`) while cutting
the Postgres memory footprint roughly to a quarter of what 4 containers cost.

This is a **local-dev-only optimization**. `k8s/02-postgres.yaml` (for real
cluster deployment) still uses one StatefulSet per database — in a real
production environment you generally DO want separate database instances
per service, for blast-radius isolation (one service's runaway query or
crash can't affect another's database). Consolidating is purely about
keeping your laptop's fan quiet during local development.

### How the 4 databases get created

`docker/init-db/01-create-databases.sh` is mounted into the `postgres`
container at `/docker-entrypoint-initdb.d/` — the official Postgres image
automatically runs every script found there, but **only the very first
time the container starts with a genuinely empty data volume**. It runs
`CREATE DATABASE` four times (`userdb`, `productdb`, `orderdb`,
`keycloak`). If you ever need to reset just the databases (not the whole
project), `docker compose down -v` followed by `docker compose up -d`
triggers this script fresh.


## Commands you'll actually use

```bash
# Start everything in the background
docker compose up -d

# See what's running and whether it's healthy
docker compose ps

# Watch the logs live (useful if Keycloak seems stuck)
docker compose logs -f keycloak

# Stop everything (keeps your data)
docker compose down

# Stop everything AND delete all data (clean slate — use if something's
# broken or you want to reset test data back to the pre-made realm)
docker compose down -v
```

## The important line: `--import-realm`

```yaml
keycloak:
  command: ["start-dev", "--import-realm"]
  volumes:
    - ../keycloak/realm-export.json:/opt/keycloak/data/import/realm-export.json
```

This tells Keycloak: "on startup, automatically load the realm configuration
from this JSON file." That JSON file (`../keycloak/realm-export.json`)
already defines the login client, roles, and two test users — see
`../keycloak/README.md` for what's inside it. This is what lets you run
`docker compose up -d` and have a **fully working login system in under a
minute**, with zero manual clicking through Keycloak's admin UI.

## Accessing Keycloak's own admin console (optional)

If you want to look under the hood, poke around, or add more test users:
1. Open `http://localhost:8080`
2. Click "Administration Console"
3. Log in with `admin` / `admin` (defined in the `KEYCLOAK_ADMIN` /
   `KEYCLOAK_ADMIN_PASSWORD` environment variables in `docker-compose.yml` —
   this is Keycloak's own super-admin account, separate from the `microapp`
   realm's `admin` test user)
4. Switch the realm selector (top-left) from "master" to **"microapp"** to
   see this project's actual configuration

---

## `docker-compose.dev.yml` — the whole stack, hot-reload

```bash
docker compose -f docker-compose.dev.yml up -d --build
```
This builds and starts all **nine** containers: the 5 infra containers
above, PLUS `user-service`, `product-service`, `order-service` (Spring
Boot, built from each service's `Dockerfile`), PLUS `shell-app`,
`product-mf`, `order-mf` (React, built from each app's `Dockerfile.dev`,
which runs `npm start` with your local `src/` folder mounted in — so
editing code on your machine live-reloads inside the container).

Good for: onboarding a new team member with ONE command and no local Java/
Node version conflicts, or for CI environments that need the full stack
running for integration tests.

## `docker-compose.prod.yml` — production-style, single machine

```bash
cd docker
cp .env.example .env
# edit .env with real passwords and real domain names
docker compose -f docker-compose.prod.yml up -d --build
```
This builds each frontend using its REAL `Dockerfile` (multi-stage: webpack
production build → served by nginx) and passes the public URLs from your
`.env` file in as Docker build args — see `shell-app/webpack.prod.js` and
`shell-app/Dockerfile` for how those values get baked into the built JS
files. A local `nginx.prod.conf` reverse-proxies one port (80) to all three
frontends by path, which is the same routing job a Kubernetes Ingress does.

Good for: a single-VM production deployment, or as a final local sanity
check before deploying the same images to Kubernetes.

## Moving to real Kubernetes

Once `docker-compose.prod.yml` works locally, the natural next step is
`../k8s/` — the exact same container images, the exact same environment
variable philosophy, just orchestrated by Kubernetes instead of Docker
Compose (which gives you auto-restart, horizontal scaling, and multi-machine
deployment). See `../k8s/README.md`.
