output "alb_dns_name" {
  value = aws_lb.this.dns_name
}

output "api_url" {
  value = "https://${var.domain_name}"
}

output "rds_endpoint" {
  value = aws_db_instance.postgres.address
}
