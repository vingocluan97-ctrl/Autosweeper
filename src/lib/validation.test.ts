import test from "node:test";
import assert from "node:assert/strict";
import { RESCUE_ABI, RESCUE_CONTRACT_ADDRESS, RESCUE_FUNCTION_COUNT } from "./rescueAbi";
import {
  formatDelegationCode,
  getMethodForScenario,
  isValidCustomGwei,
  isValidRpcUrl,
  normalizeNftItems,
  normalizeUniqueTokens,
  parseChainIdHex,
  parseTokenList,
  scaleFeeByWithdrawMode,
  validateAddress,
  validateHexData,
  validateNonNegativeInt,
  validatePrivateKey,
} from "./validation";

test("rescue ABI metadata matches expected contract", () => {
  assert.equal(
    RESCUE_CONTRACT_ADDRESS,
    "0x5773303a580ebb18179aae36dc36d29d4604469c",
  );
  assert.equal(RESCUE_FUNCTION_COUNT, 35);
  assert.equal(RESCUE_ABI.length, 67);
});

test("getMethodForScenario maps scenarios to contract methods", () => {
  assert.equal(getMethodForScenario("evm-nft"), "moveNFT");
  assert.equal(getMethodForScenario("evm-transfer"), "moveERC20");
  assert.equal(getMethodForScenario("evm-claim"), "rescue");
  assert.equal(getMethodForScenario("evm-claim-transfer"), "rescue");
});

test("parseTokenList splits commas, whitespace, and semicolons", () => {
  assert.deepEqual(parseTokenList("0xaaa, 0xbbb;0xccc\n0xddd"), [
    "0xaaa",
    "0xbbb",
    "0xccc",
    "0xddd",
  ]);
  assert.deepEqual(parseTokenList("   "), []);
});

test("isValidCustomGwei accepts positive decimals up to 9 places", () => {
  assert.equal(isValidCustomGwei("0.1"), true);
  assert.equal(isValidCustomGwei("12.123456789"), true);
  assert.equal(isValidCustomGwei("0"), false);
  assert.equal(isValidCustomGwei("-1"), false);
  assert.equal(isValidCustomGwei(""), false);
  assert.equal(isValidCustomGwei("1.1234567890"), false);
  assert.equal(isValidCustomGwei("abc"), false);
});

test("isValidRpcUrl accepts only http(s) URLs", () => {
  assert.equal(isValidRpcUrl("https://ethereum-rpc.publicnode.com"), true);
  assert.equal(isValidRpcUrl("http://localhost:8545"), true);
  assert.equal(isValidRpcUrl("wss://example.com"), false);
  assert.equal(isValidRpcUrl(""), false);
});

test("validatePrivateKey enforces 32-byte 0x-prefixed hex", () => {
  const validKey = "0x" + "a".repeat(64);
  assert.equal(validatePrivateKey(` ${validKey} `, "Key"), validKey);
  assert.throws(() => validatePrivateKey("0x1234", "Key"));
  assert.throws(() => validatePrivateKey("a".repeat(64), "Key"));
});

test("validateAddress checksums valid addresses and rejects zero by default", () => {
  const addr = "0x5773303a580ebb18179aae36dc36d29d4604469c";
  assert.equal(
    validateAddress(addr, "Contract"),
    "0x5773303A580ebB18179AAE36dC36d29d4604469c",
  );
  assert.throws(() =>
    validateAddress("0x0000000000000000000000000000000000000000", "Recipient"),
  );
  assert.equal(
    validateAddress("0x0000000000000000000000000000000000000000", "Referrer", true),
    "0x0000000000000000000000000000000000000000",
  );
});

test("normalizeUniqueTokens deduplicates equivalent addresses", () => {
  const lower = "0x5773303a580ebb18179aae36dc36d29d4604469c";
  const upper = "0x5773303A580EBB18179AAE36DC36D29D4604469C";
  const result = normalizeUniqueTokens([lower, upper]);
  assert.equal(result.length, 1);
  assert.equal(result[0], "0x5773303A580ebB18179AAE36dC36d29d4604469c");
});

test("normalizeNftItems forces amount=1 for ERC-721 and validates ERC-1155", () => {
  const normalized = normalizeNftItems([
    {
      token: "0x5773303a580ebb18179aae36dc36d29d4604469c",
      tokenId: "42",
      amount: "99",
      standard: "1",
    },
    {
      token: "0x5773303a580ebb18179aae36dc36d29d4604469c",
      tokenId: "7",
      amount: "5",
      standard: "2",
    },
  ]);
  assert.equal(normalized[0].amount, 1n);
  assert.equal(normalized[1].amount, 5n);
  assert.throws(() =>
    normalizeNftItems([
      {
        token: "0x5773303a580ebb18179aae36dc36d29d4604469c",
        tokenId: "7",
        amount: "0",
        standard: "2",
      },
    ]),
  );
});

test("validateHexData and validateNonNegativeInt handle empty defaults", () => {
  assert.equal(validateHexData("", "Calldata"), "0x");
  assert.equal(validateHexData("0x1234", "Calldata"), "0x1234");
  assert.throws(() => validateHexData("0xzz", "Calldata"));
  assert.equal(validateNonNegativeInt("", "Value"), 0n);
  assert.equal(validateNonNegativeInt("1000", "Value"), 1000n);
  assert.throws(() => validateNonNegativeInt("-5", "Value"));
});

test("formatDelegationCode builds EIP-7702 0xef0100 prefix", () => {
  assert.equal(
    formatDelegationCode(RESCUE_CONTRACT_ADDRESS),
    "0xef01005773303a580ebb18179aae36dc36d29d4604469c",
  );
});

test("scaleFeeByWithdrawMode applies expected multipliers", () => {
  assert.equal(scaleFeeByWithdrawMode(100n, "normal"), 100n);
  assert.equal(scaleFeeByWithdrawMode(100n, "fast"), 120n);
  assert.equal(scaleFeeByWithdrawMode(100n, "turbo"), 150n);
});

test("parseChainIdHex parses hex chain IDs and rejects invalid values", () => {
  assert.equal(parseChainIdHex("0x1"), 1n);
  assert.equal(parseChainIdHex("0x2105"), 8453n);
  assert.throws(() => parseChainIdHex("8453"));
});
