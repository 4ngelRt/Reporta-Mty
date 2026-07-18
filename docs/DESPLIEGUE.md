# Guía de despliegue — Reporta MTY

## 1. Probarlo localmente con Docker (recomendado primero)

```bash
cd reporta-mty
cp backend/.env.example backend/.env
# Edita backend/.env y pon una contraseña fuerte en DB_PASSWORD

sh scripts/generar-cert-local.sh      # genera certificado SSL autofirmado

docker compose up --build
```

Verifica:
- API: `https://localhost/api/health` (el navegador marcará el certificado
  como no confiable porque es autofirmado — es normal en local).
- Reportes: `https://localhost/api/reportes`
- Estadísticas: `https://localhost/api/estadisticas/resumen`

Para comprobar el balanceo de carga, fíjate en el campo `"instance"` de la
respuesta de `/api/health`: alternará entre `backend1` y `backend2`.

## 2. Construir y publicar la imagen Docker

```bash
docker build -t reporta-mty-backend:latest ./backend
```

Sube la imagen al registro de cada nube antes de aplicar el Terraform
correspondiente:

```bash
# AWS (ECR)
aws ecr create-repository --repository-name reporta-mty-backend
docker tag reporta-mty-backend:latest <cuenta>.dkr.ecr.<region>.amazonaws.com/reporta-mty-backend:latest
docker push <cuenta>.dkr.ecr.<region>.amazonaws.com/reporta-mty-backend:latest

# Azure (ACR)
az acr create --resource-group reporta-mty-rg --name reportamtyacr --sku Basic
az acr login --name reportamtyacr
docker tag reporta-mty-backend:latest reportamtyacr.azurecr.io/backend:latest
docker push reportamtyacr.azurecr.io/backend:latest

# GCP (Artifact Registry)
gcloud artifacts repositories create reporta-repo --repository-format=docker --location=us-central1
docker tag reporta-mty-backend:latest us-central1-docker.pkg.dev/<project_id>/reporta-repo/backend:latest
docker push us-central1-docker.pkg.dev/<project_id>/reporta-repo/backend:latest
```

## 3. Desplegar en la nube con Terraform

Para cada nube (`aws`, `azure`, `gcp`):

```bash
cd terraform/aws        # o azure / gcp
cp terraform.tfvars.example terraform.tfvars
# Edita terraform.tfvars con tus valores reales (dominio, contraseña, imagen)

terraform init
terraform plan
terraform apply
```

Requisitos previos por nube:

- **AWS:** credenciales configuradas (`aws configure`), una zona Route53 ya
  creada para tu dominio (`hosted_zone_id`).
- **Azure:** sesión iniciada (`az login`), una zona DNS ya creada
  (`dns_zone_name`).
- **GCP:** proyecto creado, APIs habilitadas (Cloud Run, Cloud SQL, Cloud
  DNS), zona de Cloud DNS ya creada.

## 4. Conectar el dominio con Firebase Hosting (frontend) y tu API (backend)

Sugerencia de subdominios:
- `app.reportamty.com` → Firebase Hosting (frontend, sin cambios, se
  configura desde la consola de Firebase con "Agregar dominio personalizado").
- `api.reportamty.com` → tu infraestructura propia (lo que crea cada
  Terraform: ALB en AWS / Container App en Azure / Cloud Run en GCP).

En el frontend, solo hay que apuntar las llamadas `fetch` a
`https://api.reportamty.com/api/...` en los archivos `script.js` /
`dashboard.js` / `perfil.js` donde corresponda.

## 5. SSL/TLS en producción (sin Terraform, con Docker puro)

Si prefieres desplegar el backend en una VM simple (EC2, Azure VM, Compute
Engine) en vez de un servicio administrado, usa `docker-compose.prod.yml`
con Certbot:

```bash
docker compose -f docker-compose.prod.yml up -d db backend1 backend2 nginx
docker compose -f docker-compose.prod.yml run --rm certbot
docker compose -f docker-compose.prod.yml restart nginx
```

Certbot renueva automáticamente cada ~60 días; programa un cron con
`docker compose -f docker-compose.prod.yml run --rm certbot renew`.
