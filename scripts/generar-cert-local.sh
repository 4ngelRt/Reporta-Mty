#!/bin/sh
# Genera un certificado SSL autofirmado para pruebas locales con Docker Compose.
# En producción real se usa Certbot/Let's Encrypt (ver docker-compose.prod.yml).

set -e
mkdir -p ./nginx/certs

openssl req -x509 -nodes -days 365 \
  -newkey rsa:2048 \
  -keyout ./nginx/certs/privkey.pem \
  -out ./nginx/certs/fullchain.pem \
  -subj "/C=MX/ST=Nuevo Leon/L=Monterrey/O=Reporta MTY/CN=localhost"

echo "Certificado autofirmado generado en ./nginx/certs/"
echo "Para produccion usa Lets Encrypt: docker compose -f docker-compose.prod.yml up"
