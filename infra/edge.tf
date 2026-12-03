# The edge: CloudFront in front of the bucket and the Lambda. It is the gate. Without the
# four signed cookies it serves only /login.html and /api/login; a refusal is shown as the
# login page (docs/gate.md, docs/deploy.md). Our own code never answers 403.

# ---------- the cookies' key ----------

resource "aws_cloudfront_public_key" "signing" {
  name_prefix = "${local.name}-"
  comment     = "Checks the login cookies of the learning app"
  encoded_key = file(var.signing_public_key_file)

  lifecycle {
    create_before_destroy = true # new keys: the new one is in place before the old one goes
  }
}

resource "aws_cloudfront_key_group" "signing" {
  name  = local.name
  items = [aws_cloudfront_public_key.signing.id]
}

# ---------- how CloudFront signs its calls to the origins ----------

resource "aws_cloudfront_origin_access_control" "files" {
  name                              = "${local.name}-files"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_origin_access_control" "api" {
  name                              = "${local.name}-api"
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# ---------- the headers ----------

# Every page and the API. The app frames its own items, so frames from the same origin
# are allowed and frames from any other site are not.
resource "aws_cloudfront_response_headers_policy" "site" {
  name = "${local.name}-site"

  security_headers_config {
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "SAMEORIGIN"
      override     = true
    }
    referrer_policy {
      referrer_policy = "no-referrer"
      override        = true
    }
    strict_transport_security {
      access_control_max_age_sec = 31536000
      override                   = true
    }
  }
  custom_headers_config {
    items {
      header   = "X-Robots-Tag"
      value    = "noindex, nofollow"
      override = true
    }
  }
}

# The same, and a sandbox for what is under /items/*. Items are pages made by later
# features. The sandbox gives each one an opaque origin: its scripts run, but it has no
# access to the app's cookies, storage or pages.
resource "aws_cloudfront_response_headers_policy" "items" {
  name = "${local.name}-items"

  security_headers_config {
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "SAMEORIGIN"
      override     = true
    }
    referrer_policy {
      referrer_policy = "no-referrer"
      override        = true
    }
    strict_transport_security {
      access_control_max_age_sec = 31536000
      override                   = true
    }
    content_security_policy {
      content_security_policy = "sandbox allow-scripts"
      override                = true
    }
  }
  custom_headers_config {
    items {
      header   = "X-Robots-Tag"
      value    = "noindex, nofollow"
      override = true
    }
  }
}

# ---------- the distribution ----------

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  comment             = "Joe's learning app"
  default_root_object = "index.html"
  price_class         = "PriceClass_All" # the cheaper classes leave out Australia's edge locations
  http_version        = "http2and3"

  origin {
    origin_id                = "files"
    domain_name              = aws_s3_bucket.files.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.files.id
  }

  origin {
    origin_id                = "api"
    domain_name              = trimsuffix(trimprefix(aws_lambda_function_url.api.function_url, "https://"), "/")
    origin_access_control_id = aws_cloudfront_origin_access_control.api.id

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # Every page and file of the app: only with the login cookies.
  default_cache_behavior {
    target_origin_id           = "files"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.cache_files
    response_headers_policy_id = aws_cloudfront_response_headers_policy.site.id
    trusted_key_groups         = [aws_cloudfront_key_group.signing.id]
    compress                   = true
  }

  # The two addresses that are open: the login page and the login itself.
  ordered_cache_behavior {
    path_pattern               = "/login.html"
    target_origin_id           = "files"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.cache_files
    response_headers_policy_id = aws_cloudfront_response_headers_policy.site.id
    compress                   = true
  }

  ordered_cache_behavior {
    path_pattern               = "/api/login"
    target_origin_id           = "api"
    viewer_protocol_policy     = "https-only"
    allowed_methods            = local.every_method
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.cache_nothing
    origin_request_policy_id   = local.pass_all_but_host
    response_headers_policy_id = aws_cloudfront_response_headers_policy.site.id
  }

  # The rest of the API: only with the login cookies.
  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = "api"
    viewer_protocol_policy     = "https-only"
    allowed_methods            = local.every_method
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.cache_nothing
    origin_request_policy_id   = local.pass_all_but_host
    response_headers_policy_id = aws_cloudfront_response_headers_policy.site.id
    trusted_key_groups         = [aws_cloudfront_key_group.signing.id]
  }

  # The items that features make: only with the login cookies, and in a sandbox.
  ordered_cache_behavior {
    path_pattern               = "/items/*"
    target_origin_id           = "files"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.cache_files
    response_headers_policy_id = aws_cloudfront_response_headers_policy.items.id
    trusted_key_groups         = [aws_cloudfront_key_group.signing.id]
    compress                   = true
  }

  # No cookies, or old ones: show the login page in place of what was asked for. Our own
  # code never answers 403. A page that is not there stays a 404.
  custom_error_response {
    error_code            = 403
    response_code         = 403
    response_page_path    = "/login.html"
    error_caching_min_ttl = 0
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

# ---------- who may reach the origins ----------

# Only this distribution may read the files. Listing lets a missing file answer 404, not
# 403: a 403 would be shown as the login page.
resource "aws_s3_bucket_policy" "files" {
  bucket = aws_s3_bucket.files.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = ["s3:GetObject", "s3:ListBucket"]
      Resource  = [aws_s3_bucket.files.arn, "${aws_s3_bucket.files.arn}/*"]
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.site.arn } }
    }]
  })
}

resource "aws_lambda_permission" "edge_url" {
  statement_id           = "CloudFrontMayCallTheUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.api.function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.site.arn
  function_url_auth_type = "AWS_IAM"
}

resource "aws_lambda_permission" "edge_invoke" {
  statement_id  = "CloudFrontMayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "cloudfront.amazonaws.com"
  source_arn    = aws_cloudfront_distribution.site.arn
}
