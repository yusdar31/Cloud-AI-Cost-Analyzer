module "iam" {
  source              = "./modules/iam"
  project_name        = var.project_name
  collector_role_name = var.collector_role_name
}

module "budgets" {
  source               = "./modules/budgets"
  project_name         = var.project_name
  monthly_budget_limit = var.monthly_budget_limit
  budget_alert_email   = var.budget_alert_email
}

module "monitoring" {
  source               = "./modules/monitoring"
  providers            = { aws = aws.billing }
  project_name         = var.project_name
  cost_alarm_threshold = var.cost_alarm_threshold
  sns_topic_arn        = module.budgets.sns_topic_arn
}
