variable "aws_region" {
  description = "Región de AWS donde se despliega"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  type    = string
  default = "reporta-mty"
}

variable "domain_name" {
  description = "Dominio para la API, ej: api.reportamty.com"
  type        = string
}

variable "hosted_zone_id" {
  description = "ID de la zona Route53 ya existente para el dominio raíz"
  type        = string
}

variable "container_image" {
  description = "Imagen Docker del backend (ej. en ECR): <account>.dkr.ecr.<region>.amazonaws.com/reporta-mty-backend:latest"
  type        = string
}

variable "desired_count" {
  description = "Número de réplicas del backend (alta disponibilidad)"
  type        = number
  default     = 2
}

variable "db_username" {
  type    = string
  default = "reporta_user"
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "db_name" {
  type    = string
  default = "reporta_mty"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "multi_az" {
  description = "Activar Multi-AZ en RDS para alta disponibilidad"
  type        = bool
  default     = true
}
