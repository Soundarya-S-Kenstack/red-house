# Cholan Properties - Complete Backend Architecture & Database Documentation

Create a complete technical documentation for developing the backend of the Cholan Properties platform.

The ReactJS frontend is already completed. This document should focus ONLY on the backend, database, APIs, architecture, security, performance, deployment, and development standards.

The documentation should be detailed enough that multiple backend developers can independently build the entire system.

Do NOT skip any module.

> **Revision note:** The posting-flow sections below (Property, Project, Product, Service, and Master Location) have been corrected for consistency. Sell/Rent/Wanted now carry matching fields, the Wanted branch no longer nests "Buy" under "Rent/Lease" or repeats a step, and the Project flow now includes Location and Review steps to match the other flows. See inline notes marked **[FIXED]**.

----------------------------------------
PROJECT STACK
----------------------------------------

Frontend
- ReactJS
- Tailwind CSS

Backend
- Core PHP 8.3+
- OOP Architecture
- MVC Pattern
- REST API

Database
- MySQL 8+

Server
- Apache / Nginx

Authentication
- JWT
- Refresh Tokens

----------------------------------------
SYSTEM ARCHITECTURE
----------------------------------------

Design the backend using proper enterprise architecture.

Include

- MVC Architecture
- Repository Pattern
- Service Layer
- Dependency Injection
- Validation Layer
- Middleware
- Authentication Layer
- Authorization Layer
- API Layer
- Database Layer
- File Storage Layer
- Logging Layer
- Cache Layer

Explain every layer.

Draw architecture diagrams.

----------------------------------------
PROJECT DIRECTORY STRUCTURE
----------------------------------------

Generate the complete folder structure.

Example

```
app/
  Controllers/
  Models/
  Repositories/
  Services/
  Middleware/
  Helpers/
  Traits/
  Requests/
  Validators/
  Responses/
Config/
Storage/
  Uploads/
  Logs/
  Cache/
Public/
Routes/
Database/
  Migration/
  Seeder/
Vendor/
```

Explain every folder.

----------------------------------------
DATABASE DESIGN
----------------------------------------

Generate a complete relational database.

Include

Users, Roles, Permissions, Agents, Properties, Projects, Property Images, Property Videos, Amenities, Property Amenities, Property Features, Property Facing, Locations, States, Districts, Cities, Areas, Products, Product Categories, Product Images, Product Features, Services, Service Categories, Service Features, Pricing Plans, Project Types, Project Images, Nearby Places, Wishlist, Compare, Saved Search, Notifications, OTP, Login History, Sessions, Settings, Activity Logs, Audit Logs, API Logs, Search Logs.

Every table should contain

- Primary Keys
- Foreign Keys
- Indexes
- Constraints
- Unique Keys
- Soft Delete
- Created At
- Updated At
- Deleted At
- Audit Columns

Explain relationships.

Generate ER Diagram.

----------------------------------------
PROPERTY POSTING FLOW (CORRECTED)
----------------------------------------

**[FIXED]** Rent now includes the same location/media steps as Sell (a rental
listing needs a location and photos too, so it should not skip them).
**[FIXED]** Wanted no longer nests "Buy" as a parent of "Rent/Lease" and no
longer repeats "Residential/Commercial" twice — Buy and Rent/Lease are now
parallel options under Wanted, each feeding into a single
Residential/Commercial step.

```
Property Posting
    │
    ▼
[ Sell | Rent | Wanted ]

═══════════════════════════════════════
IF SELL
═══════════════════════════════════════
Residential / Commercial
    │
Property Type
    │
Location (District → City → Area)
    │
Address
    │
Area (sq.ft / sq.m)
    │
Price
    │
Property Details
    │
Amenities
    │
Images
    │
Video
    │
Review
    │
Publish

═══════════════════════════════════════
IF RENT
═══════════════════════════════════════
Residential / Commercial
    │
Property Type
    │
Location (District → City → Area)
    │
Address
    │
Area (sq.ft / sq.m)
    │
Rent / Lease
    │
    ├── Rent  → Monthly Rent, Security Deposit
    └── Lease → Lease Deposit
    │
Tenant Type
    │
Maintenance
    │
Amenities
    │
Images
    │
Video
    │
Review
    │
Publish

═══════════════════════════════════════
IF WANTED
═══════════════════════════════════════
[ Buy | Rent / Lease ]
    │
Residential / Commercial
    │
Preferred Location
    │
Budget
    │
Facing
    │
Description
    │
Publish
```

