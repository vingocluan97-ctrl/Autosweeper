import { useEffect, useState } from "react";
import { Interface } from "ethers";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { EVM_NETWORKS, RESCUE_SCENARIOS, ZERO_ADDRESS } from "../lib/config";
import { selectReachableRpc } from "../lib/eip7702";
import {
  RESCUE_ABI,
  RESCUE_CONTRACT_ADDRESS,
  RESCUE_FUNCTION_COUNT,
} from "../lib/rescueAbi";
import { executeRescueOperation } from "../lib/rescueEngine";
import { loadSponsorWallet, subscribeToWalletUpdates } from "../lib/storage";
import type {
  ExecutionLog,
  LogLevel,
  RescueScenarioId,
  SponsorWallet,
  WalletRescueForm,
} from "../lib/types";
import {
  getMethodForScenario,
  isValidCustomGwei,
  parseTokenList,
} from "../lib/validation";
import { ConfirmRescueDialog } from "./ConfirmRescueDialog";
import { RescueScenarioForm } from "./RescueScenarioForm";
import { SponsorRequiredCard } from "./SponsorRequiredCard";

interface RescueDashboardProps {
  onGoToGenerate: () => void;
}

export function RescueDashboard({ onGoToGenerate }: RescueDashboardProps) {
  const [sponsorWallet, setSponsorWallet] = useState<SponsorWallet | null>(
    loadSponsorWallet,
  );
  const [selectedScenario, setSelectedScenario] =
    useState<RescueScenarioId | null>(null);
  const [expandedInfoId, setExpandedInfoId] =
    useState<RescueScenarioId | null>(null);
  const [executing, setExecuting] = useState(false);
  const [logs, setLogs] = useState<ExecutionLog[]>([]);
  const [pendingWallets, setPendingWallets] = useState<WalletRescueForm[] | null>(
    null,
  );

  useEffect(() => {
    return subscribeToWalletUpdates(() => {
      setSponsorWallet(loadSponsorWallet());
    });
  }, []);

  const appendLog = (message: string, type: LogLevel = "info") => {
    setLogs((prev) => [...prev, { message, type }]);
  };

  const handleRequestExecute = (wallets: WalletRescueForm[]) => {
    if (!sponsorWallet) {
      toast.error("No sponsor wallet found. Generate one first.");
      return;
    }
    const invalidWallet = wallets.find(
      (wallet) =>
        wallet.feeMode === "custom" && !isValidCustomGwei(wallet.feeCustomGwei),
    );
    if (invalidWallet) {
      toast.error(`${invalidWallet.name}: enter a valid custom gas price`);
      return;
    }
    setPendingWallets(wallets);
  };

  const handleConfirmedExecute = async () => {
    const wallets = pendingWallets;
    setPendingWallets(null);
    if (!wallets || !selectedScenario || !sponsorWallet) return;

    setExecuting(true);
    setLogs([]);
    appendLog(
      `Starting EVM rescue for ${wallets.length} wallet(s)...`,
      "info",
    );
    appendLog(`Contract: ${RESCUE_CONTRACT_ADDRESS}`, "info");

    let completedCount = 0;

    try {
      const abiInterface = new Interface(RESCUE_ABI);
      const methodName = getMethodForScenario(selectedScenario);
      if (!abiInterface.getFunction(methodName)) {
        throw new Error("The selected rescue method is missing from the ABI");
      }
      appendLog(
        `ABI loaded automatically: ${RESCUE_FUNCTION_COUNT} functions (${methodName} ready)`,
        "success",
      );

      for (const wallet of wallets) {
        appendLog(`Processing ${wallet.name}`, "header");
        appendLog(`Network: ${wallet.network}`, "info");
        appendLog(`Contract: ${RESCUE_CONTRACT_ADDRESS}`, "info");
        appendLog(
          wallet.feeMode === "custom"
            ? `Gas price: custom priority ${wallet.feeCustomGwei.trim()} Gwei`
            : "Gas price: automatic from network",
          "info",
        );

        try {
          const networkConfig = EVM_NETWORKS.find(
            (item) => item.name === wallet.network,
          );
          if (!networkConfig) {
            throw new Error("Selected network is not configured");
          }

          const rpcUrl = wallet.customRpc.trim()
            ? wallet.customRpc.trim()
            : await selectReachableRpc(networkConfig.rpcs);

          const tokens = parseTokenList(wallet.tokenContract);
          if (selectedScenario === "evm-transfer" && tokens.length === 0) {
            throw new Error("Add at least one token contract address");
          }
          if (selectedScenario === "evm-claim-transfer" && tokens.length === 0) {
            throw new Error("Add the token contract received by the claim");
          }

          const nfts =
            selectedScenario === "evm-nft"
              ? wallet.nftList
                  .map((item) => ({
                    token: item.contract.trim(),
                    tokenId: item.tokenId.trim(),
                    amount: item.amount.trim() || "1",
                    standard: Number(item.standard),
                  }))
                  .filter((item) => item.token || item.tokenId)
              : [];

          if (selectedScenario === "evm-nft" && nfts.length === 0) {
            throw new Error("Add at least one NFT contract and token ID");
          }
          if (nfts.some((item) => !item.token || !item.tokenId)) {
            throw new Error("Each NFT requires a contract address and token ID");
          }
          if (
            (selectedScenario === "evm-claim" ||
              selectedScenario === "evm-claim-transfer") &&
            !wallet.airdropContract.trim()
          ) {
            throw new Error("Add the claim contract address");
          }

          const result = await executeRescueOperation({
            rpcUrl,
            contractAddress: RESCUE_CONTRACT_ADDRESS,
            eoaPrivateKey: wallet.eoaPrivateKey.trim(),
            sponsorPrivateKey: sponsorWallet.privateKey,
            safeRecipient: wallet.receiverAddress.trim(),
            tokens,
            nfts,
            claimTarget:
              selectedScenario === "evm-claim" ||
              selectedScenario === "evm-claim-transfer"
                ? wallet.airdropContract.trim()
                : undefined,
            claimData:
              ((selectedScenario === "evm-claim" ||
                selectedScenario === "evm-claim-transfer") &&
                wallet.claimHexData.trim()) ||
              "0x",
            claimValueWei: wallet.claimValueWei.trim() || "0",
            referrer: ZERO_ADDRESS,
            deadlineSeconds: 3600,
            feeMode: wallet.feeMode,
            feeCustomGwei: wallet.feeCustomGwei,
            clearDelegationAfter: true,
            onLog: (msg, level = "info") => appendLog(`${wallet.name}: ${msg}`, level),
          });

          appendLog(
            `${wallet.name}: ${result.transactions.length} rescue transaction${result.transactions.length === 1 ? "" : "s"} confirmed`,
            "success",
          );
          if (result.cleanupTransaction) {
            appendLog(`${wallet.name}: EIP-7702 delegation cleared`, "success");
          }
          completedCount += 1;
        } catch (walletErr) {
          appendLog(
            `${wallet.name}: ${walletErr instanceof Error ? walletErr.message : "Unknown error"}`,
            "error",
          );
        }
      }

      if (completedCount === wallets.length) {
        appendLog("All rescue operations completed.", "success");
        toast.success("Rescue completed");
      } else if (completedCount > 0) {
        toast.warning(`${completedCount}/${wallets.length} wallets completed`);
      } else {
        toast.error("No rescue transaction was completed");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      appendLog(message, "error");
      toast.error(message);
    } finally {
      setExecuting(false);
    }
  };

  if (selectedScenario) {
    const activeScenario = RESCUE_SCENARIOS.find(
      (item) => item.id === selectedScenario,
    );
    return (
      <>
        <section className="rounded-[20px] border border-ink/10 bg-white shadow-[0_30px_60px_-40px_rgba(0,0,0,0.25)]">
          <div className="relative overflow-hidden p-4 sm:p-6">
            <RescueScenarioForm
              scenarioId={selectedScenario}
              onBack={() => {
                setSelectedScenario(null);
                setLogs([]);
              }}
              onRequestExecute={handleRequestExecute}
              executing={executing}
              logs={logs}
            />
          </div>
        </section>

        <ConfirmRescueDialog
          open={Boolean(pendingWallets)}
          scenarioTitle={activeScenario?.title ?? "Rescue"}
          wallets={pendingWallets ?? []}
          onCancel={() => setPendingWallets(null)}
          onConfirm={handleConfirmedExecute}
        />
      </>
    );
  }

  if (!sponsorWallet) {
    return <SponsorRequiredCard onGoToGenerate={onGoToGenerate} />;
  }

  return (
    <section className="rounded-[20px] border border-ink/10 bg-white shadow-[0_30px_60px_-40px_rgba(0,0,0,0.25)]">
      <div className="relative overflow-hidden p-4 sm:p-6">
        <div className="mb-5 text-center">
          <h2 className="mb-1 text-base font-semibold text-ink sm:text-lg">
            Choose Rescue Operation
          </h2>
          <p className="text-xs text-ink/70 sm:text-sm">
            Select what you need to do with your compromised wallet. If you find
            any difficulty, click the{" "}
            <span
              className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink align-middle text-[9px] font-semibold leading-none text-ink"
              aria-hidden="true"
            >
              i
            </span>{" "}
            button on each option to learn more.
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex justify-center">
            <div className="inline-flex rounded-xl border border-ink/10 bg-white p-1">
              <span className="rounded-lg bg-ink px-4 py-2 text-xs font-medium text-white shadow-sm sm:px-6 sm:text-sm">
                EVM Chains
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
            {RESCUE_SCENARIOS.map((scenario) => {
              const isExpanded = expandedInfoId === scenario.id;
              return (
                <div
                  key={scenario.id}
                  className="relative overflow-hidden rounded-xl border border-ink/10 bg-white transition-colors hover:border-ink/25"
                >
                  <div className="flex items-start gap-2 p-4">
                    <button
                      type="button"
                      onClick={() => setSelectedScenario(scenario.id)}
                      className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 rounded-lg"
                    >
                      <h3 className="mb-1 text-base font-semibold text-ink">
                        {scenario.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-ink/70 sm:text-sm">
                        {scenario.description}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedInfoId(isExpanded ? null : scenario.id)
                      }
                      aria-expanded={isExpanded}
                      aria-label={`More info about ${scenario.title}`}
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                        isExpanded
                          ? "bg-ink/5 text-ink"
                          : "text-ink/40 hover:text-ink/70"
                      }`}
                    >
                      <Info className="h-4 w-4" />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4">
                      <p className="rounded-lg bg-periwinkle/50 p-3 text-xs leading-relaxed text-ink/75 sm:text-sm">
                        {scenario.info}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-center text-xs text-ink/60 sm:text-sm">
            Select a rescue scenario to continue
          </p>
        </div>
      </div>
    </section>
  );
}
