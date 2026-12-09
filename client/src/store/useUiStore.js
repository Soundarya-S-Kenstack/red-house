import { create } from "zustand";

export const useUiStore = create((set) => ({
  loginOpen: false,
  signupOpen: false,
  forgotPasswordOpen: false,
  filterDrawerOpen: false,
  mobileNavOpen: false,
  // A queue, not a single slot: two actions in quick succession used to
  // destroy the first message before it was ever read.
  toasts: [],
  hoveredPropertyId: null,
  // Where the user was headed when they hit an auth gate. `loginIntent` labels
  // the reason (used for modal copy); `loginReturnTo` is the path LoginModal
  // navigates to on success. Both are cleared once consumed.
  loginIntent: null,
  loginReturnTo: null,
  openLogin: (intent = null, returnTo = null) =>
    set({ loginOpen: true, signupOpen: false, forgotPasswordOpen: false, loginIntent: intent, loginReturnTo: returnTo }),
  closeLogin: () => set({ loginOpen: false }),
  clearLoginIntent: () => set({ loginIntent: null, loginReturnTo: null }),
  // Signup/forgot are continuations of the same journey, so the intent and
  // return path must survive the hand-off between modals.
  openSignup: () => set({ signupOpen: true, loginOpen: false }),
  closeSignup: () => set({ signupOpen: false }),
  openForgotPassword: () => set({ forgotPasswordOpen: true, loginOpen: false }),
  closeForgotPassword: () => set({ forgotPasswordOpen: false }),
  openFilterDrawer: () => set({ filterDrawerOpen: true }),
  closeFilterDrawer: () => set({ filterDrawerOpen: false }),
  openMobileNav: () => set({ mobileNavOpen: true }),
  closeMobileNav: () => set({ mobileNavOpen: false }),
  // Channel Partner "Posting": the listing-type chooser opens as a modal over
  // the partner panel (AgentShell mounts it) instead of leaving for /post-property.
  // Site-wide search popup (SearchModal, mounted in App). Opened from the
  // hero's "More filters", the bottom tab bar and the mobile drawer; /search
  // links open it too.
  searchOpen: false,
  searchTab: "buy",
  searchQuery: "",
  openSearch: (tab = "buy", query = "") => set({ searchOpen: true, searchTab: tab || "buy", searchQuery: query || "" }),
  closeSearch: () => set({ searchOpen: false }),
  agentPostOpen: false,
  openAgentPost: () => set({ agentPostOpen: true }),
  closeAgentPost: () => set({ agentPostOpen: false }),
  showToast: (message, tone = "info") =>
    set((s) => ({
      // A repeated message (e.g. pressing Continue again on an invalid step)
      // replaces its twin — with a fresh id so the dismiss timer restarts —
      // instead of stacking three identical red banners.
      toasts: [
        ...s.toasts.filter((t) => t.message !== message || t.tone !== tone),
        { message, tone, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
      ].slice(-3),
    })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  clearToast: () => set({ toasts: [] }),
  setHovered: (id) => set({ hoveredPropertyId: id }),
}));
