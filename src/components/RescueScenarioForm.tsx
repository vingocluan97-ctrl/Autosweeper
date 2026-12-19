import { useEffect, useState } from "react";
import { ArrowLeft, Info, Loader2 } from "lucide-react";
import { EVM_NETWORKS, RESCUE_SCENARIOS } from "../lib/config";
import { checkEip7702Support } from "../lib/eip7702";
import { loadSponsorWallet } from "../lib/storage";
import type {
  ExecutionLog,
  NftFormItem,
  RescueScenarioId,
  WalletRescueForm,
  WalletSupportStatus,
} from "../lib/types";
import { isValidCustomGwei } from "../lib/validation";

interface RescueScenarioFormProps {
  scenarioId: RescueScenarioId;
  onBack: () => void;
  onRequestExecute: (wallets: WalletRescueForm[]) => void;
  executing: boolean;
  logs: ExecutionLog[];
}

function createEmptyWallet(index: number, defaultNetwork: string): WalletRescueForm {
  return {
    id: `wallet-${index}`,
    name: `Wallet ${index}`,
    network: defaultNetwork,
    customRpc: "",
    feeMode: "normal",
    feeCustomGwei: "",
    eoaPrivateKey: "",
    receiverAddress: "",
    airdropContract: "",
    claimHexData: "",
    claimValueWei: "",
    tokenContract: "",
    nftList: [{ contract: "", tokenId: "", amount: "1", standard: "1" }],
  };
}

