import {
  AbiCoder,
  Contract,
  FetchRequest,
  Interface,
  JsonRpcProvider,
  SigningKey,
  Wallet,
  concat,
  formatEther,
  id,
  isHexString,
  keccak256,
  parseUnits,
  solidityPacked,
} from "ethers";
import {
  DEFAULT_DEADLINE_SECONDS,
  DOMAIN_NAME,
  DOMAIN_VERSION,
  ZERO_ADDRESS,
} from "./config";
import { RESCUE_CONTRACT_ADDRESS } from "./rescueAbi";
import type {
  GasFeeMode,
  LogLevel,
  NormalizedNftItem,
} from "./types";
import {
  CONTRACT_ERROR_MESSAGES,
  formatDelegationCode,
  isValidRpcUrl,
  normalizeNftItems,
  normalizeUniqueTokens,
  validateAddress,
  validateHexData,
  validateNonNegativeInt,
  validatePrivateKey,
} from "./validation";

const RUNTIME_ABI = [
  "function NAME() view returns (string)",
  "function VERSION() view returns (string)",
  "function paused() view returns (bool)",
  "function blocked(address account) view returns (bool)",
  "function feeWallet() view returns (address)",
  "function getNonce(address account, address sponsor) view returns (uint256)",
  "function moveERC20(address account, address safeRecipient, address[] tokens, address referrer, uint256 deadline, bytes signature)",
  "function moveNFT(address account, address safeRecipient, tuple(address token, uint256 tokenId, uint256 amount, uint8 standard)[] nfts, address referrer, uint256 deadline, bytes signature)",
  "function rescue(address account, tuple(address safeRecipient, address[] tokens, tuple(address token, uint256 tokenId, uint256 amount, uint8 standard)[] nfts, address claimTarget, bytes claimData, address referrer, uint256 deadline) req, bytes signature) payable",
  "error InvalidRecipient()",
  "error InvalidToken()",
  "error InvalidClaimTarget()",
  "error InvalidNFT()",
  "error SelfRecipient()",
  "error TooManyTokens()",
  "error TooManyNFTs()",
  "error InvalidSignature()",
  "error SignatureExpired()",
  "error ClaimFailed()",
  "error TransferFailed()",
  "error NoBalance()",
  "error ExecuteFailed(bytes reason)",
  "error Unauthorized()",
  "error ContractPaused()",
  "error AccountIsBlocked()",
  "error NotDelegatedTotestclaim()",
  "error Reentrancy()",
];

const runtimeInterface = new Interface(RUNTIME_ABI);
const abiCoder = AbiCoder.defaultAbiCoder();

const EIP712_DOMAIN_TYPEHASH = id(
  "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)",
);
const DOMAIN_NAME_HASH = id(DOMAIN_NAME);
const DOMAIN_VERSION_HASH = id(DOMAIN_VERSION);
const TRANSFER_TOKEN_TYPEHASH = id(
  "TransferToken(address safeRecipient,bytes32 tokensHash,address feeWallet,address referrer,address testclaim,address sponsor,uint256 nonce,uint256 deadline)",
);
const NFT_ITEM_TYPEHASH = id(
  "NFTItem(address token,uint256 tokenId,uint256 amount,uint8 standard)",
);
const MOVE_NFT_TYPEHASH = id(
  "MoveNFT(address safeRecipient,bytes32 nftsHash,address referrer,address testclaim,address sponsor,uint256 nonce,uint256 deadline)NFTItem(address token,uint256 tokenId,uint256 amount,uint8 standard)",
);
const RESCUE_TYPEHASH = id(
  "Rescue(address safeRecipient,bytes32 tokensHash,bytes32 nftsHash,address claimTarget,bytes32 claimDataHash,uint256 claimValue,address feeWallet,address referrer,address testclaim,address sponsor,uint256 nonce,uint256 deadline)NFTItem(address token,uint256 tokenId,uint256 amount,uint8 standard)",
);

export function createProvider(rpcUrl: string): JsonRpcProvider {
  const req = new FetchRequest(String(rpcUrl).trim());
  req.timeout = 20000;
  return new JsonRpcProvider(req);
}

