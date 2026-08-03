# IMPORTANT: this Dockerfile must be BUILT WITH THE REPO ROOT AS CONTEXT,
# not this service's own folder — because it now needs the parent pom.xml
# (see /pom.xml) to resolve correctly. Build it like this from the repo root:
#
#   docker build -f order-service/Dockerfile -t myregistry.io/order-service:latest .
#
# (Note the trailing "." — that's the repo root as the build context.)
# docker-compose.dev.yml / docker-compose.prod.yml are already configured
# this way for you (context: .., dockerfile: order-service/Dockerfile).

FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Copy the parent pom FIRST, then this service's pom, so Docker can cache
# the dependency download layer as long as neither pom changes — much
# faster rebuilds when you only change Java source code.
COPY pom.xml .
COPY order-service/pom.xml order-service/pom.xml
COPY user-service/pom.xml user-service/pom.xml
COPY product-service/pom.xml product-service/pom.xml
COPY order-service/pom.xml order-service/pom.xml
RUN mvn -pl order-service -am dependency:go-offline

COPY order-service/src ./order-service/src
RUN mvn -pl order-service -am clean package -DskipTests

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
COPY --from=build /app/order-service/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
