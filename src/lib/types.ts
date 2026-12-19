export interface SponsorWallet {
  address: string;
  privateKey: string;
  mnemonic: string;
}

export interface EvmNetwork {
  key: string;
  name: string;
  rpcs: string[];
  nativeToken: string;
}

export type RescueScenarioId =
  | "evm-claim-transfer"
  | "evm-transfer"
  | "evm-nft"
  | "evm-claim";

export type RescueMethodName = "moveERC20" | "moveNFT" | "rescue";

export interface RescueScenario {
  id: RescueScenarioId;
  title: string;
  description: string;
  info: string;
  category: "evm";
}

export type GasFeeMode = "normal" | "custom";

export type WithdrawFeeMode = "normal" | "fast" | "turbo";

export type NftStandard = "1" | "2";

export interface NftFormItem {
  contract: string;
  tokenId: string;
  amount: string;
  standard: NftStandard;
}

export interface NormalizedNftItem {
  token: string;
  tokenId: bigint;
  amount: bigint;
  standard: 1 | 2;
}

export interface WalletRescueForm {
  id: string;
  name: string;
  network: string;
  customRpc: string;
  feeMode: GasFeeMode;
  feeCustomGwei: string;
  eoaPrivateKey: string;
  receiverAddress: string;
  airdropContract: string;
  claimHexData: string;
  claimValueWei: string;
  tokenContract: string;
  nftList: NftFormItem[];
}

export type Eip7702StatusState = "checking" | "supported" | "unsupported" | "unreachable";

export interface Eip7702CheckResult {
  reachable: boolean;
  supported: boolean;
  chainId: number | null;
  chainIdHex: string | null;
  reason: string;
  error?: string;
}

export interface WalletSupportStatus {
  status: Eip7702StatusState;
  chainId: number | null;
  reason: string;
}

export type LogLevel = "info" | "success" | "warning" | "error" | "header";

export interface ExecutionLog {
  message: string;
  type: LogLevel;
}

export type DashboardTab = "generator" | "batch" | "withdraw";
