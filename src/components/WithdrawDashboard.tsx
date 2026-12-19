import { useCallback, useEffect, useState } from "react";
import {
  JsonRpcProvider,
  Wallet,
  formatEther,
  isAddress,
  parseUnits,
} from "ethers";
import { ChevronDown, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { EVM_NETWORKS } from "../lib/config";
import { selectReachableRpc } from "../lib/eip7702";
import { loadSponsorWallet, subscribeToWalletUpdates } from "../lib/storage";
import type { SponsorWallet, WithdrawFeeMode } from "../lib/types";
import { scaleFeeByWithdrawMode } from "../lib/validation";
import { SponsorRequiredCard } from "./SponsorRequiredCard";

interface WithdrawDashboardProps {
  onGoToGenerate: () => void;
}

export function WithdrawDashboard({ onGoToGenerate }: WithdrawDashboardProps) {
  const [wallet, setWallet] = useState<SponsorWallet | null>(loadSponsorWallet);
  const [selectedNetworkName, setSelectedNetworkName] = useState(
    EVM_NETWORKS[0].name,
  );
  const [recipient, setRecipient] = useState("");
  const [balance, setBalance] = useState("0");
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [sending, setSending] = useState(false);
  const [feeMode, setFeeMode] = useState<WithdrawFeeMode>("normal");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    return subscribeToWalletUpdates(() => {
      setWallet(loadSponsorWallet());
    });
  }, []);

  const selectedNetwork =
    EVM_NETWORKS.find((net) => net.name === selectedNetworkName) ??
    EVM_NETWORKS[0];

  const fetchBalance = useCallback(async (address: string, rpcs: string[]) => {
    setLoadingBalance(true);
    try {
      const rpcUrl = await selectReachableRpc(rpcs);
      const provider = new JsonRpcProvider(rpcUrl);
      const rawBalance = await provider.getBalance(address);
      setBalance(formatEther(rawBalance));
    } catch {
      toast.error("Failed to fetch balance");
    } finally {
      setLoadingBalance(false);
    }
  }, []);

  useEffect(() => {
    if (wallet) {
      void fetchBalance(wallet.address, selectedNetwork.rpcs);
    }
  }, [wallet, selectedNetwork, fetchBalance]);

  const handleSelectNetwork = (networkName: string) => {
    setSelectedNetworkName(networkName);
    setDropdownOpen(false);
  };

  const handleWithdraw = async () => {
    if (!wallet) {
      toast.error("No wallet found");
      return;
    }
    if (!recipient || !isAddress(recipient)) {
      toast.error("Invalid recipient address");
      return;
    }

    setSending(true);
    try {
      const rpcUrl = await selectReachableRpc(selectedNetwork.rpcs);
      const provider = new JsonRpcProvider(rpcUrl);
      const signer = new Wallet(wallet.privateKey, provider);
      const currentBalance = await provider.getBalance(wallet.address);
      const feeData = await provider.getFeeData();
      const gasLimit = 21000n;
      const baseFeePerGas =
        feeData.maxFeePerGas ?? feeData.gasPrice ?? parseUnits("10", "gwei");
      const effectiveGasPrice = scaleFeeByWithdrawMode(baseFeePerGas, feeMode);
      const estimatedFee = effectiveGasPrice * gasLimit;

      if (currentBalance <= estimatedFee) {
        toast.error("Insufficient balance for gas");
        return;
      }

      const sendValue = currentBalance - estimatedFee;
      const tx = await signer.sendTransaction({
        to: recipient,
        value: sendValue,
        gasLimit,
        ...(feeData.maxFeePerGas
          ? { maxFeePerGas: effectiveGasPrice }
          : { gasPrice: effectiveGasPrice }),
      });
      toast.success(`Tx sent: ${tx.hash.slice(0, 10)}...`);
      await tx.wait();
      toast.success("Withdrawal complete!");
      void fetchBalance(wallet.address, selectedNetwork.rpcs);
      setRecipient("");
    } catch (err) {
      toast.error(
        `Failed: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    } finally {
      setSending(false);
    }
  };

  if (!wallet) {
    return <SponsorRequiredCard onGoToGenerate={onGoToGenerate} />;
  }

  const inputClass =
    "flex h-10 w-full rounded-[12px] border border-ink/15 bg-white px-3 py-2 text-sm text-ink placeholder:text-ink/40 focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink disabled:cursor-not-allowed disabled:opacity-50 transition-colors";

  return (
    <section className="rounded-[20px] border border-ink/10 bg-white shadow-[0_30px_60px_-40px_rgba(0,0,0,0.25)]">
      <div className="p-4 sm:p-6">
        <div className="mb-4 sm:mb-6">
          <h2 className="mb-1 text-base font-semibold text-ink sm:text-lg">
            Withdraw Dashboard
          </h2>
          <p className="text-xs text-ink/70 sm:text-sm">
            Withdraw remaining native tokens from your sponsor wallet
          </p>
        </div>

        <div className="mb-4 grid w-full grid-cols-1 rounded-lg bg-periwinkle/50 p-1 sm:mb-6">
          <div className="rounded-md bg-ink px-4 py-2 text-center text-sm font-medium text-white shadow-sm">
            EVM Chains
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-ink/10 bg-periwinkle/40 p-3 sm:p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink sm:text-xs">
                Sponsor Wallet
              </div>
              <button
                type="button"
                onClick={() =>
                  void fetchBalance(wallet.address, selectedNetwork.rpcs)
                }
                aria-label="Refresh sponsor balance"
                disabled={loadingBalance}
                className="rounded p-1.5 text-ink/50 transition-colors hover:bg-ink/5 hover:text-ink disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingBalance ? "animate-spin" : ""}`}
                />
              </button>
            </div>
            <div className="break-all rounded border border-ink/15 bg-ink/[0.04] p-2 font-mono text-[10px] leading-relaxed text-ink sm:text-xs">
              {wallet.address}
            </div>
            <div className="mt-2 flex items-center justify-between">
              <div className="text-[10px] text-ink/70 sm:text-xs">Balance</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-ink sm:text-sm">
                {loadingBalance
                  ? "..."
                  : `${Number.parseFloat(balance).toFixed(6)} ${selectedNetwork.nativeToken}`}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="withdraw-network-btn"
              className="text-[10px] font-bold uppercase tracking-wider text-ink sm:text-xs"
            >
              Network
            </label>
            <div className="relative mt-1">
              <button
                id="withdraw-network-btn"
                type="button"
                onClick={() => setDropdownOpen((open) => !open)}
                aria-expanded={dropdownOpen}
                className={`${inputClass} flex items-center justify-between text-left`}
              >
                <span>{selectedNetworkName}</span>
                <ChevronDown className="h-4 w-4 text-ink/45" />
              </button>

              {dropdownOpen && (
                <div className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-[16px] border border-ink/10 bg-white shadow-[0_12px_36px_-8px_rgba(0,0,0,0.18)]">
                  {EVM_NETWORKS.map((network) => (
                    <button
                      key={network.key}
                      type="button"
                      onClick={() => handleSelectNetwork(network.name)}
                      className={`w-full px-3 py-2 text-left text-sm transition-colors hover:bg-ink/5 ${
                        network.name === selectedNetworkName
                          ? "font-semibold text-ink bg-periwinkle/30"
                          : "text-ink/75"
                      }`}
                    >
                      {network.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink sm:text-xs">
              Fee Mode
            </span>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {(["normal", "fast", "turbo"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFeeMode(mode)}
                  className={`rounded-xl border p-2.5 text-center transition-colors ${
                    feeMode === mode
                      ? "border-ink bg-pastel-blue/40"
                      : "border-ink/15 bg-white hover:border-ink/30"
                  }`}
                >
                  <div
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      feeMode === mode ? "text-ink" : "text-ink/65"
                    }`}
                  >
                    {mode}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="withdraw-recipient"
              className="text-[10px] font-bold uppercase tracking-wider text-ink sm:text-xs"
            >
              Recipient Address
            </label>
            <input
              id="withdraw-recipient"
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value.trim())}
              placeholder="0x..."
              className={`${inputClass} mt-1 font-mono`}
            />
          </div>

          <button
            type="button"
            onClick={handleWithdraw}
            disabled={sending || !recipient}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-ink text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 sm:h-11"
          >
            {sending ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Sending...
              </>
            ) : (
              `Withdraw All ${selectedNetwork.nativeToken}`
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
