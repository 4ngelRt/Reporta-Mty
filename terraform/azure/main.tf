terraform {
  required_version = ">= 1.5"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
}

provider "azurerm" {
  features {}
}

resource "azurerm_resource_group" "this" {
  name     = "${var.project_name}-rg"
  location = var.location
}

# ---------------------------------------------------------------------------
# Servidor de base de datos: Azure Database for PostgreSQL Flexible Server
# Zona de disponibilidad + alta disponibilidad activada para HA.
# ---------------------------------------------------------------------------
resource "azurerm_postgresql_flexible_server" "this" {
  name                   = "${var.project_name}-db"
  resource_group_name    = azurerm_resource_group.this.name
  location               = azurerm_resource_group.this.location
  version                = "16"
  administrator_login    = var.db_admin_user
  administrator_password = var.db_admin_password
  storage_mb             = 32768
  sku_name               = "GP_Standard_D2s_v3"
  zone                   = "1"

  high_availability {
    mode                      = "ZoneRedundant"
    standby_availability_zone = "2"
  }

  backup_retention_days = 7
}

resource "azurerm_postgresql_flexible_server_database" "app" {
  name      = var.db_name
  server_id = azurerm_postgresql_flexible_server.this.id
  collation = "en_US.utf8"
  charset   = "utf8"
}

resource "azurerm_postgresql_flexible_server_firewall_rule" "allow_azure_services" {
  name             = "AllowAzureServices"
  server_id        = azurerm_postgresql_flexible_server.this.id
  start_ip_address = "0.0.0.0"
  end_ip_address   = "0.0.0.0"
}

# ---------------------------------------------------------------------------
# Servidor de aplicaciones: Azure Container Apps
# Escala entre min_replicas y max_replicas -> balanceo de carga y HA
# administrados automaticamente por la plataforma.
# ---------------------------------------------------------------------------
resource "azurerm_log_analytics_workspace" "this" {
  name                = "${var.project_name}-logs"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
}

resource "azurerm_container_app_environment" "this" {
  name                       = "${var.project_name}-env"
  resource_group_name        = azurerm_resource_group.this.name
  location                   = azurerm_resource_group.this.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.this.id
}

resource "azurerm_container_app" "backend" {
  name                         = "${var.project_name}-backend"
  resource_group_name          = azurerm_resource_group.this.name
  container_app_environment_id = azurerm_container_app_environment.this.id
  revision_mode                = "Single"

  template {
    min_replicas = var.min_replicas
    max_replicas = var.max_replicas

    container {
      name   = "backend"
      image  = var.container_image
      cpu    = 0.5
      memory = "1Gi"

      env {
        name  = "DB_HOST"
        value = azurerm_postgresql_flexible_server.this.fqdn
      }
      env {
        name  = "DB_NAME"
        value = var.db_name
      }
      env {
        name  = "DB_USER"
        value = var.db_admin_user
      }
      env {
        name        = "DB_PASSWORD"
        secret_name = "db-password"
      }
      env {
        name  = "DB_SSL"
        value = "true"
      }

      liveness_probe {
        transport = "HTTP"
        path      = "/api/health"
        port      = 3000
      }
    }
  }

  secret {
    name  = "db-password"
    value = var.db_admin_password
  }

  ingress {
    external_enabled = true
    target_port      = 3000
    transport         = "auto"

    traffic_weight {
      percentage      = 100
      latest_revision = true
    }
  }
}

# Certificado SSL/TLS gestionado automaticamente por Azure para el dominio
resource "azurerm_container_app_custom_domain" "api" {
  name                                     = var.domain_name
  container_app_id                         = azurerm_container_app.backend.id
  certificate_binding_type                 = "SniEnabled"
  azurerm_container_app_environment_certificate_id = null
}

# ---------------------------------------------------------------------------
# DNS: registro CNAME apuntando al dominio publico del Container App
# ---------------------------------------------------------------------------
resource "azurerm_dns_cname_record" "api" {
  name                = trimsuffix(var.domain_name, ".${var.dns_zone_name}")
  zone_name           = var.dns_zone_name
  resource_group_name = azurerm_resource_group.this.name
  ttl                 = 300
  record              = azurerm_container_app.backend.latest_revision_fqdn
}
