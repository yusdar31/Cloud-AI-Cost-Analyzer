output "sns_topic_arn" {
  value = aws_sns_topic.budget_alerts.arn
}

output "sns_topic_name" {
  value = aws_sns_topic.budget_alerts.name
}

output "budget_name" {
  value = aws_budgets_budget.monthly.name
}
