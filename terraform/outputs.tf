output "aws_region" {
  value = var.aws_region
}

output "billing_region" {
  value = var.billing_region
}

output "collector_role_arn" {
  value = module.iam.collector_role_arn
}

output "collector_role_name" {
  value = var.collector_role_name
}

output "collector_policy_arn" {
  value = module.iam.collector_policy_arn
}

output "budget_name" {
  value = module.budgets.budget_name
}

output "sns_topic_arn" {
  value = module.budgets.sns_topic_arn
}

output "sns_topic_name" {
  value = module.budgets.sns_topic_name
}

output "billing_alarm_name" {
  value = module.monitoring.billing_alarm_name
}

output "provisioned_service_names" {
  value = [
    "AWS IAM",
    "AWS Budgets",
    "Amazon SNS",
    "Amazon CloudWatch"
  ]
}
