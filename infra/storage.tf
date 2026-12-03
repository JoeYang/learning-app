# The private bucket for the site's files, and the table for the gate's counts and the
# results of later features.

resource "aws_s3_bucket" "files" {
  bucket = "${local.name}-${data.aws_caller_identity.me.account_id}"
}

resource "aws_s3_bucket_public_access_block" "files" {
  bucket                  = aws_s3_bucket.files.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# The gate's wrong tries are items with pk = TRY and a TTL in "expires", so they remove
# themselves (docs/gate.md). Later features put their own items under other pk values.
resource "aws_dynamodb_table" "events" {
  name         = local.name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }
  ttl {
    attribute_name = "expires"
    enabled        = true
  }
  point_in_time_recovery {
    enabled = true
  }
}
