import { DEFAULT_RPC_TIMEOUT_MS, ZERO_ADDRESS } from "./config";
import type { Eip7702CheckResult } from "./types";
import { extractErrorMessage, isValidRpcUrl, parseChainIdHex } from "./validation";

const UNSUPPORTED_MARKERS = [
  "transaction type not supported",
  "unsupported transaction type",
  "unknown transaction type",
  "unrecognized transaction type",
  "type 0x4 not supported",
  "type 4 not supported",
  "unknown field authorizationlist",
  "unrecognized field authorizationlist",
  "authorizationlist is not supported",
  "authorization list is not supported",
];

const RECOGNIZED_MARKERS = [
  "authorization",
  "auth list",
  "eip-7702",
  "eip7702",
  "delegation",
  "invalid signature",
  "invalid y parity",
  "invalid chain id",
];

async function rpcCall<T>(
  rpcUrl: string,
  method: string,
  params: unknown[],
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method,
        params,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`RPC HTTP ${response.status}`);
    }
    const payload = (await response.json()) as {
      result?: T;
      error?: { message?: string; code?: number; data?: unknown };
    };
    if (payload?.error) {
      const err = new Error(payload.error.message || "RPC request failed");
      throw err;
    }
    if (!("result" in payload)) {
      throw new Error("RPC response does not contain a result");
    }
    return payload.result as T;
  } finally {
    clearTimeout(timer);
  }
}

async function latestBlockHasType4(
  rpcUrl: string,
  timeoutMs: number,
): Promise<boolean> {
  try {
    const block = await rpcCall<{ transactions?: Array<{ type?: string }> } | null>(
      rpcUrl,
      "eth_getBlockByNumber",
      ["latest", true],
      timeoutMs,
    );
    return Boolean(
      block?.transactions?.some(
        (tx) => tx?.type === "0x4" || tx?.type === "0x04",
      ),
    );
  } catch {
    return false;
  }
}

async function probeAuthorizationSupport(
  rpcUrl: string,
  chainIdHex: string,
  timeoutMs: number,
): Promise<{ supported: boolean; conclusive: boolean; reason: string }> {
  const dummyAuthorization = [
    {
      chainId: chainIdHex,
      address: ZERO_ADDRESS,
      nonce: "0x0",
      yParity: "0x0",
      r: "0x1",
      s: "0x1",
    },
  ];
  try {
    await rpcCall(
      rpcUrl,
      "eth_estimateGas",
      [
        {
          type: "0x4",
          from: ZERO_ADDRESS,
          to: ZERO_ADDRESS,
          value: "0x0",
          data: "0x",
          authorizationList: dummyAuthorization,
        },
      ],
      timeoutMs,
    );
    return {
      supported: true,
      conclusive: true,
      reason: "RPC accepted an EIP-7702 transaction envelope",
    };
  } catch (err) {
    const message = extractErrorMessage(err).toLowerCase();
    if (UNSUPPORTED_MARKERS.some((marker) => message.includes(marker))) {
      return {
        supported: false,
        conclusive: true,
        reason: "RPC rejected EIP-7702 transaction type 0x04",
      };
    }
    if (RECOGNIZED_MARKERS.some((marker) => message.includes(marker))) {
      return {
        supported: true,
        conclusive: true,
        reason: "RPC recognized the EIP-7702 authorization fields",
      };
    }
    return {
      supported: false,
      conclusive: false,
      reason: `RPC response was inconclusive: ${extractErrorMessage(err)}`,
    };
  }
}

export async function checkEip7702Support(
  rpcUrl: string,
  options: { timeoutMs?: number } = {},
): Promise<Eip7702CheckResult> {
  const timeoutMs = Number.isFinite(options.timeoutMs)
    ? Math.max(1000, Number(options.timeoutMs))
    : DEFAULT_RPC_TIMEOUT_MS;

  if (!isValidRpcUrl(rpcUrl)) {
    return {
      reachable: false,
      supported: false,
      chainId: null,
      chainIdHex: null,
      reason: "RPC URL must start with http:// or https://",
      error: "Invalid RPC URL",
    };
  }

  const trimmed = rpcUrl.trim();
  try {
    const chainIdHex = await rpcCall<string>(
      trimmed,
      "eth_chainId",
      [],
      timeoutMs,
    );
    const chainId = Number(parseChainIdHex(chainIdHex));
    const probe = await probeAuthorizationSupport(trimmed, chainIdHex, timeoutMs);
    if (!probe.conclusive && (await latestBlockHasType4(trimmed, timeoutMs))) {
      return {
        reachable: true,
        supported: true,
        chainId,
        chainIdHex,
        reason: "A recent block contains an EIP-7702 type-0x04 transaction",
      };
    }
    return {
      reachable: true,
      supported: probe.supported,
      chainId,
      chainIdHex,
      reason: probe.reason,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    const reason = isAbort
      ? `RPC did not respond within ${timeoutMs}ms`
      : extractErrorMessage(err);
    return {
      reachable: false,
      supported: false,
      chainId: null,
      chainIdHex: null,
      reason,
      error: reason,
    };
  }
}

export async function selectReachableRpc(
  rpcs: string[],
  timeoutMs = 4000,
): Promise<string> {
  for (const rpc of rpcs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await fetch(rpc, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_chainId",
          params: [],
        }),
        signal: controller.signal,
      });
      return rpc;
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }
  return rpcs[0];
}
