import { useCallback, useState } from "react";
import { Wallet } from "ethers";
import { Check, Copy, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  clearSponsorWallet,
  loadSponsorWallet,
  saveSponsorWallet,
} from "../lib/storage";
import type { SponsorWallet } from "../lib/types";

export function SponsorWalletGenerator() {
  const [wallet, setWallet] = useState<SponsorWallet | null>(loadSponsorWallet);
  const [generating, setGenerating] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = useCallback(async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      toast.success(`${label} copied!`);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const generated = Wallet.createRandom();
      const nextWallet: SponsorWallet = {
        address: generated.address,
        privateKey: generated.privateKey,
        mnemonic: generated.mnemonic?.phrase ?? "",
      };
      setWallet(nextWallet);
      saveSponsorWallet(nextWallet);
      toast.success("EVM sponsor wallet generated!");
    } catch {
      toast.error("Failed to generate wallet");
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!wallet) return;
    const payload = {
      address: wallet.address,
      privateKey: wallet.privateKey,
      mnemonic: wallet.mnemonic,
      timestamp: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `evm-wallet-${wallet.address.slice(0, 8)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Wallet downloaded!");
  };

  const handleClear = () => {
    clearSponsorWallet();
    setWallet(null);
    toast.success("Sponsor wallet cleared from browser");
  };

  const renderField = (label: string, value: string) => (
    <div key={label} className="space-y-1.5 sm:space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wider text-ink/50 sm:text-sm">
        {label}
      </div>
      <div className="group relative">
        <div className="break-all rounded-[12px] border border-ink/10 bg-ink/[0.04] p-3 pr-11 font-mono text-xs leading-relaxed text-ink sm:p-3.5 sm:pr-12 sm:text-sm">
          {value}
        </div>
        <button
          type="button"
          onClick={() => handleCopy(value, label)}
          aria-label={`Copy ${label}`}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink/45 transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          {copiedField === label ? (
            <Check className="h-4 w-4 text-ink" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <section className="rounded-[20px] border border-ink/10 bg-white shadow-[0_30px_60px_-40px_rgba(0,0,0,0.25)]">
      <div className="p-4 sm:p-6">
        <div className="mb-4 text-center sm:mb-6">
          <h2 className="mb-1 text-base font-semibold text-ink sm:text-lg">
            Sponsor Wallet Generator
          </h2>
          <p className="mx-auto max-w-3xl text-xs leading-relaxed text-ink/70 sm:text-sm">
            Your compromised wallet has no gas fee and any gas fee sent to it is
            being swept by the hacker. That is why you need to create this
            sponsor wallet and send gas fee here. This wallet then pays the gas
            fee for the rescue operation on behalf of your compromised wallet.
          </p>
          <p className="mt-3 rounded-xl border border-ink/10 bg-pastel-peach/45 px-3 py-2 text-[11px] leading-relaxed text-ink/75 sm:text-xs">
            Security note: wallet credentials stay in this browser. Use a
            trusted device and never reuse this sponsor wallet for long-term
            storage.
          </p>
        </div>

        <div className="mb-4 grid w-full grid-cols-1 rounded-lg bg-periwinkle/50 p-1 sm:mb-6">
          <div className="rounded-md bg-ink px-4 py-2 text-center text-sm font-medium text-white shadow-sm">
            EVM Chains
          </div>
        </div>

        {wallet ? (
          <div className="space-y-3 sm:space-y-4">
            {renderField("Sponsor Address", wallet.address)}
            {renderField("Private Key", wallet.privateKey)}
            {renderField("Seed Phrase", wallet.mnemonic)}

            <div className="flex flex-wrap gap-2 pt-2 sm:gap-3">
              <button
                type="button"
                onClick={handleDownload}
                className="flex flex-1 min-w-[120px] items-center justify-center gap-2 rounded-lg border border-ink/15 bg-white py-2.5 text-xs font-medium text-ink/80 transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:text-sm"
              >
                <Download className="h-4 w-4" />
                Download
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="flex-1 min-w-[120px] rounded-lg border border-ink/15 bg-white py-2.5 text-xs font-medium text-ink/80 transition-colors hover:bg-ink/5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:text-sm"
              >
                {generating ? "Generating..." : "Generate New"}
              </button>
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear Sponsor Wallet"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-ink/15 bg-white px-3.5 py-2.5 text-xs font-medium text-ink/60 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 sm:text-sm"
              >
                <Trash2 className="h-4 w-4" />
                Clear
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-ink/15 bg-periwinkle/40 py-8 text-center sm:py-12">
            <h3 className="mb-4 text-sm font-medium text-ink sm:mb-6 sm:text-base">
              No EVM Wallet
            </h3>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
            >
              {generating ? "Generating..." : "Generate EVM Wallet"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
