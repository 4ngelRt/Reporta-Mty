terraform {
  required_version = ">= 1.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# ---------------------------------------------------------------------------
# Servidor de base de datos: Cloud SQL PostgreSQL con alta disponibilidad
# (regional, con failover automatico entre zonas).
# ---------------------------------------------------------------------------
resource "google_sql_database_instance" "this" {
  name             = "${var.project_name}-db"
  database_version = "POSTGRES_16"
  region           = var.region

  settings {
    tier              = "db-custom-1-3840"
    availability_type = "REGIONAL"   # Multi-zona = alta disponibilidad

    backup_configuration {
      enabled    = true
      start_time = "03:00"
    }

    ip_configuration {
      ipv4_enabled = false
      # En produccion: usar VPC privada (google_compute_network) en vez de IP publica
    }
  }

  deletion_protection = false
}

resource "google_sql_database" "app" {
  name     = var.db_name
  instance = google_sql_database_instance.this.name
}

resource "google_sql_user" "app" {
  name     = var.db_user
  instance = google_sql_database_instance.this.name
  password = var.db_password
}

# ---------------------------------------------------------------------------
# Servidor de aplicaciones: Cloud Run (contenedores serverless, autoescala)
# min_instances >= 2 garantiza alta disponibilidad entre zonas de la region.
# ---------------------------------------------------------------------------
resource "google_cloud_run_v2_service" "backend" {
  name     = "${var.project_name}-backend"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    scaling {
      min_instance_count = var.min_instances
      max_instance_count = var.max_instances
    }

    containers {
      image = var.container_image

      ports {
        container_port = 3000
      }

      env {
        name  = "DB_HOST"
        value = google_sql_database_instance.this.public_ip_address
      }
      env {
        name  = "DB_NAME"
        value = var.db_name
      }
      env {
        name  = "DB_USER"
        value = var.db_user
      }
      env {
        name  = "DB_PASSWORD"
        value = var.db_password
      }
      env {
        name  = "DB_SSL"
        value = "true"
      }

      startup_probe {
        http_get {
          path = "/api/health"
          port = 3000
        }
        initial_delay_seconds = 5
        period_seconds        = 10
      }
    }

    vpc_access {
      connector = null
      egress    = "PRIVATE_RANGES_ONLY"
    }
  }

  traffic {
    type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
    percent = 100
  }
}

# Permite invocaciones publicas (la API es publica; el control de acceso
# fino se hace a nivel de aplicacion / Firebase Auth en el frontend)
resource "google_cloud_run_v2_service_iam_member" "public" {
  name     = google_cloud_run_v2_service.backend.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ---------------------------------------------------------------------------
# Dominio + certificado SSL/TLS administrado automaticamente por Google
# ---------------------------------------------------------------------------
resource "google_cloud_run_domain_mapping" "api" {
  name     = var.domain_name
  location = var.region

  metadata {
    namespace = var.project_id
  }

  spec {
    route_name = google_cloud_run_v2_service.backend.name
  }
}

# ---------------------------------------------------------------------------
# DNS: registro CNAME en Cloud DNS apuntando al dominio de Cloud Run
# ---------------------------------------------------------------------------
resource "google_dns_record_set" "api" {
  name         = "${var.domain_name}."
  managed_zone = var.dns_zone_name
  type         = "CNAME"
  ttl          = 300
  rrdatas      = ["ghs.googlehosted.com."]
}
