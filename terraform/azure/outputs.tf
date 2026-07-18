output "container_app_fqdn" {
  value = azurerm_container_app.backend.latest_revision_fqdn
}

output "api_url" {
  value = "https://${var.domain_name}"
}

output "postgres_fqdn" {
  value = azurerm_postgresql_flexible_server.this.fqdn
}
