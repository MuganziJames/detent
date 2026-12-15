# Multi-stage production Dockerfile for Detent single-binary VPC deployment
FROM golang:1.24-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/detent ./cmd/detent

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H detent
WORKDIR /app
COPY --from=builder /out/detent /app/detent
COPY manifests /app/manifests
COPY migrations /app/migrations
USER detent
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/readyz || exit 1
ENTRYPOINT ["/app/detent"]
