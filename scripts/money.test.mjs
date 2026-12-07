import assert from "node:assert/strict";
import { test } from "node:test";
import { formatKoboAsNaira, koboToNairaInput, nairaToKobo } from "../src/features/supermarket/money.ts";

test("500 naira remains 50,000 kobo across product input and display formatting", () => {
  const storedKobo = nairaToKobo("500");
  assert.equal(storedKobo, 50_000);
  assert.equal(koboToNairaInput(storedKobo), "500.00");
  assert.equal(nairaToKobo(koboToNairaInput(storedKobo)), 50_000);
  assert.equal(formatKoboAsNaira(storedKobo), "₦500.00");
  assert.equal(formatKoboAsNaira(storedKobo, 0), "₦500");
});
