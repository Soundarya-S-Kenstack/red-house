import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api, bindAuth } from "../lib/api";
import { useUiStore } from "./useUiStore";

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      isAuthed: false,
      login: (user, accessToken) => set({ user, accessToken, isAuthed: true }),
      setUser: (user) => set((s) => ({ user: { ...(s.user || {}), ...user } })),
      // Re-read the account from the API. The stored copy is only written at
      // sign-in, so flags added or changed since (role, hasAgentProfile) went
      // stale — a registered partner whose copy lacked hasAgentProfile was
      // sent to channel partner registration on every Post Property.
      refreshUser: async () => {
        if (!get().accessToken) return null;
        try {
          const fresh = await api.get("/auth/me");
          if (fresh && typeof fresh === "object" && fresh.id) {
            set((s) => ({ user: { ...(s.user || {}), ...fresh } }));
            return fresh;
          }
        } catch { /* offline / expired: the api client handles sign-out */ }
        return null;
      },
      logout: () => {
        api.post("/auth/logout", undefined, { auth: false }).catch(() => {});
        set({ user: null, accessToken: null, isAuthed: false });
      },
    }),
    {
      name: "cholan.auth",
      partialize: (s) => ({ user: s.user, accessToken: s.accessToken, isAuthed: s.isAuthed }),
      // `isAuthed` was persisted as its own flag, so a returning visitor whose
      // stored token had since expired (or been cleared) rehydrated as
      // "signed in" with no usable token. Guards like the one on
      // /become-agent then let the request through and the API answered
      // "Authentication required". Re-derive the flag from the token on
      // rehydrate so the two can never disagree.
      onRehydrateStorage: () => (state) => {
        if (state) state.isAuthed = Boolean(state.accessToken);
      },
    }
  )
);

// Wire the plain fetch client to this store so it can attach/refresh the
// access token without importing zustand state directly.
bindAuth({
  getToken: () => useAuthStore.getState().accessToken,
  setToken: (token, user) => useAuthStore.setState((s) => ({ accessToken: token, user: user ?? s.user, isAuthed: true })),
  onLogout: ({ expired } = {}) => {
    const wasAuthed = useAuthStore.getState().isAuthed;
    useAuthStore.setState({ user: null, accessToken: null, isAuthed: false });
    // Expiry used to be completely silent: state was wiped and the user was
    // left on a page that simply stopped showing their data. Tell them why.
    if (expired && wasAuthed) {
      useUiStore.getState().showToast("Your session expired — please sign in again.", "warning");
    }
  },
});
