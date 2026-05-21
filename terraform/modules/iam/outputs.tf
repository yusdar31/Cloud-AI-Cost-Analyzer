output "collector_role_arn" {
  value = aws_iam_role.collector.arn
}

output "collector_policy_arn" {
  value = aws_iam_policy.readonly.arn
}

