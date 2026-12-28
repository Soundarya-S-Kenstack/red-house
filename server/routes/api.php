<?php

/**
 * @var \App\Core\Router $router
 * Registered from public/index.php after global middleware.
 * Paths are matched AFTER Request::normalizePath strips the /public prefix,
 * so every pattern here begins with /api.
 */

use App\Controllers\AdminController;
use App\Controllers\AdvertisementController;
use App\Controllers\AgentController;
use App\Controllers\AuthController;
use App\Controllers\CompareController;
use App\Controllers\EnquiryController;
use App\Controllers\HeroImageController;
use App\Controllers\LocationController;
use App\Controllers\MasterAdminController;
use App\Controllers\MasterController;
use App\Controllers\MyListingsController;
use App\Controllers\NotificationController;
use App\Controllers\OtpController;
use App\Controllers\PlotController;
use App\Controllers\ProductController;
use App\Controllers\ProjectController;
use App\Controllers\PropertyController;
use App\Controllers\SavedSearchController;
use App\Controllers\SearchLeadController;
use App\Controllers\ServiceController;
use App\Controllers\ShareController;
use App\Controllers\ShortsController;
use App\Controllers\UploadController;
use App\Controllers\WishlistController;
use App\Middleware\AuthMiddleware;
use App\Middleware\PermissionMiddleware;

$auth        = AuthMiddleware::required();
$authOpt     = AuthMiddleware::optional();
$adminOnly   = AuthMiddleware::role('super_admin');
$agentOrUp   = AuthMiddleware::role('super_admin', 'agent');

// ---- Auth ----------------------------------------------------------------
$authCtrl = new AuthController();
$router->post('/api/auth/register',          [$authCtrl, 'register']);
$router->post('/api/auth/login',             [$authCtrl, 'login']);
$router->post('/api/auth/otp/request',       [$authCtrl, 'requestOtp']);
$router->post('/api/auth/otp/verify',        [$authCtrl, 'verifyOtp']);
$router->post('/api/auth/partner-status',    [$authCtrl, 'partnerStatus']);
$router->post('/api/auth/refresh',           [$authCtrl, 'refresh']);
$router->post('/api/auth/logout',            [$authCtrl, 'logout']);
$router->post('/api/auth/logout-all',        [$authCtrl, 'logoutAll'], [$auth]);
$router->get('/api/auth/me',                 [$authCtrl, 'me'], [$auth]);
$router->put('/api/auth/me',                 [$authCtrl, 'updateProfile'], [$auth]);
$router->post('/api/auth/change-password',   [$authCtrl, 'changePassword'], [$auth]);
$router->post('/api/auth/forgot-password',   [$authCtrl, 'forgotPassword']);
$router->post('/api/auth/reset-password',    [$authCtrl, 'resetPassword']);
$router->post('/api/auth/mobile-otp/request',[$authCtrl, 'requestMobileOtp'], [$auth]);
$router->post('/api/auth/mobile-otp/verify', [$authCtrl, 'verifyMobileOtp'], [$auth]);

// Generic OTP endpoints
$otpCtrl = new OtpController();
$router->post('/api/otp/send',   [$otpCtrl, 'send']);
$router->post('/api/otp/verify', [$otpCtrl, 'verify']);

// ---- Agents --------------------------------------------------------------
$agentCtrl = new AgentController();
$router->get('/api/agents',           [$agentCtrl, 'index'], [$authOpt]);
$router->post('/api/agents/directory/unlock', [$agentCtrl, 'unlockDirectory']);
// Registration upgrades the *current* user to channel partner, so it needs a
// logged-in caller: without $auth, $request->userId is null and the agents
// insert fails the fk_agents_user foreign key.
$router->post('/api/agents/register', [$agentCtrl, 'register'], [$auth]);
$router->get('/api/agents/me',        [$agentCtrl, 'me'], [$auth, $agentOrUp]);
$router->put('/api/agents/me',        [$agentCtrl, 'updateMe'], [$auth, $agentOrUp]);
$router->post('/api/agents/me/avatar',            [$agentCtrl, 'avatar'], [$auth, $agentOrUp]);
$router->post('/api/agents/me/documents/{key}',   [$agentCtrl, 'uploadDocument'], [$auth, $agentOrUp]);
// Account closure is a two-step flow: request an OTP to the registered phone,
// then send it back with the DELETE to confirm.
$router->post('/api/agents/me/delete-otp',        [$agentCtrl, 'requestDeleteOtp'], [$auth, $agentOrUp]);
$router->delete('/api/agents/me',                 [$agentCtrl, 'deleteMe'], [$auth, $agentOrUp]);
$router->get('/api/agents/{id}',      [$agentCtrl, 'show']);