function decodeTxError(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const err = error as {
      data?: unknown;
      info?: { error?: { data?: unknown; message?: string } };
      error?: { data?: unknown };
      receipt?: { revertReason?: unknown };
      shortMessage?: string;
      reason?: string;
      message?: string;
    };
    const candidates = [
      err.data,
      err.info?.error?.data,
      err.error?.data,
      err.receipt?.revertReason,
    ];
    for (const candidate of candidates) {
      const hex =
        typeof candidate === "string"
          ? candidate
          : typeof (candidate as { data?: unknown } | null)?.data === "string"
            ? ((candidate as { data: string }).data)
            : null;
      if (hex && isHexString(hex)) {
        try {
          const parsed = runtimeInterface.parseError(hex);
          if (parsed) {
            return CONTRACT_ERROR_MESSAGES[parsed.name] ?? parsed.name;
          }
        } catch {
          // Continue to fallback message extraction
        }
      }
    }
    if (typeof err.shortMessage === "string") return err.shortMessage;
    if (typeof err.reason === "string") return err.reason;
    if (typeof err.info?.error?.message === "string") {
      return err.info.error.message;
    }
    if (typeof err.message === "string") return err.message;
  }
  return "Unknown transaction error";
}

function hashTokens(tokens: string[]): string {
  return keccak256(solidityPacked(["address[]"], [tokens]));
}

function hashNfts(nfts: NormalizedNftItem[]): string {
  const encoded = nfts.map((item) =>
    keccak256(
      abiCoder.encode(
        ["bytes32", "address", "uint256", "uint256", "uint8"],
        [NFT_ITEM_TYPEHASH, item.token, item.tokenId, item.amount, item.standard],
      ),
    ),
  );
  return keccak256(concat(encoded));
}

function computeDomainSeparator(
  chainId: bigint,
  verifyingContract: string,
): string {
  return keccak256(
    abiCoder.encode(
      ["bytes32", "bytes32", "bytes32", "uint256", "address"],
      [
        EIP712_DOMAIN_TYPEHASH,
        DOMAIN_NAME_HASH,
        DOMAIN_VERSION_HASH,
        chainId,
        verifyingContract,
      ],
    ),
  );
}

function computeDigest(
  chainId: bigint,
  verifyingContract: string,
  structHash: string,
): string {
  return keccak256(
    concat(["0x1901", computeDomainSeparator(chainId, verifyingContract), structHash]),
  );
}

function signDigestLocally(wallet: Wallet, digest: string): string {
  const signature = wallet.signingKey.sign(digest).serialized;
  if (SigningKey.recoverPublicKey(digest, signature) !== wallet.signingKey.publicKey) {
    throw new Error("Failed to verify the rescue signature locally");
  }
  return signature;
}

function signMoveErc20(params: {
  chainId: bigint;
  accountWallet: Wallet;
  safeRecipient: string;
  tokens: string[];
  feeWallet: string;
  referrer: string;
  contractAddress: string;
  sponsor: string;
  nonce: bigint;
  deadline: bigint;
}): string {
  const structHash = keccak256(
    abiCoder.encode(
      [
        "bytes32",
        "address",
        "bytes32",
        "address",
        "address",
        "address",
        "address",
        "uint256",
        "uint256",
      ],
      [
        TRANSFER_TOKEN_TYPEHASH,
        params.safeRecipient,
        hashTokens(params.tokens),
        params.feeWallet,
        params.referrer,
        params.contractAddress,
        params.sponsor,
        params.nonce,
        params.deadline,
      ],
    ),
  );
  return signDigestLocally(
    params.accountWallet,
    computeDigest(params.chainId, params.accountWallet.address, structHash),
  );
}

