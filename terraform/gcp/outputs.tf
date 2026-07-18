output "cloud_run_url" {
  value = google_cloud_run_v2_service.backend.uri
}

output "api_url" {
  value = "https://${var.domain_name}"
}

output "cloud_sql_connection_name" {
  value = google_sql_database_instance.this.connection_name
}
