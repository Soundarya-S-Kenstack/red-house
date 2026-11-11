# Cholan Properties — Backend (Core PHP + MySQL)

Implements the core of `cholan_server_requirements.md` as a working system:
real MySQL schema, JWT auth, and REST APIs wired into the React frontend —
rather than empty scaffolding for every module described in that doc.

## Stack

- Core PHP 8.2+ (no framework), hand-rolled MVC / Repository / Service layers
- MySQL / MariaDB 8+
- JWT (hand-rolled HS256) access tokens + httpOnly-cookie refresh tokens

## Local setup (XAMPP)

1. This project lives at `c:\xampp\htdocs\cholanproperties`, so Apache serves it directly.
2. Database: `.env` points at `127.0.0.1:3306` (XAMPP's own MariaDB, the
   standard port). Adjust `.env` if your environment differs.
3. Create schema:
   ```
   mysql -u root -P 3306 < database/migrations/schema.sql
   mysql -u root -P 3306 < database/migrations/schema_v2.sql
   mysql -u root -P 3306 cholan_properties < database/migrations/schema_v3.sql  # RBAC + admin moderation
   ```
4. Seed data:
   ```
   php database/seeders/seed.php     # districts/cities/areas, amenities, property types, agents, properties, projects
   php database/seeders/seed_v2.php  # product/service categories + demo products/services
   php database/seeders/seed_v3.php  # permissions + role→permission grants (RBAC)
   ```
5. Visit `http://localhost/cholanproperties/server/public/api/master/districts`
   to confirm it's serving.

Seeded super admin: `admin@cholanproperties.in` / `ChangeMe@123` (change it).
Seeded agents all use password `Agent@123`.

## Folder structure

```
app/
  Controllers/   thin HTTP layer — validate input, call a Service, return data
  Services/      business logic (AuthService, PropertyService, ProjectService, ProductService, ServiceListingService, OtpService, EnquiryService, AdminService)
  Repositories/  one per table/aggregate, all SQL lives here (PDO, prepared statements)
  Middleware/    Cors, RateLimit, Auth (JWT required/optional/role), Permission (RBAC permission checks)
  Validators/    tiny rule-based Validator (required|email|numeric|min|max|phone|in)
  Helpers/       Jwt (HS256), Str (uuid/slug/random token)
  Core/          Env, Database (PDO singleton), Router, Request, Response, Logger, ApiException
routes/api.php   all route -> controller wiring
public/          web root (index.php front controller, uploads/)
database/
  migrations/schema.sql, schema_v2.sql, schema_v3.sql (RBAC + admin moderation)
  seeders/seed.php, seed_v2.php, seed_v3.php (permissions + grants)
storage/logs/    error/api/auth logs (daily files)
```

## What's implemented

- **Auth**: register, email+password login, phone+OTP login, forgot/reset
  password (token-based), mobile number (re-)verification, refresh-token
  rotation via httpOnly cookie, logout / logout-all-devices, `/auth/me`.
  (OTPs and reset tokens are logged to `storage/logs/auth-*.log`; also
  returned in the response when `APP_DEBUG=true` since no SMS/email gateway
  is wired up.)
- **Agents**: directory + public profile, Agent Registration (`POST
  /api/agents/register` upgrades a user's role to `agent` and re-issues
  tokens so it takes effect immediately), own-profile view/edit
  (`/api/agents/me`).
- **Master Location**: all 38 Tamil Nadu districts, a headquarters city per
  district, and real localities for the 10 major cities — District → City →
  Area cascading endpoints. Plus self-referencing category trees for
  Products and Services (`/api/master/product-categories`,
  `/api/master/service-categories`).
- **Properties / Projects / Products / Services**: server-side filter +
  sort, detail-by-slug with view counting, and full Create → Update →
  Delete for all four (ownership-checked — ordinary users can only edit/
  delete their own listings; edits send Sell/Rent/Project/Product/Service
  listings back to "pending" for re-approval). `GET /api/my-listings`
  aggregates all four kinds for the dashboard's unified listing-management
  screen.
