import { QUERY_TO_TAB } from "./config";
import type { DashboardTab, SponsorWallet } from "./types";

const WALLET_STORAGE_KEY = "tempWallet";
const TAB_STORAGE_KEY = "dashboard_tab";
const WALLET_UPDATED_EVENT = "walletUpdated";

export function loadSponsorWallet(): SponsorWallet | null {
  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SponsorWallet>;
    if (
      typeof parsed.address === "string" &&
      typeof parsed.privateKey === "string"
    ) {
      return {
        address: parsed.address,
        privateKey: parsed.privateKey,
        mnemonic: typeof parsed.mnemonic === "string" ? parsed.mnemonic : "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSponsorWallet(wallet: SponsorWallet): void {
  localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(wallet));
  window.dispatchEvent(new Event(WALLET_UPDATED_EVENT));
}

export function clearSponsorWallet(): void {
  localStorage.removeItem(WALLET_STORAGE_KEY);
  window.dispatchEvent(new Event(WALLET_UPDATED_EVENT));
}

export function subscribeToWalletUpdates(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(WALLET_UPDATED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(WALLET_UPDATED_EVENT, callback);
  };
}

export function loadInitialTab(): DashboardTab {
  if (typeof window !== "undefined") {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param && QUERY_TO_TAB[param]) {
      return QUERY_TO_TAB[param];
    }
  }
  try {
    const stored = localStorage.getItem(TAB_STORAGE_KEY);
    if (stored === "generator" || stored === "batch" || stored === "withdraw") {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return "generator";
}

export function saveActiveTab(tab: DashboardTab): void {
  try {
    localStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    // Ignore storage access errors
  }
}
