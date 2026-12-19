import type { DashboardTab, EvmNetwork, RescueScenario } from "./types";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
export const DOMAIN_NAME = "testclaimWeb";
export const DOMAIN_VERSION = "1";
export const DEFAULT_DEADLINE_SECONDS = 3600;
export const DEFAULT_RPC_TIMEOUT_MS = 8000;

export const EVM_NETWORKS: EvmNetwork[] = [
  {
    key: "ethereum",
    name: "Ethereum Mainnet",
    rpcs: [
      "https://ethereum-rpc.publicnode.com",
      "https://eth-mainnet.public.blastapi.io",
    ],
    nativeToken: "ETH",
  },
  {
    key: "base",
    name: "Base Mainnet",
    rpcs: [
      "https://base-rpc.publicnode.com",
      "https://mainnet.base.org",
    ],
    nativeToken: "ETH",
  },
  {
    key: "arbitrum",
    name: "Arbitrum Mainnet",
    rpcs: [
      "https://arbitrum-one-rpc.publicnode.com",
      "https://arbitrum-one.public.blastapi.io",
    ],
    nativeToken: "ETH",
  },
  {
    key: "bsc",
    name: "BSC Mainnet",
    rpcs: [
      "https://bsc-dataseed.bnbchain.org",
      "https://bsc-dataseed1.defibit.io",
    ],
    nativeToken: "BNB",
  },
  {
    key: "optimism",
    name: "Optimism Mainnet",
    rpcs: [
      "https://optimism-rpc.publicnode.com",
      "https://mainnet.optimism.io",
    ],
    nativeToken: "ETH",
  },
  {
    key: "polygon",
    name: "Polygon Mainnet",
    rpcs: [
      "https://polygon-bor-rpc.publicnode.com",
      "https://polygon.gateway.tenderly.co",
    ],
    nativeToken: "POL",
  },
  {
    key: "monad",
    name: "Monad Mainnet",
    rpcs: [
      "https://rpc.monad.xyz",
      "https://rpc1.monad.xyz",
    ],
    nativeToken: "MON",
  },
  {
    key: "plume",
    name: "Plume Mainnet",
    rpcs: [
      "https://rpc.plume.org",
      "https://plume.drpc.org",
    ],
    nativeToken: "PLUME",
  },
  {
    key: "megaeth",
    name: "MegaETH Mainnet",
    rpcs: [
      "https://mainnet.megaeth.com/rpc",
      "https://rpc-megaeth-mainnet.globalstake.io",
    ],
    nativeToken: "ETH",
  },
  {
    key: "hyperevm",
    name: "HyperEVM Mainnet",
    rpcs: [
      "https://rpc.hyperliquid.xyz/evm",
      "https://rpc.hypurrscan.io",
    ],
    nativeToken: "HYPE",
  },
  {
    key: "sei",
    name: "Sei Mainnet",
    rpcs: [
      "https://evm-rpc.sei-apis.com",
      "https://sei.drpc.org",
    ],
    nativeToken: "SEI",
  },
  {
    key: "ink",
    name: "Ink Mainnet",
    rpcs: [
      "https://rpc-gel.inkonchain.com",
      "https://ink.drpc.org",
    ],
    nativeToken: "ETH",
  },
  {
    key: "unichain",
    name: "Unichain Mainnet",
    rpcs: [
      "https://mainnet.unichain.org",
      "https://unichain-rpc.publicnode.com",
    ],
    nativeToken: "ETH",
  },
  {
    key: "berachain",
    name: "Berachain Mainnet",
    rpcs: [
      "https://rpc.berachain.com",
      "https://berachain-rpc.publicnode.com",
    ],
    nativeToken: "BERA",
  },
  {
    key: "plasma",
    name: "Plasma Mainnet",
    rpcs: [
      "https://rpc.plasma.to",
      "https://plasma.drpc.org",
    ],
    nativeToken: "XPL",
  },
  {
    key: "somnia",
    name: "Somnia Mainnet",
    rpcs: [
      "https://api.infra.mainnet.somnia.network",
      "https://somnia-rpc.publicnode.com",
    ],
    nativeToken: "SOMI",
  },
];

export const RESCUE_SCENARIOS: RescueScenario[] = [
  {
    id: "evm-claim-transfer",
    title: "Claim & Transfer",
    description: "Claim airdrop and instantly transfer to a safe wallet",
    info: "Claims your airdrop and instantly moves the tokens to your safe wallet, all in one transaction so drainers can't steal them first.",
    category: "evm",
  },
  {
    id: "evm-transfer",
    title: "Transfer Tokens",
    description: "Move ERC-20 tokens to a safe wallet",
    info: "Transfer undrained ERC-20 tokens from your compromised wallet to a safe address.",
    category: "evm",
  },
  {
    id: "evm-nft",
    title: "Rescue NFTs",
    description: "Transfer or mint NFTs from compromised wallet",
    info: "Transfer undrained NFTs or mints new NFTs from compromised wallet and sends them to safe receiver wallet address in single tx.",
    category: "evm",
  },
  {
    id: "evm-claim",
    title: "Contract Interaction",
    description: "Send transaction without transferring assets",
    info: "Sends any transaction to a smart contract without transferring tokens. For example, if you have staked tokens with a cooldown period, you need to send an unstake transaction first. No tokens are received yet, but the cooldown starts. This is perfect for that.",
    category: "evm",
  },
];

export const TAB_TO_QUERY: Record<DashboardTab, string> = {
  generator: "generate",
  batch: "rescue",
  withdraw: "withdraw",
};

export const QUERY_TO_TAB: Record<string, DashboardTab> = {
  generate: "generator",
  rescue: "batch",
  withdraw: "withdraw",
};
