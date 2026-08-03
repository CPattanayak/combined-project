#!/bin/bash
set -e

# This script runs AUTOMATICALLY the very first time the postgres container
# starts with an EMPTY data volume (the official postgres image executes
# every .sh/.sql file in /docker-entrypoint-initdb.d/ on first boot only —
# it will NOT re-run on subsequent restarts, which is why this only matters
# once, right after `docker compose up` with a fresh volume).
#
# We're consolidating what used to be 4 separate Postgres CONTAINERS
# (postgres-user, postgres-product, postgres-order, keycloak-db) into ONE
# container running ONE Postgres server process, with 4 separate DATABASES
# inside it. Each service still gets its own fully isolated database (no
# shared tables, no cross-service visibility) — the only thing that's
# shared now is the underlying server process itself, which is what
# actually costs memory. Four Postgres processes each reserve their own
# shared_buffers, connection pool overhead, and background workers; one
# process serving four databases is dramatically lighter for local dev.
#
# The default database (created via POSTGRES_DB in docker-compose.yml)
# is "postgres" itself; every database each service actually uses is
# created explicitly here.

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
    CREATE DATABASE userdb;
    CREATE DATABASE productdb;
    CREATE DATABASE orderdb;
    CREATE DATABASE keycloak;
EOSQL
