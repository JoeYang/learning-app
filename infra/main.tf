# Joe's learning app on AWS, in Sydney: private files in S3, CloudFront in front with a
# signed-cookie gate, one Lambda for the API (packages/api) and one DynamoDB table.
#
#   npm run deploy -- --profile NAME --dry-run   shows every step; changes nothing
#   npm run deploy -- --profile NAME             packages, plans, asks, applies, publishes
#
# Run it through that command (tools/src/deploy): it makes the two files this needs, the
# Lambda's zip and the public key, and passes their paths. No secret is in this code or
# in the state: the signing key and the passcode's hash are put into Parameter Store by
# the command, never by Terraform. The design is in docs/deploy.md.

terraform {
  required_version = ">= 1.9"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "ap-southeast-2" # Sydney: where the person is, and where the data stays

  default_tags {
    tags = { project = "learning-app" }
  }
}

variable "lambda_zip" {
  description = "The Lambda's code, made by the deploy command (npm run deploy)."
  type        = string
  default     = "../.deploy/lambda.zip"
}

variable "signing_public_key_file" {
  description = "The public half of the key that signs the login cookies, made by: npm run deploy -- new-keys"
  type        = string
  default     = "../.deploy/signing-public.pem"
}

# This AWS account lets its deploy role create a role only under one path, and only with
# one permissions boundary attached. In another account, set both to "".
variable "role_path" {
  description = "The IAM path for the Lambda's role."
  type        = string
  default     = "/deploy/"
}

variable "permissions_boundary" {
  description = "The name of the permissions boundary policy the Lambda's role must carry. Empty for none."
  type        = string
  default     = "DeployRoleBoundary"
}

data "aws_caller_identity" "me" {}
data "aws_region" "here" {}

locals {
  # Also the Parameter Store path that packages/api reads: /learning-app/...
  name             = "learning-app"
  parameter_prefix = "/${local.name}"

  # AWS's own policies: cache files well, never cache the API, and pass the viewer's
  # headers and cookies to the API.
  cache_files       = "658327ea-f89d-4fab-a63d-7e88639e58f6" # CachingOptimized
  cache_nothing     = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # CachingDisabled
  pass_all_but_host = "b689b0a8-53d0-40ab-baf2-68738e2966ac" # AllViewerExceptHostHeader
  every_method      = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
}
