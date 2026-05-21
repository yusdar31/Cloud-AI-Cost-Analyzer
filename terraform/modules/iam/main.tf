data "aws_iam_policy_document" "assume_role" {
  statement {
    effect = "Allow"

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }

    actions = ["sts:AssumeRole"]
  }
}

data "aws_iam_policy_document" "readonly" {
  statement {
    effect = "Allow"
    actions = [
      "ce:GetCostAndUsage",
      "ce:GetCostForecast",
      "cloudwatch:GetMetricData",
      "cloudwatch:GetMetricStatistics",
      "cloudwatch:ListMetrics",
      "ec2:Describe*",
      "rds:Describe*",
      "s3:ListAllMyBuckets",
      "s3:GetLifecycleConfiguration",
      "s3:GetBucketLocation",
      "tag:GetResources"
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role" "collector" {
  name               = var.collector_role_name
  assume_role_policy = data.aws_iam_policy_document.assume_role.json

  tags = {
    Project = var.project_name
  }
}

resource "aws_iam_policy" "readonly" {
  name   = "${var.project_name}-readonly"
  policy = data.aws_iam_policy_document.readonly.json
}

resource "aws_iam_role_policy_attachment" "collector" {
  role       = aws_iam_role.collector.name
  policy_arn = aws_iam_policy.readonly.arn
}