function signMoveNft(params: {
  chainId: bigint;
  accountWallet: Wallet;
  safeRecipient: string;
  nfts: NormalizedNftItem[];
  referrer: string;
  contractAddress: string;
  sponsor: string;
  nonce: bigint;
  deadline: bigint;
}): string {
  const structHash = keccak256(
    abiCoder.encode(
      [
        "bytes32",
        "address",
        "bytes32",
        "address",
        "address",
        "address",
        "uint256",
        "uint256",
      ],
      [
        MOVE_NFT_TYPEHASH,
        params.safeRecipient,
        hashNfts(params.nfts),
        params.referrer,
        params.contractAddress,
        params.sponsor,
        params.nonce,
        params.deadline,
      ],
    ),
  );
  return signDigestLocally(
    params.accountWallet,
    computeDigest(params.chainId, params.accountWallet.address, structHash),
  );
}

function signRescue(params: {
  chainId: bigint;
  accountWallet: Wallet;
  request: {
    safeRecipient: string;
    tokens: string[];
    nfts: NormalizedNftItem[];
    claimTarget: string;
    claimData: string;
    referrer: string;
    deadline: bigint;
  };
  claimValue: bigint;
  feeWallet: string;
  contractAddress: string;
  sponsor: string;
  nonce: bigint;
}): string {
  const structHash = keccak256(
    abiCoder.encode(
      [
        "bytes32",
        "address",
        "bytes32",
        "bytes32",
        "address",
        "bytes32",
        "uint256",
        "address",
        "address",
        "address",
        "address",
        "uint256",
        "uint256",
      ],
      [
        RESCUE_TYPEHASH,
        params.request.safeRecipient,
        hashTokens(params.request.tokens),
        hashNfts(params.request.nfts),
        params.request.claimTarget,
        keccak256(params.request.claimData),
        params.claimValue,
        params.feeWallet,
        params.request.referrer,
        params.contractAddress,
        params.sponsor,
        params.nonce,
        params.request.deadline,
      ],
    ),
  );
  return signDigestLocally(
    params.accountWallet,
    computeDigest(params.chainId, params.accountWallet.address, structHash),
  );
}

async function isDelegatedTo(
  provider: JsonRpcProvider,
  accountAddress: string,
  contractAddress: string,
): Promise<boolean> {
  const code = await provider.getCode(accountAddress);
  return code.toLowerCase() === formatDelegationCode(contractAddress);
}

async function getGasFees(
  provider: JsonRpcProvider,
  feeMode: GasFeeMode,
  feeCustomGwei: string,
): Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }> {
  const feeData = await provider.getFeeData();
  if (feeMode === "custom") {
    const priorityFee = parseUnits(String(feeCustomGwei || "0").trim(), "gwei");
    if (priorityFee <= 0n) {
      throw new Error("Custom gas fee must be greater than zero");
    }
    const latestBlock = await provider.getBlock("latest");
    const baseFee = latestBlock?.baseFeePerGas ?? feeData.gasPrice ?? 0n;
    return {
      maxPriorityFeePerGas: priorityFee,
      maxFeePerGas: baseFee * 2n + priorityFee,
    };
  }
  if (feeData.maxFeePerGas != null && feeData.maxPriorityFeePerGas != null) {
    return {
      maxFeePerGas: feeData.maxFeePerGas,
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
    };
  }
  if (feeData.gasPrice != null) {
    return {
      maxFeePerGas: feeData.gasPrice,
      maxPriorityFeePerGas: feeData.gasPrice,
    };
  }
  throw new Error("RPC did not return usable EIP-1559 fee data");
}

