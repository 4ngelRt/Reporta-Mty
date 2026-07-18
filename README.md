# Reporta MTY — Infraestructura (Docker + Multi-nube)

Este paquete agrega a tu proyecto **Reporta MTY** (que sigue funcionando en
Firebase tal cual estaba) toda la infraestructura pedida en el rubro:

- ✅ Contenedores Docker (servidor de aplicaciones en Node.js/Express)
- ✅ Despliegue listo para AWS, Azure y Google Cloud (Terraform)
- ✅ Servidor de aplicaciones (API REST, 2+ réplicas)
- ✅ Servidor de base de datos (PostgreSQL)
- ✅ Balanceo de carga (Nginx local / ALB / Application Gateway / Cloud LB)
- ✅ Asociación de dominio DNS (Route53 / Azure DNS / Cloud DNS)
- ✅ Certificados SSL/TLS (Let's Encrypt vía Certbot, y certificados
  administrados en cada nube)
- ✅ Infraestructura segura, escalable y de alta disponibilidad (múltiples
  réplicas, Multi-AZ en BD, autoescalado, grupos de seguridad restrictivos)
- ✅ Web Service SOAP (con WSDL) además de la API REST — ver `docs/SOAP_Y_TERCEROS.md`
- ✅ API's a terceros: geocodificación inversa (OpenStreetMap) y clima (Open-Meteo)

## Estructura

```
reporta-mty/
├── reporta-fixed-output/   # tu frontend actual (Firebase) — sin cambios
├── backend/                # servidor de aplicaciones (Node.js/Express)
├── db/                     # esquema del servidor de base de datos (PostgreSQL)
├── nginx/                  # balanceador de carga + SSL/TLS
├── docker-compose.yml      # entorno local (certificado autofirmado)
├── docker-compose.prod.yml # producción con Certbot/Let's Encrypt
├── terraform/
│   ├── aws/                # ECS Fargate + RDS + ALB + ACM + Route53
│   ├── azure/               # Container Apps + Postgres Flexible + DNS
│   └── gcp/                 # Cloud Run + Cloud SQL + Cloud DNS
├── scripts/
│   └── generar-cert-local.sh
└── docs/
    ├── ARQUITECTURA.md         # diagrama y mapeo de cada requisito
    ├── DESPLIEGUE.md           # guía paso a paso
    └── SOAP_Y_TERCEROS.md      # servicio SOAP + APIs externas (geocodificación, clima)
```

## Inicio rápido

```bash
cd reporta-mty
cp backend/.env.example backend/.env   # pon una contraseña en DB_PASSWORD
sh scripts/generar-cert-local.sh
docker compose up --build
```

Luego abre `https://localhost/api/health`.

Para el detalle completo de cada nube y cómo conectar el dominio, lee
`docs/DESPLIEGUE.md`. Para entender por qué se diseñó así, lee
`docs/ARQUITECTURA.md`.

## Importante antes de desplegar en una nube real

1. Necesitas cuenta y credenciales activas en AWS/Azure/GCP (no incluidas
   aquí por seguridad).
2. Necesitas ser dueño de un dominio real y tener su zona DNS ya creada en
   la nube elegida.
3. Edita los archivos `terraform.tfvars.example` → cópialos a
   `terraform.tfvars` y pon tus valores reales (nunca subas `.tfvars` con
   contraseñas a git).
4. No es necesario desplegar en las 3 nubes a la vez: el Terraform de cada
   carpeta es independiente, puedes elegir una sola para tu entrega real y
   dejar las otras dos como evidencia de que la arquitectura es portable.
