import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { RescueDashboard } from "./components/RescueDashboard";
import { SponsorWalletGenerator } from "./components/SponsorWalletGenerator";
import { WithdrawDashboard } from "./components/WithdrawDashboard";
import { TAB_TO_QUERY } from "./lib/config";
import { loadInitialTab, saveActiveTab } from "./lib/storage";
import type { DashboardTab } from "./lib/types";

const DASHBOARD_TABS: Array<{ key: DashboardTab; label: string; num: number }> = [
  { key: "generator", label: "Generate", num: 1 },
  { key: "batch", label: "Rescue", num: 2 },
  { key: "withdraw", label: "Withdraw", num: 3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>(loadInitialTab);

  useEffect(() => {
    saveActiveTab(activeTab);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", TAB_TO_QUERY[activeTab]);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params.toString()}`,
    );
  }, [activeTab]);

  return (
    <div className="flex min-h-screen flex-col bg-periwinkle font-sans text-ink">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        href="#main-content"
      >
        Skip to content
      </a>
      <Toaster position="top-right" richColors />

      <header className="sticky top-0 z-20 border-b border-ink/10 bg-periwinkle/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
          <a
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <img
              src="/walletrescue-logo.png"
              alt="WalletRescue logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover sm:h-9 sm:w-9"
            />
            <span className="text-base font-extrabold tracking-[-0.03em] text-ink sm:text-lg">
              WalletRescue
            </span>
          </a>

          <span className="whitespace-nowrap rounded-full border border-ink/10 bg-white/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/60 sm:text-xs">
            EVM Rescue Toolkit
          </span>
        </div>
      </header>

      <main id="main-content" className="w-full flex-1 pb-8 sm:pb-12">
        <h1 className="sr-only">
          Rescue Dashboard - Recover Tokens from Hacked Wallets
        </h1>

        <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6">
          <div className="space-y-4 sm:space-y-6">
            <nav
              aria-label="Recovery workflow steps"
              className="inline-flex h-auto w-full items-center justify-center gap-0 rounded-full border border-ink/10 bg-white p-1 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.18)]"
            >
              {DASHBOARD_TABS.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2 transition-colors sm:gap-2 sm:px-5 sm:py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                      isActive
                        ? "bg-ink text-white"
                        : "text-ink/70 hover:bg-ink/5 hover:text-ink"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold transition-colors sm:h-6 sm:w-6 sm:text-xs ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-ink/10 text-ink/70"
                      }`}
                    >
                      {tab.num}
                    </span>
                    <span className="text-xs font-medium sm:text-sm">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="min-h-[350px] sm:min-h-[400px]">
              {activeTab === "generator" && <SponsorWalletGenerator />}
              {activeTab === "batch" && (
                <RescueDashboard
                  onGoToGenerate={() => setActiveTab("generator")}
                />
              )}
              {activeTab === "withdraw" && (
                <WithdrawDashboard
                  onGoToGenerate={() => setActiveTab("generator")}
                />
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-ink/10 bg-white/30">
        <div className="mx-auto max-w-5xl px-4 py-5 text-center text-sm font-bold text-ink/70 sm:px-6">
          © WalletRescue. Built by Luan.
        </div>
      </footer>
    </div>
  );
}