### Step-by-step field notes

| Step | Applies to | Notes |
|---|---|---|
| Residential / Commercial | Sell, Rent, Wanted | Top-level classification; drives which Property Type list loads next |
| Property Type | Sell, Rent | e.g. Apartment, Villa, Plot, Office, Shop, Warehouse — filtered by Residential/Commercial |
| Location | Sell, Rent | Uses Master Location API (District → City → Area), see below |
| Address | Sell, Rent | Free-text street address, pincode |
| Area | Sell, Rent | Numeric value + unit (sq.ft, sq.m, cents, acres — from Area Unit Management) |
| Price | Sell | Numeric, plus negotiable flag |
| Rent / Lease | Rent | Branches into Rent (Monthly Rent + Security Deposit) or Lease (Lease Deposit) |
| Tenant Type | Rent | Family, Bachelor, Company, Any |
| Maintenance | Rent | Included / Excluded, monthly maintenance amount |
| Property Details | Sell | Bedrooms, bathrooms, floor, age of property, furnishing status |
| Amenities | Sell, Rent | Multi-select from master Amenities table |
| Images | Sell, Rent | Min/max count enforced, compressed + thumbnailed on upload |
| Video | Sell, Rent | Optional; single upload or YouTube link |
| Preferred Location | Wanted | Free-text or multi-select of District/City/Area |
| Budget | Wanted | Min/Max range |
| Facing | Wanted | From Property Facing master table |
| Description | Wanted | Free-text requirement description |
| Review | Sell, Rent, Product, Service | Summary screen before submission; no review step for Wanted (lightweight lead-style post) |
| Publish | All | Creates record with status = Pending Approval (Sell/Rent) or Active (Wanted, no approval needed) |

----------------------------------------
PROJECT POSTING FLOW (CORRECTED)
----------------------------------------

**[FIXED]** Added **Location** (a project the same as a property needs a
District/City/Area) and a **Review** step before Publish, matching the
checkpoint every other posting flow has.

```
Layout
    │
Project Details
    │
Location (District → City → Area)
    │
Pricing
    │
Available Sites
    │
Amenities
    │
Gallery
    │
Review
    │
Publish
```

### Step-by-step field notes

| Step | Notes |
|---|---|
| Layout | Project layout type / master plan upload (image or PDF) |
| Project Details | Project name, developer/builder name, project type (from Project Types master table), total land area, RERA number |
| Location | District → City → Area via Master Location API |
| Pricing | Starting price, price per sq.ft, payment plan options |
| Available Sites | Number of units/plots, unit sizes, availability status per unit |
| Amenities | Multi-select from master Amenities table |
| Gallery | Images (Project Images table) and optional video |
| Review | Summary screen before submission |
| Publish | Creates record with status = Pending Approval |

----------------------------------------
PRODUCT POSTING FLOW
----------------------------------------

No changes required — flow was already internally consistent.

```
Category
    │
Subcategory
    │
Product Details
    │
Images
    │
Features
    │
Pricing
    │
Review
    │
Publish
```

### Step-by-step field notes

| Step | Notes |
|---|---|
| Category / Subcategory | From Product Categories master table (self-referencing parent_id for subcategories) |
| Product Details | Name, brand, description, condition (New/Used) |
| Images | Product Images table, min/max enforced |
| Features | Key-value spec list, stored in Product Features table |
| Pricing | Price, discount price, unit (per piece, per box, etc.) |
| Review | Summary screen before submission |
| Publish | Creates record with status = Pending Approval |

----------------------------------------
SERVICE POSTING FLOW
----------------------------------------

No changes required — flow was already internally consistent.

```
Category
    │
Subcategory
    │
Business Details
    │
Location
    │
Description
    │
Images
    │
Features
    │
Pricing Plans
    │
Review
    │
Publish
```

