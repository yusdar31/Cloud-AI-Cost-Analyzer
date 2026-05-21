output "billing_alarm_name" {
  value = aws_cloudwatch_metric_alarm.billing_spike.alarm_name
}
