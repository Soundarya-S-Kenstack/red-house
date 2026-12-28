# Shorts: architecture

A vertical, swipeable video feed. Channel Partners upload a short video either
for one of their existing listings or as a new promotion with its own details.
Super Admins can post too, as Red House.

Status: built. Run the v37 and v39 migrations on a database before using it there.
The app has no comment, share or save buttons (removed by choice, December 2026);
their tables and API below still exist but nothing in the app calls them.
Schema: `database/migrations/schema_v37_social_shorts.sql`.

## Data model

```mermaid
erDiagram
  agents |o--o{ social_media_posts : posts
  districts |o--o{ social_media_posts : "filters by"
  cities |o--o{ social_media_posts : "filters by"
  areas |o--o{ social_media_posts : "filters by"
  social_media_posts ||--|| social_post_stats : counters
  social_media_posts ||--o{ social_post_media : has
  social_media_posts ||--o{ social_post_views : "seen by"
  social_media_posts ||--o{ social_post_likes : has
  social_media_posts ||--o{ social_post_bookmarks : has
  social_media_posts ||--o{ social_post_comments : has
  social_media_posts ||--o{ social_post_shares : has
  social_media_posts ||--o{ social_post_reports : has
  social_post_comments |o--o{ social_post_comments : "replied to by"
```

Views, likes, bookmarks, comments, shares and reports also reference `users`.

| Decision | Reason |
|---|---|
| One post table for both kinds of short | One feed and one set of likes and comments. A CHECK constraint makes a listing short carry a listing and a new promotion carry none. |
| `listing_type` is property / project / product / service; `category` is the feed tab | The first says which table to join. The second is `sale`, `rent`, `service` or `product`, and is indexed. |
| Listing title and price are read live | A changed price shows at once. Sold, expired, unpublished and deleted listings drop out of the feed. |
| `category`, `district_id`, `city_id`, `area_id` are copied to the post | The feed can filter from its own index. Each listing service's `update()` calls `SocialPostRepository::syncListing()` to keep them current. |
| A new short is `pending` until a Super Admin approves it | `published_at` is set on approval, so it enters the feed as new. Hiding and showing again needs no new approval. Changing an approved short's video, text, category, price or location makes it `pending` again, as does saving a `rejected` one. It keeps its first `published_at`, so it returns to its old place in the feed. |
| `agent_id` is NULL for a short a Super Admin posts | It belongs to Red House, not a partner: the app shows the company logo and number (`client/src/config/site.js`). It can promote any public listing and is live at once, with no approval step. |
| A replaced video keeps the post | Same link, views and likes; the old files are deleted. Approving sends the `videoUrl` the admin's list showed, and is refused (409) if the partner has replaced it since. |
| Generated `is_live` column | One indexed test replaces four conditions. |
| Counters in `social_post_stats` | With counters on the post row, 6 of 8 concurrent clients liking the same short hit a deadlock. With this table none did. |
| Media stores a path, not a listing image id | Saving a listing deletes and re-inserts its image rows, so ids change. |
| `reviewed_by` references `users` | Super Admins are `users` with `role_id = 1`. |

## Categories and location

| Value | English | Tamil | Listings that land here |
|---|---|---|---|
| `sale` | House / Land for Sale | வீடு நிலம் விற்பனை | Projects, and properties not listed under `rent` |
| `rent` | House / Building for Rent | வீடு கட்டிடம் வாடகைக்கு | Rent and PG properties, and wanted properties to rent or lease |
| `service` | Real Estate Services & Construction | ரியல் எஸ்டேட் சேவைகள் மற்றும் கட்டுமான பணிகள் | Services |
| `product` | Products for Sale | பொருட்கள் விற்பனை | Products |

Labels are in `client/src/lib/shorts.js`. Location is District (மாவட்டம்), City
(சிட்டி), then Area (ஏரியா). Area is optional. An area name not yet in the
master list is added to it, as the listing forms do. The feed can filter by
`area` (id), or by `locality` (name) with `city` when the picker has no id.

## Feed query

One query returns everything a slide needs. Never fetch details per slide: live
caps concurrent database connections.

The query is built in `SocialPostRepository::select()` and `feed()`. In outline:

