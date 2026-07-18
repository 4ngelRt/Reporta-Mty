variable "project_id" {
  description = "ID del proyecto en Google Cloud"
  type        = string
}

variable "region" {
  type    = string
  default = "us-central1"
}

variable "project_name" {
  type    = string
  default = "reporta-mty"
}

variable "domain_name" {
  description = "Dominio para la API, ej: api.reportamty.com"
  type        = string
}

variable "dns_zone_name" {
  description = "Nombre del recurso de Cloud DNS managed zone existente"
  type        = string
}

variable "container_image" {
  description = "Imagen del backend en Artifact Registry, ej: us-central1-docker.pkg.dev/PROJECT/repo/backend:latest"
  type        = string
}

variable "min_instances" {
  type    = number
  default = 2
}

variable "max_instances" {
  type    = number
  default = 10
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "db_user" {
  type    = string
  default = "reporta_user"
}

variable "db_name" {
  type    = string
  default = "reporta_mty"
}