async function simulateAndSend(params: {
  provider: JsonRpcProvider;
  sponsorWallet: Wallet;
  transaction: Record<string, unknown>;
  feeMode: GasFeeMode;
  feeCustomGwei: string;
  onLog?: (message: string, level?: LogLevel) => void;
  label: string;
}): Promise<{ hash: string }> {
  const fees = await getGasFees(
    params.provider,
    params.feeMode,
    params.feeCustomGwei,
  );
  const txToEstimate = {
    ...params.transaction,
    ...fees,
    from: params.sponsorWallet.address,
  };

  let estimatedGas: bigint;
  try {
    estimatedGas = await params.provider.estimateGas(txToEstimate);
  } catch (err) {
    throw new Error(`${params.label} simulation failed: ${decodeTxError(err)}`);
  }

  const gasLimit = (estimatedGas * 120n) / 100n + 10000n;
  const maxFee = fees.maxFeePerGas;
  const txValue =
    typeof params.transaction.value === "bigint"
      ? params.transaction.value
      : 0n;
  const requiredBalance = txValue + gasLimit * maxFee;
  const sponsorBalance = await params.provider.getBalance(
    params.sponsorWallet.address,
  );
  if (maxFee > 0n && sponsorBalance < requiredBalance) {
    throw new Error(
      `Sponsor balance is too low. Required up to ${formatEther(requiredBalance)} native token`,
    );
  }

  params.onLog?.(
    `${params.label}: simulation passed · gas ${estimatedGas.toString()}`,
    "success",
  );

  const { from: _omitFrom, ...txToSend } = txToEstimate;
  void _omitFrom;
  const sent = await params.sponsorWallet.sendTransaction({
    ...txToSend,
    gasLimit,
  });
  params.onLog?.(`${params.label}: sent ${sent.hash}`, "info");
  const receipt = await sent.wait(1);
  if (!receipt || receipt.status !== 1) {
    throw new Error(`${params.label} reverted onchain (${sent.hash})`);
  }
  params.onLog?.(
    `${params.label}: confirmed in block ${receipt.blockNumber}`,
    "success",
  );
  return { hash: sent.hash };
}

async function clearDelegation(params: {
  provider: JsonRpcProvider;
  accountWallet: Wallet;
  sponsorWallet: Wallet;
  chainId: bigint;
  feeMode: GasFeeMode;
  feeCustomGwei: string;
  onLog?: (message: string, level?: LogLevel) => void;
}): Promise<{ hash: string }> {
  const nonce = await params.provider.getTransactionCount(
    params.accountWallet.address,
    "pending",
  );
  const auth = await params.accountWallet.authorize({
    address: ZERO_ADDRESS,
    chainId: params.chainId,
    nonce,
  });
  return simulateAndSend({
    provider: params.provider,
    sponsorWallet: params.sponsorWallet,
    transaction: {
      type: 4,
      to: params.accountWallet.address,
      value: 0n,
      data: "0x",
      authorizationList: [auth],
    },
    feeMode: params.feeMode,
    feeCustomGwei: params.feeCustomGwei,
    onLog: params.onLog,
    label: "Clear EIP-7702 delegation",
  });
}

async function verifyRescueContract(
  rpcUrl: string,
  contractAddress: string,
): Promise<{
  chainId: bigint;
  paused: boolean;
  feeWallet: string;
}> {
  const provider = createProvider(rpcUrl);
  const network = await provider.getNetwork();
  const code = await provider.getCode(contractAddress);
  if (code === "0x") {
    throw new Error(`Rescue contract is not deployed on chain ${network.chainId}`);
  }
  const contract = new Contract(contractAddress, RUNTIME_ABI, provider);
  const [name, version, paused, feeWallet] = await Promise.all([
    contract.NAME(),
    contract.VERSION(),
    contract.paused(),
    contract.feeWallet(),
  ]);
  if (name !== DOMAIN_NAME || version !== DOMAIN_VERSION) {
    throw new Error(
      `Unexpected rescue contract identity (${String(name)} v${String(version)})`,
    );
  }
  return {
    chainId: network.chainId,
    paused: Boolean(paused),
    feeWallet: String(feeWallet),
  };
}

export interface ExecuteRescueParams {
  rpcUrl: string;
  contractAddress?: string;
  eoaPrivateKey: string;
  sponsorPrivateKey: string;
  safeRecipient: string;
  tokens?: string[];
  nfts?: Array<{
    token: string;
    tokenId: string;
    amount: string;
    standard: number;
  }>;
  claimTarget?: string;
  claimData?: string;
  claimValueWei?: string;
  referrer?: string;
  deadlineSeconds?: number;
  feeMode?: GasFeeMode;
  feeCustomGwei?: string;
  clearDelegationAfter?: boolean;
  onLog?: (message: string, level?: LogLevel) => void;
}

