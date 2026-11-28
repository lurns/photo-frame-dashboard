# --- Front-end / dashboard ---
output "cloudfront_url" {
  description = "Dashboard URL — the kiosk target, and ALLOWED_ORIGIN for the Edge Function."
  value       = "https://${aws_cloudfront_distribution.this.domain_name}"
}

output "shell_bucket" {
  description = "S3 bucket for the built SvelteKit app. Deploy with: aws s3 sync app/build s3://<this> --delete"
  value       = aws_s3_bucket.shell.bucket
}

output "cloudfront_distribution_id" {
  description = "For cache invalidation after a deploy."
  value       = aws_cloudfront_distribution.this.id
}

# --- Photos / Edge Function secrets ---
output "photos_bucket" {
  description = "Set as S3_BUCKET in the Edge Function secrets."
  value       = aws_s3_bucket.photos.bucket
}

output "s3_region" {
  description = "Set as S3_REGION in the Edge Function secrets."
  value       = var.region
}

output "presign_access_key_id" {
  description = "Set as S3_ACCESS_KEY_ID in the Edge Function secrets."
  value       = aws_iam_access_key.presign.id
}

output "presign_secret_access_key" {
  description = "Set as S3_SECRET_ACCESS_KEY in the Edge Function secrets. Store in Supabase secrets only — never commit."
  value       = aws_iam_access_key.presign.secret
  sensitive   = true
}