### Step-by-step field notes

| Step | Notes |
|---|---|
| Category / Subcategory | From Service Categories master table |
| Business Details | Business/agent name, years of experience, contact details |
| Location | District → City → Area via Master Location API |
| Description | Free-text service description |
| Images | Service-related images |
| Features | Key-value list, stored in Service Features table |
| Pricing Plans | One or more plans (name, price, validity, inclusions) from Pricing Plans table |
| Review | Summary screen before submission |
| Publish | Creates record with status = Pending Approval |

----------------------------------------
REST API DESIGN
----------------------------------------

Create REST APIs.

Include

Authentication, Property, Projects, Products, Services, Wishlist, Compare, Enquiries, Notification, Search, Profile, Dashboard, Admin.

For every endpoint generate

- Method
- URL
- Headers
- Authentication
- Request JSON
- Validation
- Response JSON
- HTTP Status
- Error Response

----------------------------------------
JWT AUTHENTICATION
----------------------------------------

Explain

Login, Access Token, Refresh Token, Logout, Blacklist, Token Rotation, Remember Me.

----------------------------------------
OTP MODULE
----------------------------------------

SMS OTP, Email OTP, Rate Limiting, Expiry, Retry.

----------------------------------------
FILE STORAGE
----------------------------------------

Images, Videos, Documents.

Generate folder hierarchy.

Explain compression, thumbnail generation, WebP conversion, lazy loading.

----------------------------------------
CACHE
----------------------------------------

Implement caching.

Use Redis (Preferred). If Redis unavailable, use Filesystem Cache.

Cache: Homepage, Property Details, Projects, Products, Services, Search, Categories, Locations, Settings, Popular Listings, Recent Listings.

Explain cache invalidation.

----------------------------------------
COOKIES
----------------------------------------

Use secure cookies.

HTTP Only, SameSite, Secure, Remember Login, Cookie Expiry, CSRF Protection.

----------------------------------------
SESSION MANAGEMENT
----------------------------------------

Session Rotation, Session Expiry, Multiple Devices, Logout All Devices.

----------------------------------------
SEARCH ENGINE
----------------------------------------

Optimize search using Indexes, Full Text Search, Slug Search, Location Search, Autocomplete, Popular Searches.

----------------------------------------
SECURITY
----------------------------------------

Implement

SQL Injection Protection, Prepared Statements, XSS Prevention, CSRF Protection, Rate Limiting, Password Hashing, Input Validation, Output Encoding, CORS, CSP, Secure Headers, Brute Force Protection, API Throttling, File Upload Validation, Role Based Access, Permission Based Access.

----------------------------------------
ADMIN PANEL
----------------------------------------

Dashboard, Users, Agents, Properties, Projects, Products, Services, Categories, Amenities, Approvals, Enquiries, Settings, Activity Logs, Audit Logs.

----------------------------------------
BEST PRACTICES
----------------------------------------

Use SOLID Principles, PSR Standards, Composer Autoloading, Repository Pattern, Service Pattern, Singleton where applicable, Dependency Injection, Interface Segregation, DRY, KISS, YAGNI, Exception Handling, Custom Exceptions, Response Wrapper, Validation Classes, Environment Variables, Configuration Management.

----------------------------------------
LOGGING
----------------------------------------

Error Logs, API Logs, Authentication Logs, Activity Logs, Database Logs.

----------------------------------------
PERFORMANCE
----------------------------------------

Pagination, Lazy Loading, Image Compression, Database Indexing, Connection Pooling, Caching, Optimized Queries, CDN Ready, Gzip, HTTP/2.

----------------------------------------
DEPLOYMENT
----------------------------------------

Production Deployment Guide, Apache Configuration, Nginx Configuration, SSL, Environment Variables, Backup Strategy, Disaster Recovery.

----------------------------------------
DOCUMENTATION
----------------------------------------

Generate complete API documentation.

Generate sequence diagrams, flowcharts, ER diagrams, backend workflow diagrams.

The documentation should be professional (300+ pages equivalent if exported to PDF), following enterprise software standards with clear explanations, diagrams, database schema, API contracts, backend workflows, coding standards, security practices, scalability considerations, and deployment guidelines.