export async function executeRescueOperation(params: ExecuteRescueParams) {
  const {
    rpcUrl,
    contractAddress = RESCUE_CONTRACT_ADDRESS,
    eoaPrivateKey,
    sponsorPrivateKey,
    safeRecipient,
    tokens = [],
    nfts = [],
    claimTarget,
    claimData = "0x",
    claimValueWei = "0",
    referrer = ZERO_ADDRESS,
    deadlineSeconds = DEFAULT_DEADLINE_SECONDS,
    feeMode = "normal",
    feeCustomGwei = "",
    clearDelegationAfter = true,
    onLog,
  } = params;

  if (!isValidRpcUrl(rpcUrl)) {
    throw new Error("A valid HTTP(S) RPC URL is required");
  }

  const validContract = validateAddress(contractAddress, "Rescue contract");
  const validEoaKey = validatePrivateKey(eoaPrivateKey, "Compromised wallet key");
  const validSponsorKey = validatePrivateKey(
    sponsorPrivateKey,
    "Sponsor wallet key",
  );
  const provider = createProvider(rpcUrl);
  const accountWallet = new Wallet(validEoaKey, provider);
  const sponsorWallet = new Wallet(validSponsorKey, provider);
  const validRecipient = validateAddress(safeRecipient, "Safe recipient");
  const validReferrer = validateAddress(referrer, "Referrer", true);
  const validTokens = normalizeUniqueTokens(tokens);
  const validNfts = normalizeNftItems(nfts);
  const validClaimTarget = claimTarget
    ? validateAddress(claimTarget, "Claim target")
    : null;
  const validClaimData = validateHexData(claimData, "Claim calldata");
  const validClaimValue = validateNonNegativeInt(claimValueWei, "Claim value");

  if (accountWallet.address === sponsorWallet.address) {
    throw new Error("Sponsor and compromised wallet must be different addresses");
  }
  if (validRecipient === accountWallet.address) {
    throw new Error("Safe recipient cannot be the compromised wallet");
  }
  if (!validClaimTarget && validTokens.length === 0 && validNfts.length === 0) {
    throw new Error("Add at least one token, NFT, or claim interaction");
  }
  if (!validClaimTarget && validClaimValue !== 0n) {
    throw new Error("Claim value requires a claim target");
  }

  const verification = await verifyRescueContract(rpcUrl, validContract);
  if (verification.paused) {
    throw new Error("The rescue contract is paused");
  }

  const chainId = verification.chainId;
  const contract = new Contract(validContract, RUNTIME_ABI, provider);
  const isBlocked = await contract.blocked(accountWallet.address);
  if (isBlocked) {
    throw new Error("This compromised wallet is blocked by the rescue contract");
  }

  onLog?.(`Connected to chain ${chainId.toString()}`, "success");
  onLog?.(`Compromised wallet: ${accountWallet.address}`, "info");
  onLog?.(`Sponsor wallet: ${sponsorWallet.address}`, "info");
  onLog?.(
    "Contract fee: 20% on ERC-20 and native assets; NFTs have no fee",
    "warning",
  );

  if (!Number.isFinite(deadlineSeconds) || deadlineSeconds < 60) {
    throw new Error("Signature deadline must be at least 60 seconds");
  }
  const deadline = BigInt(
    Math.floor(Date.now() / 1000) + Math.floor(deadlineSeconds),
  );

  const steps: Array<{
    method: "moveERC20" | "moveNFT" | "rescue";
    tokens: string[];
    nfts: NormalizedNftItem[];
  }> = [];

  if (validClaimTarget) {
    steps.push({ method: "rescue", tokens: validTokens, nfts: validNfts });
  } else {
    if (validTokens.length > 0) {
      steps.push({ method: "moveERC20", tokens: validTokens, nfts: [] });
    }
    if (validNfts.length > 0) {
      steps.push({ method: "moveNFT", tokens: [], nfts: validNfts });
    }
  }

  const transactions: Array<{ method: string; hash: string }> = [];
  let cleanupTransaction: string | null = null;

  try {
    for (const step of steps) {
      const [nonce, feeWallet] = await Promise.all([
        contract.getNonce(accountWallet.address, sponsorWallet.address) as Promise<bigint>,
        contract.feeWallet() as Promise<string>,
      ]);

      let calldata: string;
      let txValue = 0n;

      if (step.method === "moveERC20") {
        const signature = signMoveErc20({
          chainId,
          accountWallet,
          safeRecipient: validRecipient,
          tokens: step.tokens,
          feeWallet,
          referrer: validReferrer,
          contractAddress: validContract,
          sponsor: sponsorWallet.address,
          nonce,
          deadline,
        });
        calldata = runtimeInterface.encodeFunctionData("moveERC20", [
          accountWallet.address,
          validRecipient,
          step.tokens,
          validReferrer,
          deadline,
          signature,
        ]);
      } else if (step.method === "moveNFT") {
        const signature = signMoveNft({
          chainId,
          accountWallet,
          safeRecipient: validRecipient,
          nfts: step.nfts,
          referrer: validReferrer,
          contractAddress: validContract,
          sponsor: sponsorWallet.address,
          nonce,
          deadline,
        });
        calldata = runtimeInterface.encodeFunctionData("moveNFT", [
          accountWallet.address,
          validRecipient,
          step.nfts,
          validReferrer,
          deadline,
          signature,
        ]);
      } else {
        const request = {
          safeRecipient: validRecipient,
          tokens: step.tokens,
          nfts: step.nfts,
          claimTarget: validClaimTarget!,
          claimData: validClaimData,
          referrer: validReferrer,
          deadline,
        };
        const signature = signRescue({
          chainId,
          accountWallet,
          request,
          claimValue: validClaimValue,
          feeWallet,
          contractAddress: validContract,
          sponsor: sponsorWallet.address,
          nonce,
        });
        calldata = runtimeInterface.encodeFunctionData("rescue", [
          accountWallet.address,
          request,
          signature,
        ]);
        txValue = validClaimValue;
      }

      const alreadyDelegated = await isDelegatedTo(
        provider,
        accountWallet.address,
        validContract,
      );
      const txPayload: Record<string, unknown> = {
        to: validContract,
        data: calldata,
        value: txValue,
      };
      if (!alreadyDelegated) {
        const authNonce = await provider.getTransactionCount(
          accountWallet.address,
          "pending",
        );
        const authorization = await accountWallet.authorize({
          address: validContract,
          chainId,
          nonce: authNonce,
        });
        txPayload.type = 4;
        txPayload.authorizationList = [authorization];
      }

      const result = await simulateAndSend({
        provider,
        sponsorWallet,
        transaction: txPayload,
        feeMode,
        feeCustomGwei,
        onLog,
        label: step.method,
      });
      transactions.push({ method: step.method, hash: result.hash });
    }
  } catch (err) {
    if (clearDelegationAfter) {
      try {
        if (await isDelegatedTo(provider, accountWallet.address, validContract)) {
          await clearDelegation({
            provider,
            accountWallet,
            sponsorWallet,
            chainId,
            feeMode,
            feeCustomGwei,
            onLog,
          });
        }
      } catch (cleanupErr) {
        onLog?.(
          `Automatic delegation cleanup failed: ${decodeTxError(cleanupErr)}`,
          "warning",
        );
      }
    }
    throw err;
  }

  if (
    clearDelegationAfter &&
    (await isDelegatedTo(provider, accountWallet.address, validContract))
  ) {
    try {
      const cleanup = await clearDelegation({
        provider,
        accountWallet,
        sponsorWallet,
        chainId,
        feeMode,
        feeCustomGwei,
        onLog,
      });
      cleanupTransaction = cleanup.hash;
    } catch (cleanupErr) {
      onLog?.(
        `Assets were processed, but automatic delegation cleanup failed: ${decodeTxError(cleanupErr)}`,
        "warning",
      );
    }
  }

  return {
    success: true,
    chainId,
    account: accountWallet.address,
    sponsor: sponsorWallet.address,
    safeRecipient: validRecipient,
    contractAddress: validContract,
    transactions,
    cleanupTransaction,
  };
}