- **Posting flows**, matching the requirements doc's flow diagrams
  field-for-field:
  - **Property** (Sell / Rent / Wanted) — see `client/src/components/postproperty/`.
  - **Product** — Category/Subcategory → Product Details → Images →
    Features → Pricing → Review → Publish (`pending`).
  - **Service** — Category/Subcategory → Business Details → Location →
    Description → Images → Features → Pricing Plans → Review → Publish
    (`pending`).
- **Uploads**: image + video upload with mime/size validation, stored under
  `public/uploads/`.
- **Enquiries / Leads**: `POST /api/enquiries` (optional-auth; guests can
  enquire) records a lead against a property/project and notifies the listing
  owner; `GET /api/enquiries/mine` is the agent Leads screen; `PUT
  /api/enquiries/{id}/status` advances new → contacted → closed.
- **Notifications**: per-user feed — list (`?unread=1`), `unread-count` badge,
  mark-one / mark-all read, delete. Auto-generated on new enquiries and on
  admin approve/reject decisions.
- **Saved Searches**: save a named filter set and re-apply it later
  (`GET/POST/DELETE /api/saved-searches`).
- **RBAC (Roles & Permissions)**: a `permissions` catalogue + `role_permissions`
  grants (see `seed_v3.php`). `AuthService` embeds the role's permission slugs
  in `/auth/me` and login responses so the frontend can gate admin UI;
  `PermissionMiddleware::can('...')` gates routes server-side.
- **Super Admin panel API** (all gated by fine-grained permissions):
  - `GET /api/admin/dashboard` — platform counters (users, agents, listings by
    status, pending approvals, enquiries).
  - `GET /api/admin/listings?kind=&status=` — unified moderation queue across
    property/project/product/service.
  - Approve / reject (with reason) / feature / delete any listing —
    `POST /api/admin/listings/{kind}/{id}/{approve|reject|feature}`,
    `DELETE /api/admin/listings/{kind}/{id}`. Decisions notify the owner and
    write to `audit_logs`.
  - Users: `GET /api/admin/users`, `PUT /api/admin/users/{id}/status`
    (activate/suspend; super admins protected).
  - Agents: `GET /api/admin/agents`, `PUT /api/admin/agents/{id}/flags`
    (verify/suspend).
  - `GET /api/admin/audit-logs`, `GET /api/admin/permissions`.
  - Master-data management (`master.manage`): create/delete districts, cities,
    areas; CRUD amenities; add/remove property types, project types, facing,
    area units; add/remove product & service categories —
    `/api/admin/master/*`.
- Security basics: prepared statements everywhere, bcrypt password hashing,
  CORS allow-list, per-IP rate limiting, input validation, soft deletes,
  role- and permission-based access control, admin audit trail.

## Known follow-ups (not built — full spec is ~50 tables / admin panel / 300 "pages")

- **Frontend**: Favorites/Compare stay in `localStorage` (guest-friendly);
  the backend `wishlist`/`compare` endpoints exist but aren't wired to those
  pages yet.
- **Admin dashboard**: the full API is now built (approve/reject/feature/
  delete listings, manage users/agents, manage master data, dashboard stats,
  audit log, RBAC) and tested — but there are **no admin React screens yet**.
  The frontend currently ships only the agent-facing side (My Listings, Agent
  Profile). Wiring an admin panel UI to these endpoints is the natural next
  step; login/`/auth/me` already return the user's `permissions` array to
  gate it.
- **"Update Listing" UI** is a lightweight quick-edit (title/price/
  description) via `QuickEditModal`, not the full multi-step wizard
  pre-filled — reopening the full wizard-with-prefill is a natural next
  step if deeper edits (location, amenities, images) are needed often.
- **Image pipeline**: no GD/Imagick in this PHP build, so the server stores
  uploads as-is; the frontend does a browser-side canvas resize/compress
  before upload as a stand-in, but there's no server-side thumbnailing or
  WebP conversion.
- Not built: subscriptions/payments, reviews/ratings, SEO/redirects, reports,
  banners/ads, cron/background jobs, Redis cache (a filesystem rate-limiter is
  used instead), and full-text search autocomplete. (Notifications, enquiries/
  leads, saved-search, and the admin/RBAC layer are now implemented — see
  above.)
