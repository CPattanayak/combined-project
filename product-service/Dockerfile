# IMPORTANT: this Dockerfile must be BUILT WITH THE REPO ROOT AS CONTEXT,
# not this service's own folder — because it now needs the parent pom.xml
# (see /pom.xml) to resolve correctly. Build it like this from the repo root:
#
#   docker build -f product-service/Dockerfile -t myregistry.io/product-service:latest .
#
# (Note the trailing "." — that's the repo root as the build context.)
# docker-compose.dev.yml / docker-compose.prod.yml are already configured
# this way for you (context: .., dockerfile: product-service/Dockerfile).

FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Copy the parent pom FIRST, then this service's pom, so Docker can cache
# the dependency download layer as long as neither pom changes — much
# faster rebuilds when you only change Java source code.
COPY pom.xml .
COPY product-service/pom.xml product-service/pom.xml
COPY user-service/pom.xml user-service/pom.xml
COPY product-service/pom.xml product-service/pom.xml
COPY order-service/pom.xml order-service/pom.xml
RUN mvn -pl product-service -am dependency:go-offline

COPY product-service/src ./product-service/src
RUN mvn -pl product-service -am clean package -DskipTests

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
COPY --from=build /app/product-service/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