```sql
SELECT STRAIGHT_JOIN ...
FROM social_media_posts p
LEFT JOIN agents a FORCE INDEX (PRIMARY) ON a.id = p.agent_id AND <partner is active>
LEFT JOIN users u ...
JOIN social_post_media m ..., social_post_stats s ...
LEFT JOIN properties / projects / products / services ON <matching type and id, publicly visible>
LEFT JOIN districts, cities, areas
WHERE p.is_live = 1 AND p.published_at <= NOW()
  AND (p.creation_type = 'new_promotion' OR <a listing matched>)
  AND (p.agent_id IS NULL OR <an active partner matched>)
  -- optional filters go here
ORDER BY p.published_at DESC, p.id DESC
LIMIT 11;
```

Two hints keep it fast. Don't remove either:

- `STRAIGHT_JOIN` reads the post index first, so MariaDB stops after one page
  instead of sorting every match.
- `FORCE INDEX` on every joined table. Without it, MariaDB scans a small table
  (such as `agents` with a few partners) into a join buffer. That loses the
  order and sorts every short: 2 seconds instead of 3 ms with 50,000 shorts.

Optional filters. Send only the narrowest location (area, city or
district). It can be combined with a category.

```sql
AND p.category = :category
AND p.city_id = :city
AND p.area_id = :area
AND p.district_id = :district
-- next page: the last row's published_at and id. Never use OFFSET.
AND (p.published_at < :t1 OR (p.published_at = :t2 AND p.id < :id))
-- unseen first; when this runs out, repeat the feed without it
AND NOT EXISTS (SELECT 1 FROM social_post_views v WHERE v.viewer_key = :viewer AND v.post_id = p.id)
```

PDO runs with native prepares here, so a named placeholder can't be reused
(hence `:t1` and `:t2`).

### Measured

MariaDB 10.4 on a development PC, with 50,000 shorts, 503,000 views and 2
partners. Median of 15 runs, signed in, 11 rows a page, timed from PHP.

| Query | Time |
|---|---|
| Latest | 2.9 ms |
| Page deep in the feed | 2.7 ms |
| Category | 2.3 ms |
| District / city / area | 2.8 / 1.9 / 1.9 ms |
| City or district with a category | 2.5–2.8 ms |
| Unseen, viewer has seen the newest 3,000 | 19 ms |
| Already seen | 4.8 ms |

Only the unseen filter grows with use. If it gets slow, limit it to shorts from
the last 60 days.

## Other reads

`liked` and `saved` are primary-key lookups inside the feed query.

```sql
-- Top-level comments, newest first
SELECT c.id, c.comment_text, c.replies_count, c.created_at, u.name, u.avatar
FROM social_post_comments c JOIN users u ON u.id = c.user_id
WHERE c.post_id = :p AND c.parent_comment_id IS NULL AND c.status = 'active' AND c.id < :cursor
ORDER BY c.id DESC LIMIT 20;
```

## Writes

Each runs inside `Database::transaction()`.

- **Post:** insert the post, its `social_post_stats` row and its media together. The feed hides a post missing either.
- **Like / bookmark:** `INSERT IGNORE`, then add 1 to the counter only if a row was inserted. Unlike: `DELETE`, then subtract 1 only if a row was deleted. Double taps can't skew the count.
- **Reply:** `SELECT ... FOR UPDATE` the parent comment first. Check that it belongs to the same post and is top-level, then insert and raise `replies_count`.
- **View:** count it after about 2 seconds of play.

```sql
INSERT INTO social_post_views (viewer_key, post_id, user_id, watch_ms, completed)
VALUES (:viewer, :post, :user, :ms, :done)
ON DUPLICATE KEY UPDATE watch_ms = GREATEST(watch_ms, VALUES(watch_ms)),
  completed = GREATEST(completed, VALUES(completed)), last_viewed_at = NOW();
-- rowCount() = 1 means a new viewer: add 1 to views_count. 2 or 0 means a repeat.
```

## API

