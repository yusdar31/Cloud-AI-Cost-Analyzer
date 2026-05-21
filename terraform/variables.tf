variable "aws_region" {
  description = "AWS region used for FinOps resources."
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Prefix for provisioned resources."
  type        = string
  default     = "cloudcost-ai-advisor"
}

variable "billing_region" {
  description = "Region used for AWS billing metrics. CloudWatch billing metrics are published in us-east-1."
  type        = string
  default     = "us-east-1"
}

variable "collector_role_name" {
  description = "IAM role name for the read-only collector."
  type        = string
  default     = "cloudcost-ai-advisor-collector"
}

variable "monthly_budget_limit" {
  description = "Monthly AWS budget limit in USD."
  type        = string
  default     = "500"
}

variable "budget_alert_email" {
  description = "Optional email address for budget and billing alerts."
  type        = string
  default     = ""
}

variable "cost_alarm_threshold" {
  description = "Billing alarm threshold in USD."
  type        = number
  default     = 450
}
