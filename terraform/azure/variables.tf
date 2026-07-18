variable "location" {
  type    = string
  default = "Mexico Central"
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
  description = "Nombre de la zona DNS raiz ya existente, ej: reportamty.com"
  type        = string
}

variable "container_image" {
  description = "Imagen del backend, ej: reportamtyacr.azurecr.io/backend:latest"
  type        = string
}

variable "min_replicas" {
  type    = number
  default = 2
}

variable "max_replicas" {
  type    = number
  default = 5
}

variable "db_admin_user" {
  type    = string
  default = "reporta_user"
}

variable "db_admin_password" {
  type      = string
  sensitive = true
}

variable "db_name" {
  type    = string
  default = "reporta_mty"
}
