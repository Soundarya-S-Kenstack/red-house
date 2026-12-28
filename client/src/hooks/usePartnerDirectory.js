import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "./useAuth";
import { useAuthStore } from "../store/useAuthStore";

const KEY = "cholan.directoryPass";
const readPass = () => { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } };
const savePass = (v) => {
  try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch { /* asked again next time */ }
};

const fetchAgents = (pass) =>
  api.get("/agents", { limit: 500 }, pass ? { headers: { "X-Directory-Token": pass } } : {});

/**
 * The Channel Partner Directory, which opens with a password (the server
 * checks it). A Super Admin gets in without one; anyone else keeps access
 * until the tab is closed or the password is changed.
 *
 * status: "loading" | "locked" | "ready" | "error"
 */
export function usePartnerDirectory() {
  const { isSuperAdmin } = useAuth();
  const [state, setState] = useState(() => ({ status: readPass() || isSuperAdmin ? "loading" : "locked", agents: [] }));

  const load = useCallback(async (pass) => {
    try {
      let agents;
      try {
        agents = await fetchAgents(pass);
      } catch (e) {
        if (e?.status !== 403 || !isSuperAdmin) throw e;
        // An expired sign-in is read as a visitor here: renew it, try once more.
        await useAuthStore.getState().refreshUser();
        agents = await fetchAgents(pass);
      }
      setState({ status: "ready", agents });
    } catch (e) {
      if (e?.status === 403) savePass("");
      setState({ status: e?.status === 403 ? "locked" : "error", agents: [] });
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    const pass = readPass();
    if (pass || isSuperAdmin) load(pass);
  }, [load, isSuperAdmin]);

  /** Rejects with the server's message on a wrong password. */
  const unlock = async (password) => {
    const { token } = await api.post("/agents/directory/unlock", { password });
    savePass(token);
    await load(token);
  };
  const retry = () => { setState({ status: "loading", agents: [] }); load(readPass()); };

  return { ...state, unlock, retry };
}