// ---- Properties ----------------------------------------------------------
$propCtrl = new PropertyController();
$router->get('/api/properties',           [$propCtrl, 'index']);
// Detail routes take an optional token: owners and Super Admins may open
// listings that aren't active (see App\Core\ListingVisibility).
$router->get('/api/properties/{slug}',    [$propCtrl, 'show'], [$authOpt]);
$router->post('/api/properties',          [$propCtrl, 'store'],   [$auth]);
$router->put('/api/properties/{id}',      [$propCtrl, 'update'],  [$auth]);
$router->delete('/api/properties/{id}',   [$propCtrl, 'destroy'], [$auth]);

// ---- Projects ------------------------------------------------------------
$projCtrl = new ProjectController();
$router->get('/api/projects',           [$projCtrl, 'index']);
$router->get('/api/projects/{slug}',    [$projCtrl, 'show'], [$authOpt]);
$router->post('/api/projects',          [$projCtrl, 'store'],   [$auth]);
$router->put('/api/projects/{id}',      [$projCtrl, 'update'],  [$auth]);
$router->delete('/api/projects/{id}',   [$projCtrl, 'destroy'], [$auth]);

// ---- Project Plots -------------------------------------------------------
$plotCtrl = new PlotController();
$router->get('/api/projects/{slug}/plots',        [$plotCtrl, 'indexBySlug']);
$router->post('/api/projects/{id}/plots',         [$plotCtrl, 'store'],     [$auth]);
$router->put('/api/plots/{id}',                   [$plotCtrl, 'update'],    [$auth]);
$router->put('/api/plots/{id}/status',            [$plotCtrl, 'setStatus'], [$auth]);
$router->delete('/api/plots/{id}',                [$plotCtrl, 'destroy'],   [$auth]);

// ---- Products ------------------------------------------------------------
$prodCtrl = new ProductController();
$router->get('/api/products',           [$prodCtrl, 'index']);
$router->get('/api/products/{slug}',    [$prodCtrl, 'show'], [$authOpt]);
$router->post('/api/products',          [$prodCtrl, 'store'],   [$auth]);
$router->put('/api/products/{id}',      [$prodCtrl, 'update'],  [$auth]);
$router->delete('/api/products/{id}',   [$prodCtrl, 'destroy'], [$auth]);

// ---- Services ------------------------------------------------------------
$svcCtrl = new ServiceController();
$router->get('/api/services',           [$svcCtrl, 'index']);
$router->get('/api/services/{slug}',    [$svcCtrl, 'show'], [$authOpt]);
$router->post('/api/services',          [$svcCtrl, 'store'],   [$auth]);
$router->put('/api/services/{id}',      [$svcCtrl, 'update'],  [$auth]);
$router->delete('/api/services/{id}',   [$svcCtrl, 'destroy'], [$auth]);

// ---- My Listings ---------------------------------------------------------
$myCtrl = new MyListingsController();
$router->get('/api/my-listings', [$myCtrl, 'index'], [$auth]);

// ---- Master Data (public) ------------------------------------------------
$masterCtrl = new MasterController();
$router->get('/api/master/districts',                  [$masterCtrl, 'districts']);
$router->get('/api/master/cities/{districtId}',        [$masterCtrl, 'cities']);
$router->get('/api/master/areas/{cityId}',             [$masterCtrl, 'areas']);
$router->get('/api/master/amenities',                  [$masterCtrl, 'amenities']);
$router->get('/api/master/property-types',             [$masterCtrl, 'propertyTypes']);
$router->get('/api/master/project-types',              [$masterCtrl, 'projectTypes']);
$router->get('/api/master/project-categories',         [$masterCtrl, 'projectCategories']);
$router->get('/api/master/property-facing',            [$masterCtrl, 'propertyFacing']);
$router->get('/api/master/area-units',                 [$masterCtrl, 'areaUnits']);
$router->get('/api/master/price-units',                [$masterCtrl, 'priceUnits']);
$router->get('/api/master/product-units',               [$masterCtrl, 'productUnits']);
$router->get('/api/master/product-categories',         [$masterCtrl, 'productCategories']);
$router->get('/api/master/service-categories',         [$masterCtrl, 'serviceCategories']);

