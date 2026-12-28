import { useEffect } from "react";
import { Outlet, ScrollRestoration, useLocation } from "react-router-dom";
import { useAuthStore } from "./store/useAuthStore";
import Navbar from "./components/layout/Navbar";
import MobileNav from "./components/layout/MobileNav";
import Footer from "./components/layout/Footer";
import Toast from "./components/common/Toast";
import LoginModal from "./components/auth/LoginModal";
import SignupModal from "./components/auth/SignupModal";
import ForgotPasswordModal from "./components/auth/ForgotPasswordModal";
import CompareBar from "./components/property/CompareBar";
import SearchModal from "./components/search/SearchModal";

export default function App() {
  // /search is just the search popup on a plain white page — no site chrome.
  // Shorts fills the screen and draws its own controls.
  const { pathname } = useLocation();
  const shorts = /^\/shorts(\/|$)/.test(pathname);
  const bare = pathname === "/search" || shorts;
  // Bring the stored account up to date once per page load (see refreshUser).
  useEffect(() => { useAuthStore.getState().refreshUser(); }, []);

  // No global filter reset here. It used to fire whenever the path wasn't a
  // list page — including property detail pages — so opening a result and
  // going back always wiped the user's search. ListPage now hydrates from the
  // URL on every query change, which makes the URL the single source of truth.
  return (
    <div className="min-h-full flex flex-col">
      {!bare && <Navbar />}
      <main className="flex-1">
        <Outlet />
      </main>
      {!bare && <Footer />}
      {!bare && <MobileNav />}
      {!shorts && <CompareBar />}
      <LoginModal />
      <SignupModal />
      <ForgotPasswordModal />
      <SearchModal />
      <Toast />
      <ScrollRestoration />
    </div>
  );
}
