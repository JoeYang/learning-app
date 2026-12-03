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
