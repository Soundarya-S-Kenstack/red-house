import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import App from "./App";
import AdminShell from "./components/admin/AdminShell";
import RequirePermission from "./components/admin/RequirePermission";
import AgentShell from "./components/agent/AgentShell";
import RequireAgent from "./components/agent/RequireAgent";
import RequireAuth from "./components/auth/RequireAuth";
import LoginModal from "./components/auth/LoginModal";
import SignupModal from "./components/auth/SignupModal";
import ForgotPasswordModal from "./components/auth/ForgotPasswordModal";
import Toast from "./components/common/Toast";
import RouteError from "./components/common/RouteError";
import Skeleton from "./components/common/Skeleton";
import { RouteTitle } from "./hooks/useDocumentTitle";

const wrap = (C, props) => (
  <Suspense fallback={<div className="container-app py-10 space-y-3"><Skeleton className="h-8 w-1/3" /><Skeleton className="h-40 w-full" /></div>}>
    <C {...(props || {})} />
  </Suspense>
);

const Home = lazy(() => import("./pages/Home"));
const Search = lazy(() => import("./pages/Search"));
const Buy = lazy(() => import("./pages/Buy"));
const Rent = lazy(() => import("./pages/Rent"));
const Commercial = lazy(() => import("./pages/Commercial"));
const Plots = lazy(() => import("./pages/Plots"));
const NewProjects = lazy(() => import("./pages/NewProjects"));
const PropertyDetails = lazy(() => import("./pages/PropertyDetails"));
const CatalogPage = lazy(() => import("./pages/CatalogPage"));
const ProductDetails = lazy(() => import("./pages/ProductDetails"));
const ServiceDetails = lazy(() => import("./pages/ServiceDetails"));
const Agents = lazy(() => import("./pages/Agents"));
const AgentDetails = lazy(() => import("./pages/AgentDetails"));
const AgentRegister = lazy(() => import("./pages/AgentRegister"));
const Compare = lazy(() => import("./pages/Compare"));
const Favorites = lazy(() => import("./pages/Favorites"));
const Contact = lazy(() => import("./pages/Contact"));
const About = lazy(() => import("./pages/About"));
const Legal = lazy(() => import("./pages/Legal"));
const PostProperty = lazy(() => import("./pages/PostProperty"));
const PostProject = lazy(() => import("./pages/PostProject"));
const PostPg = lazy(() => import("./pages/PostPg"));
const PgHostels = lazy(() => import("./pages/PgHostels"));
const PostJv = lazy(() => import("./pages/PostJv"));
const JointVentures = lazy(() => import("./pages/JointVentures"));
const PostProduct = lazy(() => import("./pages/PostProduct"));
const PostService = lazy(() => import("./pages/PostService"));
const Shorts = lazy(() => import("./pages/Shorts"));
const NotFound = lazy(() => import("./pages/NotFound"));

const AgentDashboard = lazy(() => import("./pages/agent/AgentDashboard"));
const AgentListings  = lazy(() => import("./pages/agent/AgentListings"));
const EditListing    = lazy(() => import("./pages/EditListing"));
const AgentEnquiries = lazy(() => import("./pages/agent/AgentEnquiries"));
const AgentReport    = lazy(() => import("./pages/agent/AgentReport"));
const AgentSettings  = lazy(() => import("./pages/agent/AgentSettings"));
const AgentEmiCalculator = lazy(() => import("./pages/agent/AgentEmiCalculator"));
const AgentCompass   = lazy(() => import("./pages/agent/AgentCompass"));
const AgentOfferings = lazy(() => import("./pages/agent/AgentOfferings"));
const AgentQr        = lazy(() => import("./pages/agent/AgentQr"));

const AgentAdvertisements = lazy(() => import("./pages/agent/AgentAdvertisements"));

const AgentShorts = lazy(() => import("./pages/agent/AgentShorts"));
const AdminShorts = lazy(() => import("./pages/admin/AdminShorts"));