// ---- Master Data (Super Admin management) --------------------------------
$masterAdminCtrl = new MasterAdminController();
$masterManage = PermissionMiddleware::can('master.manage');
$router->get('/api/admin/master/districts',                      [$masterAdminCtrl, 'districts'],                 [$auth, $masterManage]);
$router->put('/api/admin/master/districts/{id}/toggle-visibility',[$masterAdminCtrl, 'toggleDistrictVisibility'], [$auth, $masterManage]);
$router->post('/api/admin/master/districts',                     [$masterAdminCtrl, 'createDistrict'],            [$auth, $masterManage]);
$router->post('/api/admin/master/cities',                        [$masterAdminCtrl, 'createCity'],                [$auth, $masterManage]);
$router->post('/api/admin/master/areas',                         [$masterAdminCtrl, 'createArea'],                [$auth, $masterManage]);
$router->put('/api/admin/master/location/{table}/{id}',          [$masterAdminCtrl, 'updateLocation'],            [$auth, $masterManage]);
$router->delete('/api/admin/master/location/{table}/{id}',       [$masterAdminCtrl, 'deleteLocation'],            [$auth, $masterManage]);

$router->post('/api/admin/master/amenities',       [$masterAdminCtrl, 'createAmenity'], [$auth, $masterManage]);
$router->put('/api/admin/master/amenities/{id}',   [$masterAdminCtrl, 'updateAmenity'], [$auth, $masterManage]);
$router->delete('/api/admin/master/amenities/{id}',[$masterAdminCtrl, 'deleteAmenity'], [$auth, $masterManage]);

$router->post('/api/admin/master/lookup/{table}',      [$masterAdminCtrl, 'createLookup'], [$auth, $masterManage]);
$router->put('/api/admin/master/lookup/{table}/{id}',  [$masterAdminCtrl, 'updateLookup'], [$auth, $masterManage]);
$router->delete('/api/admin/master/lookup/{table}/{id}',[$masterAdminCtrl, 'deleteLookup'], [$auth, $masterManage]);

$router->post('/api/admin/master/categories/{type}',      [$masterAdminCtrl, 'createCategory'], [$auth, $masterManage]);
$router->put('/api/admin/master/categories/{type}/{id}',  [$masterAdminCtrl, 'updateCategory'],  [$auth, $masterManage]);
$router->delete('/api/admin/master/categories/{type}/{id}',[$masterAdminCtrl, 'deleteCategory'], [$auth, $masterManage]);

$router->post('/api/admin/master/property-types',      [$masterAdminCtrl, 'createPropertyType'], [$auth, $masterManage]);
$router->put('/api/admin/master/property-types/{id}',  [$masterAdminCtrl, 'updatePropertyType'], [$auth, $masterManage]);
$router->delete('/api/admin/master/property-types/{id}',[$masterAdminCtrl, 'deletePropertyType'], [$auth, $masterManage]);

$router->put('/api/admin/master/price-units/{id}', [$masterAdminCtrl, 'updatePriceUnit'], [$auth, $masterManage]);

// ---- Location ------------------------------------------------------------
$locCtrl = new LocationController();
$router->get('/api/states',            [$locCtrl, 'states']);
$router->get('/api/location-search',   [$locCtrl, 'search']);
$router->get('/api/districts',         [$locCtrl, 'districts']);
$router->get('/api/cities',            [$locCtrl, 'cities']);
$router->get('/api/localities/{cityId}', [$locCtrl, 'localities']);

// ---- Enquiries -----------------------------------------------------------
$enqCtrl = new EnquiryController();
$router->post('/api/enquiries',              [$enqCtrl, 'store'], [$authOpt]);
$router->get('/api/enquiries/mine',          [$enqCtrl, 'mine'],  [$auth]);
$router->put('/api/enquiries/{id}/status',   [$enqCtrl, 'updateStatus'], [$auth]);

