# Shorts videos on Amazon S3 and CloudFront

Videos and covers go from the partner's browser straight to a private S3 bucket
and are played through the CloudFront CDN. The website, API and database stay on
the current hosting. Without the `.env` values below, shorts are stored on the
web server as before.

1. The API gives the browser a signed form for one file in `incoming/` (one hour, 20 MB for a video, 5 MB for a cover).
2. The browser uploads to S3.
3. When the partner posts, the API checks the file's real type and size, copies it to `shorts/`, and deletes the original.
4. CloudFront serves `shorts/` only.

Code: `app/Core/ObjectStorage.php`, `ShortsService::acceptFile()`, `uploadShortFile()` in `client/src/lib/shorts.js`.

## Setup

Replace `YOUR-BUCKET`, `ACCOUNT_ID` and `DISTRIBUTION_ID` below.

### 1. Bucket

Create an S3 bucket in **Mumbai (ap-south-1)**. Keep "Block all public access" on.
Avoid dots in the name.

Permissions > CORS:

```json
[{
  "AllowedOrigins": ["https://redhouse.co.in", "https://www.redhouse.co.in"],
  "AllowedMethods": ["POST"],
  "AllowedHeaders": ["*"],
  "MaxAgeSeconds": 3600
}]
```

Management > Lifecycle rule: prefix `incoming/`, expire objects after **1 day**.
This clears videos that were uploaded but never posted.

### 2. Key for the API

Create an IAM user with no console access and this policy, then an access key for it:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
    "Resource": ["arn:aws:s3:::YOUR-BUCKET/incoming/*", "arn:aws:s3:::YOUR-BUCKET/shorts/*"]
  }]
}
```

### 3. CloudFront

1. Create a distribution with the bucket as origin and **Origin access control**.
2. Viewer protocol: redirect HTTP to HTTPS. Methods: GET, HEAD. Cache policy: CachingOptimized.
3. Alternate domain name: `cdn.redhouse.co.in`, with a certificate from Certificate Manager in **us-east-1** (CloudFront requires that region).
4. Add a DNS CNAME record: `cdn` to the distribution's `xxxx.cloudfront.net` name.

Bucket policy. It leaves out `incoming/`, so unchecked files are never public:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::YOUR-BUCKET/shorts/*",
    "Condition": { "StringEquals": { "AWS:SourceArn": "arn:aws:cloudfront::ACCOUNT_ID:distribution/DISTRIBUTION_ID" } }
  }]
}
```

### 4. Block direct downloads

The `.htaccess` rule doesn't reach the CDN. Create a CloudFront Function from
`docs/cloudfront-shorts-guard.js`, publish it, and attach it to the default
behaviour as **Viewer request**. It deters downloading; it can't prevent it.

### 5. API settings

In the live `server/.env`. Never put the secret in the client or in git:

```
S3_BUCKET=YOUR-BUCKET
S3_REGION=ap-south-1
S3_KEY=
S3_SECRET=
CDN_URL=https://cdn.redhouse.co.in
```

Settle the CDN address before the first post: each short stores its full URL.

## Check

- Post a short. Its video address should start with `CDN_URL`, and it should play and seek on an iPhone and an Android phone.
- Opening the video address in a new tab should be refused.
- If an upload fails, look at the browser console (usually the bucket's CORS rule), then `storage/logs`.

A deleted short is removed from S3 at once and can stay in the CDN's cache for up to a day.