----------------------------------------
ADDITIONAL SYSTEM REQUIREMENTS
----------------------------------------

### Actors & High-Level Flow

The platform has three actors:

1. **Public User (Visitor)** — browses listings and contacts agents. No
   login-gated dashboard/panel: anyone can search properties, projects,
   products and services, view details, use wishlist/compare, and submit an
   **enquiry** (lead) against a listing. Enquiries are the primary conversion
   and are routed to the listing's owner (agent) and visible to the Super
   Admin. Optional login only enriches the experience (saved searches, the
   enquiry is stamped with their user id); it is not required to enquire.

2. **Agent** — has an admin panel (agent dashboard) where they create and post
   properties/projects/products/services and manage their own listings and
   the leads those listings generate. See **Agent Panel** below.

3. **Super Admin** — manages the whole platform: all listings (approve /
   reject / feature / delete), all users and agents (suspend / verify),
   enquiries, categories and master data, and audit logs. See **Super Admin
   Panel** below.

```
Public User  ──enquiry──▶  Agent (owns listing, works the lead)
     │                          │
     └──────────────────────────┴──▶  Super Admin (moderates listings,
                                        agents, users, enquiries, master data)
```

### User Panels

The system has **two** login-gated panels (Super Admin and Agent). The public
user has no panel — they interact through the public site.

**1. Super Admin Panel**

The Super Admin has complete control over the platform.

Modules: Dashboard, User Management, Agent Management, Property Management, Project Management, Product Management, Service Management, Property Category Management, Project Category Management, Product Category Management, Service Category Management, Amenities Management, Property Facing Management, Area Unit Management, Pricing Unit Management, Settings, Database Backup.

Permissions: Approve/Reject Listings, Feature Listings, Manage Enquiries, Suspend Agents, Verify Agents, Manage Users, Manage Roles, Manage Permissions, Manage Master Data, View Analytics, View Audit Logs, Configure Homepage, Configure Expiry Rules.

**2. Agent Panel**

Each registered agent has their own dashboard.

Modules: Dashboard, Profile, My Properties, My Projects, My Products, My Services, Add Listing, Edit Listing, Delete Listing, Renew Listing, Analytics, Leads, Notifications, Share Listings, Logout.

Agent Permissions: Cannot access other agent data, Cannot approve listings, Cannot modify master tables, Can only manage their own listings.

### Tamil Nadu Master Location API

The application must not store location values manually inside forms.

All location selections should be populated through Master Location APIs.

**Hierarchy**

```
Tamil Nadu
    │
District
    │
City
    │
Area / Locality
```

> **Open decision (not yet resolved):** the React flow below includes a
> "State" selection step, but the master data section only covers Tamil
> Nadu. Keep the State step only if multi-state support is planned later;
> otherwise drop it and start the flow at District, and skip building a
> `/api/master/states` endpoint for now.

**Required Master Data**

The backend should maintain a complete master database containing all official Tamil Nadu administrative locations, including:

- 38 Districts
- All Municipal Corporations
- All Municipalities
- All Town Panchayats
- All Villages (optional, configurable)
- All Major Localities / Areas

This master data should be imported once and managed by the Super Admin.

**API Flow**

Get Districts

```
GET /api/master/districts
```

Returns

```json
[
  { "id": 1, "name": "Chennai" },
  { "id": 2, "name": "Coimbatore" }
]
```

Get Cities

```
GET /api/master/cities/{districtId}
```

Example: `/api/master/cities/12`

Returns

```json
[
  { "id": 101, "name": "Trichy" },
  { "id": 102, "name": "Lalgudi" }
]
```

Get Areas

```
GET /api/master/areas/{cityId}
```

Example: `/api/master/areas/102`

Returns

```json
[
  { "id": 1201, "name": "Thillai Nagar" },
  { "id": 1202, "name": "KK Nagar" }
]
```

**React Flow**

```
State (optional — see open decision above)
    │
    ▼
Load District API
    │
District Selected
    │
    ▼
Load Cities API
    │
City Selected
    │
    ▼
Load Areas API
    │
Area Selected
```

Each dropdown remains disabled until its parent value is selected.