| Endpoint | Access | Notes |
|---|---|---|
| `GET /api/shorts?category&district&city&area&locality&viewer&cursor` | Public | 10 shorts, plus `liked` / `saved` when signed in. With `agent={id}`: that partner's shorts, 30 a page, newest first, and `totals` on the first page |
| `GET /api/shorts/saved` | Signed in | Newest save first |
| `GET /api/shorts/{publicId}` | Public | Opens a shared link; same visibility rules as the feed |
| `POST /api/shorts/views` | Public | Batch of views; send every few slides and when leaving |
| `POST` / `DELETE /api/shorts/{publicId}/like`, `/bookmark` | Signed in | |
| `GET /api/shorts/{publicId}/likes` | Signed in | Who liked it: name and photo |
| `GET /api/shorts/{publicId}/comments` | Public | |
| `POST /api/shorts/{publicId}/comments` | Signed in | Rejected when `comments_enabled = 0` |
| `DELETE /api/shorts/comments/{id}` | Signed in | |
| `POST /api/shorts/{publicId}/share` | Public | |
| `POST /api/shorts/{publicId}/report` | Signed in | Once per user |
| `POST /api/uploads/short-form` | Partner, Super Admin | Signed form for uploading straight to S3, or `form: null` when S3 is not set up |
| `POST /api/uploads/short-video`, `/short-thumbnail` | Partner, Super Admin | Used without S3. Returns the URL |
| `GET` / `POST /api/agent/shorts`, `PUT` / `DELETE /api/agent/shorts/{publicId}` | Partner | Own shorts only; the first page also has `totals` (shorts, views, likes) |
| `GET /api/admin/shorts`, `/api/admin/shorts/reports` | Super Admin | |
| `POST /api/admin/shorts` | Super Admin | Posts as Red House; same body as the partner route |
| `PUT /api/admin/shorts/{publicId}` | Super Admin | Edits a Red House short; live at once |
| `GET /api/admin/shorts/listings` | Super Admin | Public listings to choose from |
| `PUT /api/admin/shorts/{publicId}/status` | Super Admin | `published` approves or restores, `rejected` refuses a waiting short, `removed` takes a live one down. The last two need a `note`, stored as `review_note` and sent to the partner on WhatsApp, as approval is |
| `PUT /api/admin/shorts/reports/{id}/dismiss` | Super Admin | |

Views are batched because the rate limiter writes one file per URL per IP per
minute; a URL per short would create a file for every slide watched.

## Posting a short

1. The partner picks one of their active listings, or "New promotion".
2. The browser compresses the video (`client/src/lib/compressVideo.js`), captures a cover image, and uploads both with a progress bar.
3. For a listing, category and location come from the listing. For a new promotion, the partner picks them and adds a title and optional price.
4. The partner can add a caption, then publishes.
5. The server checks that the partner has an active `agents` row and owns the listing and both files. Uploads are checked for type and size.

Compression makes an MP4 of up to 720x1280 at 30 fps and about 2 Mbps. If that
is still over 20 MB, it retries at 540x960 and 1 Mbps. The Red House
watermark is drawn into the top right of every frame, so a browser that can't
encode video can't post. `uploads/shorts/*.mp4` is refused outside a video player
(`.htaccess`), which deters downloading but can't prevent it. Location and other
metadata are stripped. Limits: 60 seconds and 20 MB. Confirm live's PHP upload
limits before launch.

New promotions have no listing to enquire on, and `enquiries` accepts only
properties and projects. Shorts show Call / WhatsApp buttons with the
partner's account number instead.

## Playback

- Keep three players mounted: previous, current and next. Others show only the cover.
- Autoplay muted with `playsInline`, and pause when off screen (IntersectionObserver).
- Use `preload="auto"` for the next video and `metadata` or nothing for the rest.
- Request the next page when three slides remain.
- Serve videos as static files, never through PHP. Uploaded names are unique, so cache them for a year. Check that live answers byte-range requests, which iPhones need.
- With S3 set up (`docs/shorts-storage.md`), new videos and covers are uploaded from the browser to S3 and played through CloudFront. Older shorts keep playing from this server.

## Upkeep

- Daily: delete guest views older than 90 days, in batches: `DELETE FROM social_post_views WHERE user_id IS NULL AND last_viewed_at < NOW() - INTERVAL 90 DAY LIMIT 5000`. The totals in `social_post_stats` stay.
- Delete the video and cover files when a short is permanently deleted.
