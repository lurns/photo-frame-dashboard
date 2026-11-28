terraform {
  required_version = ">= 1.6"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # State starts local (gitignored). To promote to a remote S3 backend later,
  # uncomment and fill in — you already have AWS:
  #
  # backend "s3" {
  #   bucket = "your-tf-state-bucket"
  #   key    = "photo-frame/terraform.tfstate"
  #   region = "us-east-1"
  # }
}

provider "aws" {
  region = var.region
}
