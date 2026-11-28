variable "region" {
  description = "AWS region for the S3 buckets. Must match S3_REGION in the Edge Function secrets."
  type        = string
  default     = "us-east-1"
}

variable "name_prefix" {
  description = "Prefix for resource names (a random suffix is added for global S3 uniqueness)."
  type        = string
  default     = "photo-frame"
}

variable "extra_cors_origins" {
  description = "Additional origins allowed to PUT to the photos bucket (e.g. a custom domain). The CloudFront URL is allowed automatically."
  type        = list(string)
  default     = []
}

variable "tags" {
  description = "Tags applied to all resources."
  type        = map(string)
  default     = { project = "photo-frame-dashboard" }
}
