# The API: one Lambda (packages/api), reached only through CloudFront, with a role that
# can do nothing else.

# This account lets its deploy role create a role only under one path, and only with one
# permissions boundary attached. In another account both variables may be "".
resource "aws_iam_role" "api" {
  name = "${local.name}-api"
  path = var.role_path == "" ? "/" : var.role_path
  permissions_boundary = (var.permissions_boundary == "" ? null :
  "arn:aws:iam::${data.aws_caller_identity.me.account_id}:policy/${var.permissions_boundary}")
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

# Least privilege: its own log group, the one table, the site's own parameters, two S3
# rights on objects under items/ only (infra/edge.tf serves them, gated): to write them
# (a publish writes manifest.json, and hands out a form to upload the entry file) and to
# read them (a confirm checks what was uploaded), and one right on Polly: to speak. It
# cannot list the bucket, delete anything, or touch an object outside items/.
resource "aws_iam_role_policy" "api" {
  name = "${local.name}-api"
  role = aws_iam_role.api.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.api.arn}:*"
      },
      {
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:Query"]
        Resource = aws_dynamodb_table.events.arn
      },
      {
        Effect   = "Allow"
        Action   = "ssm:GetParameters"
        Resource = "arn:aws:ssm:${data.aws_region.here.region}:${data.aws_caller_identity.me.account_id}:parameter${local.parameter_prefix}/*"
      },
      {
        Effect    = "Allow"
        Action    = "kms:Decrypt"
        Resource  = "*" # only through Parameter Store, and the role can read only the site's own parameters
        Condition = { StringEquals = { "kms:ViaService" = "ssm.${data.aws_region.here.region}.amazonaws.com" } }
      },
      {
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:GetObject"]
        Resource = "${aws_s3_bucket.files.arn}/items/*"
      },
      {
        Effect   = "Allow"
        Action   = "polly:SynthesizeSpeech"
        Resource = "*" # speech has no resource of its own to name; this right is the whole of Polly's
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${local.name}-api"
  retention_in_days = 30
}

# The code is one file, lambda.mjs, made by the deploy command from packages/api/src/lambda.ts.
resource "aws_lambda_function" "api" {
  function_name    = "${local.name}-api"
  role             = aws_iam_role.api.arn
  runtime          = "nodejs26.x" # the Node major in .nvmrc; tools/src/deploy/infra.test.ts checks it
  architectures    = ["x86_64"]
  handler          = "lambda.handler"
  filename         = var.lambda_zip
  source_code_hash = filebase64sha256(var.lambda_zip)
  timeout          = 25 # a speech call may take 20 seconds (packages/api/src/owner/polly.ts); CloudFront waits 30
  memory_size      = 256

  environment {
    variables = {
      TABLE            = aws_dynamodb_table.events.name
      BUCKET           = aws_s3_bucket.files.bucket
      PARAMETER_PREFIX = local.parameter_prefix
    }
  }
  depends_on = [aws_cloudwatch_log_group.api]
}

# The function's address answers only requests that CloudFront has signed.
resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "AWS_IAM"
}