const AdminLogin = lazy(() => import("./pages/admin/AdminLogin"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminListings = lazy(() => import("./pages/admin/AdminListings"));
const AdminEnquiries = lazy(() => import("./pages/admin/AdminEnquiries"));
const AdminAgents = lazy(() => import("./pages/admin/AdminAgents"));
const AdminAdvertisements = lazy(() => import("./pages/admin/AdminAdvertisements"));
const AdminWhatsapp = lazy(() => import("./pages/admin/AdminWhatsapp"));
const AdminMaster = lazy(() => import("./pages/admin/AdminMaster"));
const AdminReports = lazy(() => import("./pages/admin/AdminReports"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const AdminHeroBanner = lazy(() => import("./pages/admin/AdminHeroBanner"));

export const router = createBrowserRouter([
  {
    path: "/",
    element: <><RouteTitle /><App /></>,
    errorElement: <RouteError />,
    children: [
      { index: true, handle: { title: null }, element: wrap(Home) },
      { path: "search", handle: { title: "Search Properties" }, element: wrap(Search) },
      { path: "buy", handle: { title: "Buy Property" }, element: wrap(Buy) },
      { path: "rent", handle: { title: "Rent a Home" }, element: wrap(Rent) },
      { path: "pg", handle: { title: "PG & Hostels" }, element: wrap(PgHostels) },
      { path: "joint-ventures", handle: { title: "Joint Ventures" }, element: wrap(JointVentures) },
      { path: "commercial", handle: { title: "Commercial Property" }, element: wrap(Commercial) },
      { path: "plots", handle: { title: "Plots & Land" }, element: wrap(Plots) },
      { path: "projects", handle: { title: "New Projects" }, element: wrap(NewProjects) },
      { path: "property/:slug", handle: { dynamicTitle: true }, element: wrap(PropertyDetails) },
      { path: "products", handle: { title: "Home Products" }, element: wrap(CatalogPage, { kind: "product" }) },
      { path: "product/:slug", handle: { dynamicTitle: true }, element: wrap(ProductDetails) },
      { path: "services", handle: { title: "Home Services" }, element: wrap(CatalogPage, { kind: "service" }) },
      { path: "service/:slug", handle: { dynamicTitle: true }, element: wrap(ServiceDetails) },
      { path: "shorts/:publicId?", handle: { title: "Shorts" }, element: wrap(Shorts) },
      { path: "agents", handle: { title: "Channel Partners" }, element: wrap(Agents) },
      { path: "agents/:id", handle: { dynamicTitle: true }, element: wrap(AgentDetails) },
      { path: "become-agent", handle: { title: "Become a Channel Partner" }, element: wrap(AgentRegister) },
      { path: "compare", handle: { title: "Compare Properties" }, element: wrap(Compare) },
      { path: "favorites", handle: { title: "Saved Properties" }, element: wrap(Favorites) },
      { path: "contact", handle: { title: "Contact Us" }, element: wrap(Contact) },
      { path: "about", handle: { title: "About Us" }, element: wrap(About) },
      { path: "terms", handle: { title: "Terms of Use" }, element: wrap(Legal, { kind: "terms" }) },
      { path: "privacy", handle: { title: "Privacy Policy" }, element: wrap(Legal, { kind: "privacy" }) },
      { path: "post-property", handle: { title: "Post Property" }, element: <RequireAgent>{wrap(PostProperty)}</RequireAgent> },
      { path: "post-project", handle: { title: "Post Project" }, element: <RequireAgent>{wrap(PostProject)}</RequireAgent> },
      // Apartment is now a type inside Post Project; keep old links working.
      { path: "post-apartment", element: <Navigate to="/post-project?type=apartment" replace /> },
      { path: "post-pg", handle: { title: "Post PG / Hostel" }, element: <RequireAgent>{wrap(PostPg)}</RequireAgent> },
      { path: "post-jv", handle: { title: "Post Joint Venture" }, element: <RequireAgent>{wrap(PostJv)}</RequireAgent> },
      { path: "edit-listing/:kind/:slug", handle: { title: "Edit Listing" }, element: <RequireAgent>{wrap(EditListing)}</RequireAgent> },
      { path: "post-product", handle: { title: "Sell a Product" }, element: <RequireAgent>{wrap(PostProduct)}</RequireAgent> },
      { path: "post-service", handle: { title: "List a Service" }, element: <RequireAgent>{wrap(PostService)}</RequireAgent> },
      { path: "dashboard/*", element: <Navigate to="/" replace /> },
      { path: "*", handle: { title: "Page Not Found" }, element: wrap(NotFound) },
    ],
  },
  {
    path: "/agent",
    errorElement: <RouteError />,
    // This branch sits outside <App />, so the auth modals it normally
    // provides aren't mounted here — RequireAgent's "sign in" prompt would
    // otherwise call openLogin() with nothing listening to render the modal.
    element: (
      <>
        <RouteTitle />
        <RequireAgent>
          <AgentShell />
        </RequireAgent>
        <LoginModal />
        <SignupModal />
        <ForgotPasswordModal />
        <Toast />
      </>
    ),
    children: [
      { index: true, handle: { title: "Partner Dashboard" }, element: wrap(AgentDashboard) },
      { path: "offerings", handle: { title: "Partner Home" }, element: wrap(AgentOfferings) },
      { path: "qr", handle: { title: "My QR Code" }, element: wrap(AgentQr) },
      { path: "listings", handle: { title: "My Listings" }, element: wrap(AgentListings) },
      { path: "shorts", handle: { title: "My Shorts" }, element: wrap(AgentShorts) },
      { path: "advertisements", handle: { title: "My Advertisements" }, element: wrap(AgentAdvertisements) },
      { path: "listings/properties", handle: { title: "My Properties" }, element: wrap(AgentListings, { lockedKind: "property" }) },
      { path: "listings/projects", handle: { title: "My Projects" }, element: wrap(AgentListings, { lockedKind: "project" }) },
      { path: "listings/pg", handle: { title: "My PG / Hostels" }, element: wrap(AgentListings, { lockedKind: "pg" }) },
      { path: "listings/jv", handle: { title: "My Joint Ventures" }, element: wrap(AgentListings, { lockedKind: "jv" }) },
      { path: "listings/products", handle: { title: "My Products" }, element: wrap(AgentListings, { lockedKind: "product" }) },
      { path: "listings/services", handle: { title: "My Services" }, element: wrap(AgentListings, { lockedKind: "service" }) },
      { path: "enquiries", handle: { title: "Enquiries" }, element: wrap(AgentEnquiries) },
      { path: "report", handle: { title: "Reports" }, element: wrap(AgentReport) },
      { path: "compass", handle: { title: "Vastu Compass" }, element: wrap(AgentCompass) },
      { path: "emi-calculator", handle: { title: "EMI Calculator" }, element: wrap(AgentEmiCalculator) },
      { path: "settings", handle: { title: "Settings" }, element: wrap(AgentSettings) },
      { path: "leads", element: <Navigate to="/agent/enquiries" replace /> },
      { path: "analytics", element: <Navigate to="/agent/report" replace /> },
      { path: "profile", element: <Navigate to="/agent/settings" replace /> },
      { path: "reviews", element: <Navigate to="/agent/settings" replace /> },
    ],
  },
  { path: "/admin/login", handle: { title: "Admin Sign In" }, element: <><RouteTitle />{wrap(AdminLogin)}</>, errorElement: <RouteError /> },
  {
    path: "/admin",
    errorElement: <RouteError />,
    element: (
      <>
        <RouteTitle />
        <RequirePermission anyOf={["analytics.view", "listings.view", "agents.view", "master.manage"]}>
          <AdminShell />
        </RequirePermission>
      </>
    ),
    children: [
      { index: true, handle: { title: "Admin Dashboard" }, element: wrap(AdminDashboard) },
      { path: "listings", handle: { title: "Listings" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings)}</RequirePermission> },
      { path: "listings/properties", handle: { title: "Properties" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings, { lockedKind: "property" })}</RequirePermission> },
      { path: "listings/projects", handle: { title: "Projects" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings, { lockedKind: "project" })}</RequirePermission> },
      { path: "listings/pg", handle: { title: "PG / Hostels" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings, { lockedKind: "pg" })}</RequirePermission> },
      { path: "listings/jv", handle: { title: "Joint Ventures" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings, { lockedKind: "jv" })}</RequirePermission> },
      { path: "listings/products", handle: { title: "Products" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings, { lockedKind: "product" })}</RequirePermission> },
      { path: "listings/services", handle: { title: "Services" }, element: <RequirePermission anyOf={["listings.view"]}>{wrap(AdminListings, { lockedKind: "service" })}</RequirePermission> },
      { path: "enquiries", handle: { title: "Enquiries" }, element: <RequirePermission anyOf={["listings.view", "analytics.view"]}>{wrap(AdminEnquiries)}</RequirePermission> },
      { path: "agents", handle: { title: "Channel Partners" }, element: <RequirePermission anyOf={["agents.view"]}>{wrap(AdminAgents)}</RequirePermission> },
      { path: "advertisements", handle: { title: "Advertisements" }, element: <RequirePermission anyOf={["settings.manage"]}>{wrap(AdminAdvertisements)}</RequirePermission> },
      { path: "shorts", handle: { title: "Shorts" }, element: <RequirePermission anyOf={["listings.approve"]}>{wrap(AdminShorts)}</RequirePermission> },
      { path: "whatsapp", handle: { title: "WhatsApp" }, element: <RequirePermission anyOf={["settings.manage"]}>{wrap(AdminWhatsapp)}</RequirePermission> },
      { path: "master", handle: { title: "Master Data" }, element: <RequirePermission anyOf={["master.manage"]}>{wrap(AdminMaster)}</RequirePermission> },
      { path: "reports", handle: { title: "Reports" }, element: <RequirePermission anyOf={["analytics.view"]}>{wrap(AdminReports)}</RequirePermission> },
      { path: "hero-banner", handle: { title: "Hero Banner" }, element: <RequirePermission anyOf={["settings.manage"]}>{wrap(AdminHeroBanner)}</RequirePermission> },
      { path: "settings", handle: { title: "Settings" }, element: <RequirePermission anyOf={["settings.manage", "master.manage"]}>{wrap(AdminSettings)}</RequirePermission> },
    ],
  },
]);
