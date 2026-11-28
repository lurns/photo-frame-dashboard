locals {
  shell_bucket  = "${var.name_prefix}-shell-${random_id.suffix.hex}"
  photos_bucket = "${var.name_prefix}-photos-${random_id.suffix.hex}"
}

resource "random_id" "suffix" {
  byte_length = 3
}

# ---------------------------------------------------------------------------
# Buckets (both private; CloudFront reaches them via Origin Access Control)
# ---------------------------------------------------------------------------
resource "aws_s3_bucket" "shell" {
  bucket = local.shell_bucket
  tags   = var.tags
}

resource "aws_s3_bucket" "photos" {
  bucket = local.photos_bucket
  tags   = var.tags
}

resource "aws_s3_bucket_public_access_block" "shell" {
  bucket                  = aws_s3_bucket.shell.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_public_access_block" "photos" {
  bucket                  = aws_s3_bucket.photos.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# The phone uploads directly to S3 via a presigned PUT, and the frame fetches photos
# via presigned GET — both from the dashboard origin, so the photos bucket must allow
# cross-origin PUT and GET. The bucket itself stays private; only presigned URLs work.
resource "aws_s3_bucket_cors_configuration" "photos" {
  bucket = aws_s3_bucket.photos.id

  cors_rule {
    allowed_methods = ["GET", "PUT"]
    allowed_origins = concat(["https://${aws_cloudfront_distribution.this.domain_name}"], var.extra_cors_origins)
    allowed_headers = ["content-type"]
    max_age_seconds = 3000
  }
}

# ---------------------------------------------------------------------------
# CloudFront: one distribution, two origins (shell default, photos under /photos/*)
# ---------------------------------------------------------------------------
resource "aws_cloudfront_origin_access_control" "oac" {
  name                              = "${var.name_prefix}-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "this" {
  enabled             = true
  default_root_object = "index.html"
  price_class         = "PriceClass_100"
  comment             = "${var.name_prefix} dashboard"
  tags                = var.tags

  origin {
    origin_id                = "shell"
    domain_name              = aws_s3_bucket.shell.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.oac.id
  }

  default_cache_behavior {
    target_origin_id       = "shell"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    # AWS managed "CachingOptimized" policy.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  }

  # SPA fallback: unknown paths return index.html so client-side routing works
  # (e.g. /upload). S3 + OAC returns 403 for a missing object.
  custom_error_response {
    error_code         = 403
    response_code      = 200
    response_page_path = "/index.html"
  }
  custom_error_response {
    error_code         = 404
    response_code      = 200
    response_page_path = "/index.html"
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

# ---------------------------------------------------------------------------
# Bucket policies: allow this CloudFront distribution to read objects (OAC)
# ---------------------------------------------------------------------------
data "aws_iam_policy_document" "shell_oac" {
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.shell.arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.this.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "shell" {
  bucket = aws_s3_bucket.shell.id
  policy = data.aws_iam_policy_document.shell_oac.json
}

# Note: the photos bucket has NO public/CloudFront read policy. It is reached only
# through presigned GET URLs minted by the Edge Function for the logged-in frame.

# ---------------------------------------------------------------------------
# IAM user for the Edge Function to presign uploads (PutObject on photos only)
# ---------------------------------------------------------------------------
resource "aws_iam_user" "presign" {
  name = "${var.name_prefix}-presign"
  tags = var.tags
}

data "aws_iam_policy_document" "presign" {
  statement {
    # PutObject for uploads, GetObject so the function can mint presigned read URLs.
    actions   = ["s3:PutObject", "s3:GetObject"]
    resources = ["${aws_s3_bucket.photos.arn}/photos/*"]
  }
}

resource "aws_iam_user_policy" "presign" {
  name   = "put-photos"
  user   = aws_iam_user.presign.name
  policy = data.aws_iam_policy_document.presign.json
}

resource "aws_iam_access_key" "presign" {
  user = aws_iam_user.presign.name
}
