# Arquitectura de Reporta MTY

## Visión general

Reporta MTY combina dos partes:

1. **Frontend (sin cambios):** la app web actual (`reporta-fixed-output/`) sigue
   alojada en **Firebase Hosting**, usando **Firestore** para los reportes en
   tiempo real y **Firebase Auth** para login. No se modificó nada aquí.

2. **Backend propio (nuevo):** una API REST en **Node.js/Express** (el
   "servidor de aplicaciones") respaldada por **PostgreSQL** (el "servidor de
   base de datos"), empaquetada en **contenedores Docker**, desplegable en
   **AWS, Azure y Google Cloud**, detrás de un **balanceador de carga** con
   **HTTPS (SSL/TLS)** y un **dominio DNS** propio.

Esta API complementa a Firebase para todo lo que requiere consultas
relacionales/analíticas (estadísticas agregadas, reportes filtrados, joins),
algo que Firestore no hace bien de forma nativa.

```
                         ┌─────────────────────────┐
                         │      Firebase Hosting    │
        Usuarios ──────▶ │  (frontend: index.html,  │
                         │  dashboard.html, etc.)   │
                         └───────────┬──────────────┘
                                     │ fetch /api/...
                                     ▼
                         ┌─────────────────────────┐
                         │   DNS (Route53/Azure     │
                         │   DNS/Cloud DNS)         │
                         │   api.reportamty.com     │
                         └───────────┬──────────────┘
                                     ▼
                         ┌─────────────────────────┐
                         │  Balanceador de carga +  │
                         │  SSL/TLS (Nginx / ALB /  │
                         │  App GW / Cloud LB)      │
                         └───────────┬──────────────┘
                            ┌────────┴────────┐
                            ▼                 ▼
                    ┌──────────────┐  ┌──────────────┐
                    │  Backend #1  │  │  Backend #2  │   <- contenedores Docker
                    │ (Node/Express)│  │ (Node/Express)│      (servidor de apps)
                    └───────┬──────┘  └───────┬──────┘
                            └────────┬────────┘
                                     ▼
                         ┌─────────────────────────┐
                         │   PostgreSQL (RDS /      │
                         │   Azure Postgres /       │
                         │   Cloud SQL)             │   <- servidor de BD
                         └─────────────────────────┘
```

## Componentes y dónde están

| Resultado esperado                          | Dónde está implementado |
|----------------------------------------------|--------------------------|
| Implementación de contenedores Docker         | `backend/Dockerfile`, `docker-compose.yml` |
| Despliegue en AWS, Azure y Google Cloud       | `terraform/aws/`, `terraform/azure/`, `terraform/gcp/` |
| Web Service SOAP (con WSDL)                   | `backend/src/soap/reportaMTY.wsdl`, `backend/src/soap/reportaSoapService.js` — montado en `/wsdl` junto al REST. Ver `docs/SOAP_Y_TERCEROS.md` |
| API's a terceros                              | `backend/src/routes/terceros.js` — geocodificación inversa (OpenStreetMap Nominatim) y clima (Open-Meteo). Ver `docs/SOAP_Y_TERCEROS.md` |
| Configuración de servidor de aplicaciones     | `backend/src/` (Node.js/Express), ECS Fargate / Container Apps / Cloud Run |
| Implementación de servidor de base de datos   | `db/init.sql`, RDS / Azure PostgreSQL / Cloud SQL |
| Configuración de balanceo de carga            | `nginx/nginx.conf` (local), ALB / Application Gateway / Cloud Load Balancing |
| Asociación de dominio DNS                     | `terraform/*/main.tf` (registros Route53 / Azure DNS / Cloud DNS) |
| Implementación de certificados SSL/TLS        | Certbot+Nginx (`docker-compose.prod.yml`), ACM / certificado de Container Apps / certificado administrado de Cloud Run |
| Infraestructura segura, escalable y de alta disponibilidad | 2+ réplicas del backend, Multi-AZ/zona-redundante en la BD, autoescalado, grupos de seguridad restrictivos, HTTPS forzado |

## Por qué este diseño

- **Contenedores en vez de servidores fijos:** la misma imagen Docker corre
  igual en tu laptop, en AWS, Azure o GCP — solo cambia dónde se ejecuta.
- **Dos réplicas como mínimo:** si una instancia falla, el balanceador
  redirige el tráfico a la otra (alta disponibilidad).
- **Base de datos administrada con Multi-AZ:** evita un punto único de falla
  en la capa de datos.
- **HTTPS obligatorio:** todo el tráfico HTTP se redirige a HTTPS, y los
  certificados se renuevan automáticamente (Let's Encrypt o certificados
  administrados de la nube).
- **Seguridad de red:** los grupos de seguridad solo permiten que el
  balanceador hable con el backend, y el backend con la base de datos — la
  base de datos nunca queda expuesta a Internet directamente.