export function RescueScenarioForm({
  scenarioId,
  onBack,
  onRequestExecute,
  executing,
  logs,
}: RescueScenarioFormProps) {
  const sponsorWallet = loadSponsorWallet();
  const scenario = RESCUE_SCENARIOS.find((item) => item.id === scenarioId);
  const defaultNetwork = EVM_NETWORKS[0].name;

  const [wallets, setWallets] = useState<WalletRescueForm[]>([
    createEmptyWallet(1, defaultNetwork),
  ]);
  const [supportMap, setSupportMap] = useState<Record<string, WalletSupportStatus>>({});

  const networkFingerprint = wallets
    .map((w) => `${w.id}:${w.network}:${w.customRpc}`)
    .join("|");

  useEffect(() => {
    let cancelled = false;
    setSupportMap(
      Object.fromEntries(
        wallets.map((wallet) => [
          wallet.id,
          {
            status: "checking",
            chainId: null,
            reason: "Checking EIP-7702 support...",
          },
        ]),
      ),
    );

    const probeAll = async () => {
      await Promise.all(
        wallets.map(async (wallet) => {
          const networkConfig = EVM_NETWORKS.find(
            (item) => item.name === wallet.network,
          );
          const endpoints = wallet.customRpc.trim()
            ? [wallet.customRpc.trim()]
            : (networkConfig?.rpcs ?? []);

          let bestResult:
            | { reachable: boolean; supported: boolean; chainId: number | null; reason: string }
            | undefined;

          for (const rpc of endpoints) {
            const check = await checkEip7702Support(rpc, { timeoutMs: 5000 });
            if (check.reachable && !bestResult) {
              bestResult = check;
            }
            if (check.supported) {
              bestResult = check;
              break;
            }
          }

          if (cancelled) return;

          const nextStatus: WalletSupportStatus = bestResult
            ? {
                status: bestResult.supported ? "supported" : "unsupported",
                chainId: bestResult.chainId,
                reason: bestResult.reason,
              }
            : {
                status: "unreachable",
                chainId: null,
                reason: "Could not reach this network's RPC endpoints",
              };

          setSupportMap((prev) => ({ ...prev, [wallet.id]: nextStatus }));
        }),
      );
    };

    void probeAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [networkFingerprint]);

  const updateWallet = <K extends keyof WalletRescueForm>(
    index: number,
    field: K,
    value: WalletRescueForm[K],
  ) => {
    setWallets((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    );
  };

  const addNft = (walletIndex: number) => {
    setWallets((prev) =>
      prev.map((item, idx) =>
        idx === walletIndex
          ? {
              ...item,
              nftList: [
                ...item.nftList,
                { contract: "", tokenId: "", amount: "1", standard: "1" },
              ],
            }
          : item,
      ),
    );
  };

  const removeNft = (walletIndex: number, nftIndex: number) => {
    setWallets((prev) =>
      prev.map((item, idx) =>
        idx === walletIndex && item.nftList.length > 1
          ? {
              ...item,
              nftList: item.nftList.filter((_, nIdx) => nIdx !== nftIndex),
            }
          : item,
      ),
    );
  };

  const updateNft = <K extends keyof NftFormItem>(
    walletIndex: number,
    nftIndex: number,
    field: K,
    value: NftFormItem[K],
  ) => {
    setWallets((prev) =>
      prev.map((item, idx) => {
        if (idx !== walletIndex) return item;
        return {
          ...item,
          nftList: item.nftList.map((nft, nIdx) =>
            nIdx === nftIndex ? { ...nft, [field]: value } : nft,
          ),
        };
      }),
    );
  };

  const addWallet = () => {
    setWallets((prev) => {
      const nextNum = prev.length + 1;
      return [...prev, createEmptyWallet(nextNum, defaultNetwork)];
    });
  };

  const removeWallet = (index: number) => {
    setWallets((prev) => prev.filter((_, idx) => idx !== index));
  };

  const inputClass =
    "flex h-10 w-full rounded-[12px] border border-ink/15 bg-white px-3 py-2 text-sm text-ink placeholder:text-ink/40 focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink disabled:cursor-not-allowed disabled:opacity-50 transition-colors";
  const labelClass =
    "text-[10px] sm:text-xs font-bold text-ink uppercase tracking-wider";

  const hasUnsupported = wallets.some(
    (wallet) => supportMap[wallet.id]?.status !== "supported",
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to rescue options"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink/15 text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h2 className="text-base font-semibold text-ink sm:text-lg">
            {scenario?.title}
          </h2>
          <p className="text-xs text-ink/70 sm:text-sm">
            {scenario?.description}
          </p>
        </div>
      </div>

      {!sponsorWallet && (
        <div className="rounded-lg border border-ink/15 bg-pastel-peach/60 p-3">
          <div className="flex items-center gap-2 text-ink">
            <Info className="h-4 w-4 shrink-0" />
            <p className="text-xs">
              Generate an EVM sponsor wallet first on the Generate tab.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-amber-600/20 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
        <span className="font-semibold">Review before signing:</span> the rescue
        contract charges 20% on ERC-20 and native assets. NFT transfers have no
        protocol fee. Every transaction is simulated before broadcast and the
        EIP-7702 delegation is cleared automatically afterward.
      </div>

      {wallets.map((wallet, walletIndex) => {
        const support = supportMap[wallet.id];
        const invalidCustomGwei =
          wallet.feeMode === "custom" &&
          wallet.feeCustomGwei.length > 0 &&
          !isValidCustomGwei(wallet.feeCustomGwei);

        return (
          <div
            key={wallet.id}
            className="rounded-xl border border-ink/10 bg-white p-4 sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">{wallet.name}</h3>
              {wallets.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeWallet(walletIndex)}
                  aria-label={`Remove ${wallet.name}`}
                  className="rounded px-2 py-1 text-xs font-medium text-ink/50 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor={`${wallet.id}-network`} className={labelClass}>
                  Network
                </label>
                <select
                  id={`${wallet.id}-network`}
                  value={wallet.network}
                  onChange={(e) =>
                    updateWallet(walletIndex, "network", e.target.value)
                  }
                  className={`${inputClass} mt-1`}
                >
                  {EVM_NETWORKS.map((network) => (
                    <option key={network.key} value={network.name}>
                      {network.name}
                    </option>
                  ))}
                </select>
                {support && (
                  <div
                    className={`mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed ${
                      support.status === "supported"
                        ? "text-green-700"
                        : support.status === "checking"
                          ? "text-ink/55"
                          : "text-amber-700"
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                        support.status === "supported"
                          ? "bg-green-600"
                          : support.status === "checking"
                            ? "animate-pulse bg-ink/40"
                            : "bg-amber-600"
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {support.status === "supported"
                        ? `EIP-7702 ready${support.chainId ? ` · Chain ID ${support.chainId}` : ""}`
                        : support.reason}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor={`${wallet.id}-rpc`} className={labelClass}>
                  Custom RPC (optional)
                </label>
                <input
                  id={`${wallet.id}-rpc`}
                  type="url"
                  value={wallet.customRpc}
                  onChange={(e) =>
                    updateWallet(walletIndex, "customRpc", e.target.value)
                  }
                  placeholder="https://..."
                  className={`${inputClass} mt-1`}
                />
              </div>

              <div>
                <span className={labelClass}>Gas Price</span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "normal", label: "Automatic" },
                      { value: "custom", label: "Custom" },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        updateWallet(walletIndex, "feeMode", option.value)
                      }
                      className={`h-10 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        wallet.feeMode === option.value
                          ? "border-ink bg-pastel-blue/40 text-ink"
                          : "border-ink/15 bg-white text-ink/65 hover:border-ink/30"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                {wallet.feeMode === "custom" && (
                  <div className="mt-2">
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={wallet.feeCustomGwei}
                        onChange={(e) =>
                          updateWallet(
                            walletIndex,
                            "feeCustomGwei",
                            e.target.value,
                          )
                        }
                        placeholder="0.1"
                        aria-label={`Custom gas price in Gwei for ${wallet.name}`}
                        aria-invalid={invalidCustomGwei}
                        className={`${inputClass} pr-16 font-mono tabular-nums ${
                          invalidCustomGwei
                            ? "border-red-500 focus:border-red-500 focus:ring-red-500"
                            : ""
                        }`}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-ink/45">
                        Gwei
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] leading-relaxed ${
                        invalidCustomGwei ? "text-red-600" : "text-ink/55"
                      }`}
                    >
                      {invalidCustomGwei
                        ? "Enter a positive value with no more than 9 decimal places."
                        : "Used as the priority fee; the maximum fee is calculated from the latest network base fee."}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor={`${wallet.id}-pk`} className={labelClass}>
                  Compromised Wallet Private Key
                </label>
                <input
                  id={`${wallet.id}-pk`}
                  type="password"
                  value={wallet.eoaPrivateKey}
                  onChange={(e) =>
                    updateWallet(walletIndex, "eoaPrivateKey", e.target.value)
                  }
                  placeholder="0x..."
                  className={`${inputClass} mt-1 font-mono`}
                />
                <p className="mt-1 text-[11px] leading-relaxed text-ink/55">
                  Used only in this browser to sign the authorization and rescue
                  request. It is never stored by this site.
                </p>
              </div>

              <div>
                <label htmlFor={`${wallet.id}-receiver`} className={labelClass}>
                  Safe Recipient Address
                </label>
                <input
                  id={`${wallet.id}-receiver`}
                  type="text"
                  value={wallet.receiverAddress}
                  onChange={(e) =>
                    updateWallet(walletIndex, "receiverAddress", e.target.value)
                  }
                  placeholder="0x..."
                  className={`${inputClass} mt-1 font-mono`}
                />
              </div>

              {(scenarioId === "evm-transfer" ||
                scenarioId === "evm-claim-transfer") && (
                <div>
                  <label htmlFor={`${wallet.id}-tokens`} className={labelClass}>
                    Token Contract Addresses
                  </label>
                  <input
                    id={`${wallet.id}-tokens`}
                    type="text"
                    value={wallet.tokenContract}
                    onChange={(e) =>
                      updateWallet(walletIndex, "tokenContract", e.target.value)
                    }
                    placeholder="0x... (separate multiple addresses with commas)"
                    className={`${inputClass} mt-1 font-mono`}
                  />
                </div>
              )}

              {(scenarioId === "evm-claim" ||
                scenarioId === "evm-claim-transfer") && (
                <>
                  <div>
                    <label
                      htmlFor={`${wallet.id}-airdrop`}
                      className={labelClass}
                    >
                      Airdrop Contract
                    </label>
                    <input
                      id={`${wallet.id}-airdrop`}
                      type="text"
                      value={wallet.airdropContract}
                      onChange={(e) =>
                        updateWallet(
                          walletIndex,
                          "airdropContract",
                          e.target.value,
                        )
                      }
                      placeholder="0x..."
                      className={`${inputClass} mt-1 font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${wallet.id}-calldata`}
                      className={labelClass}
                    >
                      Claim Hex Data
                    </label>
                    <input
                      id={`${wallet.id}-calldata`}
                      type="text"
                      value={wallet.claimHexData}
                      onChange={(e) =>
                        updateWallet(walletIndex, "claimHexData", e.target.value)
                      }
                      placeholder="0x..."
                      className={`${inputClass} mt-1 font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${wallet.id}-claimval`}
                      className={labelClass}
                    >
                      Claim Value in Wei (optional)
                    </label>
                    <input
                      id={`${wallet.id}-claimval`}
                      type="text"
                      inputMode="numeric"
                      value={wallet.claimValueWei}
                      onChange={(e) =>
                        updateWallet(
                          walletIndex,
                          "claimValueWei",
                          e.target.value,
                        )
                      }
                      placeholder="0"
                      className={`${inputClass} mt-1 font-mono tabular-nums`}
                    />
                  </div>
                </>
              )}

              {scenarioId === "evm-nft" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={labelClass}>NFTs to Rescue</span>
                    <button
                      type="button"
                      onClick={() => addNft(walletIndex)}
                      className="text-[11px] font-semibold text-ink/65 transition-colors hover:text-ink sm:text-xs"
                    >
                      + Add NFT
                    </button>
                  </div>

                  {wallet.nftList.map((nft, nftIndex) => (
                    <div
                      key={`${wallet.id}-nft-${nftIndex}`}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_8rem_7rem_auto] sm:items-end"
                    >
                      <div>
                        <label
                          htmlFor={`${wallet.id}-nft-contract-${nftIndex}`}
                          className={labelClass}
                        >
                          NFT Contract Address
                        </label>
                        <input
                          id={`${wallet.id}-nft-contract-${nftIndex}`}
                          type="text"
                          value={nft.contract}
                          onChange={(e) =>
                            updateNft(
                              walletIndex,
                              nftIndex,
                              "contract",
                              e.target.value,
                            )
                          }
                          placeholder="0x..."
                          aria-label={`NFT Contract Address ${nftIndex + 1}`}
                          className={`${inputClass} mt-1 font-mono`}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`${wallet.id}-nft-id-${nftIndex}`}
                          className={labelClass}
                        >
                          Token ID
                        </label>
                        <input
                          id={`${wallet.id}-nft-id-${nftIndex}`}
                          type="text"
                          value={nft.tokenId}
                          onChange={(e) =>
                            updateNft(
                              walletIndex,
                              nftIndex,
                              "tokenId",
                              e.target.value,
                            )
                          }
                          placeholder="Token ID"
                          aria-label={`NFT Token ID ${nftIndex + 1}`}
                          className={`${inputClass} mt-1 font-mono tabular-nums`}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`${wallet.id}-nft-std-${nftIndex}`}
                          className={labelClass}
                        >
                          Standard
                        </label>
                        <select
                          id={`${wallet.id}-nft-std-${nftIndex}`}
                          value={nft.standard}
                          onChange={(e) =>
                            updateNft(
                              walletIndex,
                              nftIndex,
                              "standard",
                              e.target.value as "1" | "2",
                            )
                          }
                          aria-label={`NFT Standard ${nftIndex + 1}`}
                          className={`${inputClass} mt-1`}
                        >
                          <option value="1">ERC-721</option>
                          <option value="2">ERC-1155</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`${wallet.id}-nft-amt-${nftIndex}`}
                          className={labelClass}
                        >
                          Amount
                        </label>
                        <input
                          id={`${wallet.id}-nft-amt-${nftIndex}`}
                          type="text"
                          inputMode="numeric"
                          value={nft.amount}
                          disabled={nft.standard === "1"}
                          onChange={(e) =>
                            updateNft(
                              walletIndex,
                              nftIndex,
                              "amount",
                              e.target.value,
                            )
                          }
                          placeholder="1"
                          aria-label={`NFT Amount ${nftIndex + 1}`}
                          className={`${inputClass} mt-1 font-mono tabular-nums`}
                        />
                      </div>

                      {wallet.nftList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeNft(walletIndex, nftIndex)}
                          aria-label={`Remove NFT ${nftIndex + 1}`}
                          className="h-10 shrink-0 rounded px-2 text-base font-medium text-ink/40 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={addWallet}
        className="w-full rounded-xl border border-dashed border-ink/20 py-2.5 text-sm font-medium text-ink/65 transition-colors hover:border-ink/40 hover:text-ink"
      >
        + Add Another Wallet
      </button>

      {logs.length > 0 && (
        <div
          className="max-h-48 overflow-y-auto rounded-xl border border-ink/10 bg-ink/[0.03] p-3 font-mono text-xs"
          aria-live="polite"
        >
          {logs.map((entry, idx) => (
            <div
              key={`${idx}-${entry.message}`}
              className={`py-0.5 ${
                entry.type === "error"
                  ? "text-red-600"
                  : entry.type === "success"
                    ? "text-green-700"
                    : entry.type === "warning"
                      ? "text-amber-700"
                      : entry.type === "header"
                        ? "font-bold text-ink"
                        : "text-ink/70"
              }`}
            >
              {entry.message}
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onRequestExecute(wallets)}
        disabled={executing || !sponsorWallet || hasUnsupported}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
      >
        {executing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Executing...
          </>
        ) : (
          `Review & Execute (${wallets.length} wallet${wallets.length > 1 ? "s" : ""})`
        )}
      </button>
    </div>
  );
}