// ---- Wishlist ------------------------------------------------------------
$wishCtrl = new WishlistController();
$router->get('/api/wishlist',                                    [$wishCtrl, 'index'],   [$auth]);
$router->post('/api/wishlist',                                   [$wishCtrl, 'store'],   [$auth]);
$router->delete('/api/wishlist/{listingType}/{listingId}',       [$wishCtrl, 'destroy'], [$auth]);

// ---- Compare -------------------------------------------------------------
$cmpCtrl = new CompareController();
$router->get('/api/compare',                                     [$cmpCtrl, 'index'],   [$auth]);
$router->post('/api/compare',                                    [$cmpCtrl, 'store'],   [$auth]);
$router->delete('/api/compare/{listingType}/{listingId}',        [$cmpCtrl, 'destroy'], [$auth]);

// ---- Saved Searches ------------------------------------------------------
$ssCtrl = new SavedSearchController();
$router->get('/api/saved-searches',         [$ssCtrl, 'index'],   [$auth]);
$router->post('/api/saved-searches',        [$ssCtrl, 'store'],   [$auth]);
$router->delete('/api/saved-searches/{id}', [$ssCtrl, 'destroy'], [$auth]);

// ---- Search Leads --------------------------------------------------------
$slCtrl = new SearchLeadController();
$router->post('/api/search-leads',       [$slCtrl, 'store'], [$authOpt]);
$router->get('/api/admin/search-leads',  [$slCtrl, 'adminIndex'], [$auth, $adminOnly]);

// Send a listing (photos + details) to the signed-in user's own WhatsApp, to
// forward from there — WhatsApp Desktop drops text from browser shares.
$shareCtrl = new ShareController();
$router->post('/api/share/whatsapp/me',  [$shareCtrl, 'whatsappMe'], [$auth]);

// ---- Notifications -------------------------------------------------------
$notifCtrl = new NotificationController();
$router->get('/api/notifications',                 [$notifCtrl, 'index'],       [$auth]);
$router->get('/api/notifications/unread-count',    [$notifCtrl, 'unreadCount'], [$auth]);
$router->put('/api/notifications/read-all',        [$notifCtrl, 'markAllRead'], [$auth]);
$router->put('/api/notifications/{id}/read',       [$notifCtrl, 'markRead'],    [$auth]);
$router->delete('/api/notifications/{id}',         [$notifCtrl, 'destroy'],     [$auth]);

// ---- Uploads -------------------------------------------------------------
$upCtrl = new UploadController();
$router->post('/api/uploads/property-image', [$upCtrl, 'propertyImage'], [$auth]);
$router->post('/api/uploads/project-image',  [$upCtrl, 'projectImage'],  [$auth]);
$router->post('/api/uploads/product-image',  [$upCtrl, 'productImage'],  [$auth]);
$router->post('/api/uploads/service-image',  [$upCtrl, 'serviceImage'],  [$auth]);
$router->post('/api/uploads/property-video', [$upCtrl, 'propertyVideo'], [$auth]);
$router->post('/api/uploads/short-form',      [$upCtrl, 'shortForm'],      [$auth, $agentOrUp]);
$router->post('/api/uploads/short-video',     [$upCtrl, 'shortVideo'],     [$auth, $agentOrUp]);
$router->post('/api/uploads/short-thumbnail', [$upCtrl, 'shortThumbnail'], [$auth, $agentOrUp]);
$router->post('/api/uploads/hero-image',     [$upCtrl, 'heroImage'],     [$auth, $adminOnly]);

$router->post(
    '/api/uploads/advertisement-image',
    [$upCtrl, 'advertisementImage'],
    [$auth, $agentOrUp]
);
// ---- Advertisements (public + agent + admin) ----------------------------
$adCtrl = new AdvertisementController();

// Existing public advertisements (homepage)
$router->get('/api/advertisements', [$adCtrl, 'index']);

// Public advertisements displayed on a Channel Partner profile
$router->get(
    '/api/agents/{id}/advertisements',
    [$adCtrl, 'publicForAgent']
);

// Agent advertisement management
$router->get(
    '/api/agent/advertisements',
    [$adCtrl, 'agentIndex'],
    [$auth, $agentOrUp]
);

