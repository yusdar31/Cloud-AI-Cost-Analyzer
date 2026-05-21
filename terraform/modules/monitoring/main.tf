resource "aws_cloudwatch_metric_alarm" "billing_spike" {
  alarm_name          = "${var.project_name}-billing-spike"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "EstimatedCharges"
  namespace           = "AWS/Billing"
  period              = 21600
  statistic           = "Maximum"
  threshold           = var.cost_alarm_threshold
  alarm_description   = "Alerts when estimated AWS charges exceed the configured FinOps threshold."
  alarm_actions       = [var.sns_topic_arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    Currency = "USD"
  }
}

