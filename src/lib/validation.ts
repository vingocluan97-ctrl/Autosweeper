import { getAddress, isAddress, isHexString, parseUnits } from "ethers";
import { ZERO_ADDRESS } from "./config";
import type {
  NormalizedNftItem,
  RescueMethodName,
  RescueScenarioId,
  WithdrawFeeMode,
} from "./types";

export const CONTRACT_ERROR_MESSAGES: Record<string, string> = {
  InvalidRecipient: "Safe recipient is invalid",
  InvalidToken: "A token contract address is invalid",
  InvalidClaimTarget: "Claim target is invalid",
  InvalidNFT: "An NFT entry is invalid",
  SelfRecipient: "Safe recipient cannot be the compromised wallet",
  TooManyTokens: "The contract accepts at most 50 tokens",
  TooManyNFTs: "The contract accepts at most 50 NFTs",
  InvalidSignature: "The EIP-712 rescue signature was rejected",
  SignatureExpired: "The rescue signature expired before execution",
  ClaimFailed: "The claim contract call reverted",
  TransferFailed: "An asset or native transfer failed",
  NoBalance: "No configured asset balance was found",
  Unauthorized: "The contract rejected the execution context",
  ContractPaused: "The rescue contract is paused",
  AccountIsBlocked: "This compromised wallet is blocked",
  NotDelegatedTotestclaim: "The EIP-7702 delegation was not applied",
  Reentrancy: "The contract blocked a reentrant call",
};

export function getMethodForScenario(
  scenarioId: RescueScenarioId,
): RescueMethodName {
  if (scenarioId === "evm-nft") return "moveNFT";
  if (scenarioId === "evm-transfer") return "moveERC20";
  return "rescue";
}

export function parseTokenList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function isValidCustomGwei(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || !/^\d+(\.\d{1,9})?$/.test(trimmed)) return false;
  try {
    return parseUnits(trimmed, "gwei") > 0n;
  } catch {
    return false;
  }
}

export function isValidRpcUrl(value: string): boolean {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

export function validatePrivateKey(value: string, label: string): string {
  const normalized = String(value ?? "").trim();
  if (!/^0x[0-9a-f]{64}$/i.test(normalized)) {
    throw new Error(`${label} must be a 32-byte 0x-prefixed private key`);
  }
  return normalized;
}

export function validateAddress(
  value: string,
  label: string,
  allowZero = false,
): string {
  const normalized = String(value ?? "").trim();
  if (!isAddress(normalized)) {
    throw new Error(`${label} is not a valid address`);
  }
  const checksummed = getAddress(normalized);
  if (!allowZero && checksummed === ZERO_ADDRESS) {
    throw new Error(`${label} cannot be the zero address`);
  }
  return checksummed;
}

export function normalizeUniqueTokens(tokens: string[]): string[] {
  const validated = tokens.map((token, index) =>
    validateAddress(token, `Token ${index + 1}`),
  );
  return [...new Set(validated)];
}

export function normalizeNftItems(
  items: Array<{
    token?: string;
    tokenId?: string | number | bigint;
    amount?: string | number | bigint;
    standard?: string | number;
  }>,
): NormalizedNftItem[] {
  return items.map((item, index) => {
    const standard = Number(item?.standard ?? 1);
    if (standard !== 1 && standard !== 2) {
      throw new Error(`NFT ${index + 1} standard must be ERC-721 or ERC-1155`);
    }

    let tokenId: bigint;
    let amount: bigint;
    try {
      tokenId = BigInt(item?.tokenId ?? "");
      amount = BigInt(item?.amount ?? 1);
    } catch {
      throw new Error(`NFT ${index + 1} token ID or amount is invalid`);
    }

    if (tokenId < 0n) {
      throw new Error(`NFT ${index + 1} token ID is invalid`);
    }
    if (standard === 2 && amount <= 0n) {
      throw new Error(`NFT ${index + 1} ERC-1155 amount must be greater than zero`);
    }

    return {
      token: validateAddress(item?.token ?? "", `NFT ${index + 1} contract`),
      tokenId,
      amount: standard === 1 ? 1n : amount,
      standard,
    };
  });
}

export function validateHexData(value: string, label: string): string {
  const normalized = String(value ?? "0x").trim() || "0x";
  if (!isHexString(normalized)) {
    throw new Error(`${label} must be valid hex data`);
  }
  return normalized;
}

export function validateNonNegativeInt(
  value: string,
  label: string,
  fallback: bigint = 0n,
): bigint {
  const normalized = String(value ?? "").trim();
  if (!normalized) return fallback;
  try {
    const parsed = BigInt(normalized);
    if (parsed < 0n) throw new Error("negative");
    return parsed;
  } catch {
    throw new Error(`${label} must be a non-negative integer`);
  }
}

export function formatDelegationCode(contractAddress: string): string {
  return `0xef0100${contractAddress.slice(2)}`.toLowerCase();
}

export function scaleFeeByWithdrawMode(
  baseFeeWei: bigint,
  mode: WithdrawFeeMode,
): bigint {
  if (mode === "turbo") return (baseFeeWei * 150n) / 100n;
  if (mode === "fast") return (baseFeeWei * 120n) / 100n;
  return baseFeeWei;
}

export function extractErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const err = error as { message?: unknown; error?: { message?: unknown } };
    if (typeof err.message === "string") return err.message;
    if (typeof err.error?.message === "string") return err.error.message;
  }
  return String(error ?? "Unknown RPC error");
}

export function parseChainIdHex(hex: unknown): bigint {
  if (typeof hex !== "string" || !/^0x[0-9a-f]+$/i.test(hex)) {
    throw new Error("RPC returned an invalid chain ID");
  }
  return BigInt(hex);
}