$router->post(
    '/api/agent/advertisements',
    [$adCtrl, 'agentStore'],
    [$auth, $agentOrUp]
);

$router->put(
    '/api/agent/advertisements/{id}',
    [$adCtrl, 'agentUpdate'],
    [$auth, $agentOrUp]
);

$router->delete(
    '/api/agent/advertisements/{id}',
    [$adCtrl, 'agentDestroy'],
    [$auth, $agentOrUp]
);

// Existing Super Admin advertisement management
$router->get('/api/admin/advertisements',         [$adCtrl, 'adminIndex'], [$auth, $adminOnly]);
$router->post('/api/admin/advertisements',        [$adCtrl, 'store'],      [$auth, $adminOnly]);
$router->put('/api/admin/advertisements/{id}',    [$adCtrl, 'update'],     [$auth, $adminOnly]);
$router->delete('/api/admin/advertisements/{id}', [$adCtrl, 'destroy'],   [$auth, $adminOnly]);


// ---- Shorts (public feed + partner posting + admin moderation) -------------
// Fixed paths come before /{publicId}: the first match wins.
$shortsCtrl = new ShortsController();
// Guests may watch, but a stale token must 401 so the client refreshes it;
// $authOpt would quietly treat that person as a guest and lose their likes.
$authIfSent = fn ($request) => $request->bearerToken() ? $auth($request) : null;
$router->get('/api/shorts',                             [$shortsCtrl, 'index'],         [$authIfSent]);
$router->get('/api/shorts/saved',                       [$shortsCtrl, 'saved'],         [$auth]);
$router->post('/api/shorts/views',                      [$shortsCtrl, 'views'],         [$authIfSent]);
$router->delete('/api/shorts/comments/{commentId}',     [$shortsCtrl, 'removeComment'], [$auth]);
$router->get('/api/shorts/{publicId}',                  [$shortsCtrl, 'show'],          [$authIfSent]);
// Signed in only: guests see the number of likes, not people's names.
$router->get('/api/shorts/{publicId}/likes',            [$shortsCtrl, 'likers'],        [$auth]);
$router->post('/api/shorts/{publicId}/like',            [$shortsCtrl, 'like'],          [$auth]);
$router->delete('/api/shorts/{publicId}/like',          [$shortsCtrl, 'unlike'],        [$auth]);
$router->post('/api/shorts/{publicId}/bookmark',        [$shortsCtrl, 'bookmark'],      [$auth]);
$router->delete('/api/shorts/{publicId}/bookmark',      [$shortsCtrl, 'unbookmark'],    [$auth]);
$router->get('/api/shorts/{publicId}/comments',         [$shortsCtrl, 'comments'],      [$authIfSent]);
$router->post('/api/shorts/{publicId}/comments',        [$shortsCtrl, 'addComment'],    [$auth]);
$router->post('/api/shorts/{publicId}/share',           [$shortsCtrl, 'share'],         [$authIfSent]);
$router->post('/api/shorts/{publicId}/report',          [$shortsCtrl, 'report'],        [$auth]);

$router->get('/api/agent/shorts',                       [$shortsCtrl, 'mine'],          [$auth, $agentOrUp]);
$router->post('/api/agent/shorts',                      [$shortsCtrl, 'store'],         [$auth, $agentOrUp]);
$router->put('/api/agent/shorts/{publicId}',            [$shortsCtrl, 'update'],        [$auth, $agentOrUp]);
$router->delete('/api/agent/shorts/{publicId}',         [$shortsCtrl, 'destroy'],       [$auth, $agentOrUp]);

$router->get('/api/admin/shorts',                       [$shortsCtrl, 'adminIndex'],    [$auth, $adminOnly]);
$router->post('/api/admin/shorts',                      [$shortsCtrl, 'adminStore'],    [$auth, $adminOnly]);
$router->get('/api/admin/shorts/listings',              [$shortsCtrl, 'listingChoices'], [$auth, $adminOnly]);
$router->get('/api/admin/shorts/reports',               [$shortsCtrl, 'reports'],       [$auth, $adminOnly]);
$router->put('/api/admin/shorts/reports/{reportId}/dismiss', [$shortsCtrl, 'dismissReport'], [$auth, $adminOnly]);
$router->put('/api/admin/shorts/{publicId}',            [$shortsCtrl, 'adminUpdate'],   [$auth, $adminOnly]);
$router->put('/api/admin/shorts/{publicId}/status',     [$shortsCtrl, 'moderate'],      [$auth, $adminOnly]);

