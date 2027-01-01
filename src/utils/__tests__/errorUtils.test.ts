import { describe, expect, it } from "vitest";
import {
  getUserFriendlyError,
  isVoiUnauthorizedDepositSimulateError,
  VOI_UNAUTHORIZED_DEPOSIT_MESSAGE,
} from "../errorUtils";

const voiBDepositAuthorityError =
  "transaction LEPXY4IGZU2XTAXUWDSYI35HOUOM2DNXAWZNTAVUA3BCMTW6J5OA: logic eval error: assert failed pc=5929. Details: app=47139781, pc=5929, opcodes=btoi; swap; assert";

const voiADepositAuthorityError =
  "transaction AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA: logic eval error: assert failed pc=5929. Details: app=47139778, pc=5929, opcodes=btoi; swap; assert";

describe("isVoiUnauthorizedDepositSimulateError", () => {
  it("matches the Voi B pool deposit-authority assert", () => {
    expect(isVoiUnauthorizedDepositSimulateError(voiBDepositAuthorityError)).toBe(
      true
    );
    expect(
      isVoiUnauthorizedDepositSimulateError(new Error(voiBDepositAuthorityError))
    ).toBe(true);
  });

  it("matches the Voi A pool deposit-authority assert", () => {
    expect(isVoiUnauthorizedDepositSimulateError(voiADepositAuthorityError)).toBe(
      true
    );
  });

  it("does not match a different pool, pc, or opcode window", () => {
    expect(
      isVoiUnauthorizedDepositSimulateError(
        "transaction ABC: logic eval error: assert failed pc=5929. Details: app=3333688282, pc=5929, opcodes=btoi; swap; assert"
      )
    ).toBe(false);
    expect(
      isVoiUnauthorizedDepositSimulateError(
        "transaction ABC: logic eval error: assert failed pc=5931. Details: app=47139781, pc=5931, opcodes=dup; assert"
      )
    ).toBe(false);
    expect(
      isVoiUnauthorizedDepositSimulateError(
        "logic eval error: assert failed pc=886. Details: app=3220125024, opcodes=intc_0 // 0; ==; assert"
      )
    ).toBe(false);
  });
});

describe("getUserFriendlyError deposit authority", () => {
  it("rewrites the Voi deposit-authority simulation failure", () => {
    expect(getUserFriendlyError(new Error(voiBDepositAuthorityError))).toBe(
      VOI_UNAUTHORIZED_DEPOSIT_MESSAGE
    );
    expect(getUserFriendlyError(voiADepositAuthorityError)).toBe(
      VOI_UNAUTHORIZED_DEPOSIT_MESSAGE
    );
    expect(getUserFriendlyError(VOI_UNAUTHORIZED_DEPOSIT_MESSAGE)).toBe(
      VOI_UNAUTHORIZED_DEPOSIT_MESSAGE
    );
  });
});
