import { RESCUE_CONTRACT_ADDRESS } from "../lib/rescueAbi";
import type { WalletRescueForm } from "../lib/types";

interface ConfirmRescueDialogProps {
  open: boolean;
  scenarioTitle: string;
  wallets: WalletRescueForm[];
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmRescueDialog({
  open,
  scenarioTitle,
  wallets,
  onCancel,
  onConfirm,
}: ConfirmRescueDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-rescue-title"
    >
      <div className="w-full max-w-md rounded-[20px] border border-ink/10 bg-white p-6 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.3)]">
        <h3
          id="confirm-rescue-title"
          className="text-lg font-semibold text-ink"
        >
          Confirm Rescue Execution
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-ink/70">
          You are about to execute <span className="font-semibold text-ink">{scenarioTitle}</span>{" "}
          for{" "}
          <span className="font-semibold text-ink">
            {wallets.length} wallet{wallets.length > 1 ? "s" : ""}
          </span>
          .
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-ink/10 bg-periwinkle/35 p-3 text-xs text-ink/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink/60">Networks</span>
            <span className="text-right font-medium text-ink">
              {[...new Set(wallets.map((w) => w.network))].join(", ")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink/60">Contract</span>
            <span className="font-mono text-[11px] text-ink">
              {RESCUE_CONTRACT_ADDRESS.slice(0, 10)}...{RESCUE_CONTRACT_ADDRESS.slice(-8)}
            </span>
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-amber-600/20 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
          The contract charges 20% on ERC-20 and native assets. NFT transfers
          have no protocol fee. Blockchain transactions cannot be reversed.
        </p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-lg border border-ink/15 bg-white py-2.5 text-sm font-medium text-ink/80 transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-lg bg-ink py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
          >
            Confirm & Execute
          </button>
        </div>
      </div>
    </div>
  );
}