// ---- Hero images (public read + admin CRUD) -------------------------------
$heroCtrl = new HeroImageController();
$router->get('/api/hero-images',              [$heroCtrl, 'index']);
$router->get('/api/admin/hero-images',        [$heroCtrl, 'adminIndex'], [$auth, $adminOnly]);
$router->post('/api/admin/hero-images',       [$heroCtrl, 'store'],      [$auth, $adminOnly]);
$router->put('/api/admin/hero-images/{id}',   [$heroCtrl, 'update'],     [$auth, $adminOnly]);
$router->delete('/api/admin/hero-images/{id}',[$heroCtrl, 'destroy'],    [$auth, $adminOnly]);

// ---- Admin ---------------------------------------------------------------
$adminCtrl = new AdminController();
$router->get('/api/admin/dashboard',                       [$adminCtrl, 'dashboard'],    [$auth, $adminOnly]);
$router->get('/api/admin/listings',                        [$adminCtrl, 'listings'],     [$auth, $adminOnly]);
$router->post('/api/admin/listings/{kind}/{id}/approve',   [$adminCtrl, 'approve'],      [$auth, $adminOnly]);
$router->post('/api/admin/listings/{kind}/{id}/reject',    [$adminCtrl, 'reject'],       [$auth, $adminOnly]);
$router->post('/api/admin/listings/{kind}/{id}/feature',   [$adminCtrl, 'feature'],      [$auth, $adminOnly]);
$router->delete('/api/admin/listings/{kind}/{id}',         [$adminCtrl, 'deleteListing'],[$auth, $adminOnly]);
$router->get('/api/admin/users',                           [$adminCtrl, 'users'],        [$auth, $adminOnly]);
$router->put('/api/admin/users/{id}/status',               [$adminCtrl, 'setUserStatus'],[$auth, $adminOnly]);
$router->get('/api/admin/agents',                          [$adminCtrl, 'agents'],       [$auth, $adminOnly]);
$router->post('/api/admin/agents',                         [$adminCtrl, 'createAgent'],  [$auth, $adminOnly]);
$router->get('/api/admin/agents/{id}',                     [$adminCtrl, 'getAgent'],     [$auth, $adminOnly]);
$router->put('/api/admin/agents/{id}',                     [$adminCtrl, 'updateAgent'],  [$auth, $adminOnly]);
$router->delete('/api/admin/agents/{id}',                  [$adminCtrl, 'deleteAgent'],  [$auth, $adminOnly]);
$router->put('/api/admin/agents/{id}/flags',               [$adminCtrl, 'setAgentFlags'],[$auth, $adminOnly]);
$router->get('/api/admin/enquiries',                       [$adminCtrl, 'enquiries'],    [$auth, $adminOnly]);
$router->get('/api/admin/audit-logs',                      [$adminCtrl, 'auditLogs'],    [$auth, $adminOnly]);
$router->get('/api/admin/permissions',                     [$adminCtrl, 'permissions'],  [$auth, $adminOnly]);
// WhatsApp gateway (Bulky Watzup) configuration.
$router->get('/api/admin/whatsapp-config',                 [$adminCtrl, 'whatsappConfig'],     [$auth, $adminOnly]);
$router->put('/api/admin/whatsapp-config',                 [$adminCtrl, 'saveWhatsappConfig'], [$auth, $adminOnly]);
$router->post('/api/admin/whatsapp-config/test',           [$adminCtrl, 'testWhatsapp'],       [$auth, $adminOnly]);
$router->get('/api/admin/directory-password',              [$adminCtrl, 'directoryPassword'],     [$auth, $adminOnly]);
$router->put('/api/admin/directory-password',              [$adminCtrl, 'saveDirectoryPassword'], [$auth, $adminOnly]);
$router->put('/api/admin/whatsapp-recipients',             [$adminCtrl, 'saveWhatsappRecipients'], [$auth, $adminOnly]);
