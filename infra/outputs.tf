# What the Lambda must know about the site it serves: its address, and the id of the
# public key that CloudFront trusts. Not a secret. The signing key and the passcode's hash
# are the other two parameters at this prefix; the deploy command puts them there, so they
# never pass through Terraform or its state.
resource "aws_ssm_parameter" "site" {
  name = "${local.parameter_prefix}/site"
  type = "String"
  value = jsonencode({
    domain    = aws_cloudfront_distribution.site.domain_name
    keyPairId = aws_cloudfront_public_key.signing.id
  })
}

# What the deploy command reads, to upload the app and to check the site.
output "domain" {
  value = aws_cloudfront_distribution.site.domain_name
}

output "distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "bucket" {
  value = aws_s3_bucket.files.bucket
}

output "table" {
  value = aws_dynamodb_table.events.name
}
