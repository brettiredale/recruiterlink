import assert from "node:assert/strict";
import { test } from "node:test";
import { assessImport, copyKey } from "../data/import-quality.ts";

test("failed source reads and guessed services cannot describe an agency", () => {
  for (const text of [
    "The provided website content is for an unrelated bakery.",
    "Based on the scraped content, this appears to be a food company.",
    "The domain is parked at a registrar.",
    "The site has a 500 error message.",
    "Based on the company name, it likely places nurses.",
    "The firm’s specific details are not publicly available.",
    "This website does not appear to be for a recruitment agency.",
  ]) {
    const result = assessImport("example", text);
    assert.equal(result.failed, true, text);
    assert.equal(result.description, null);
  }
});

test("keep concrete hiring information and remove unsupported estimates", () => {
  const info = "Our team places chefs in restaurants across Wales.";
  const result = assessImport("example", info + " The firm has annual revenue of £2 million.");
  assert.equal(result.description, info);
  assert.equal(result.failed, false);
  assert.equal(assessImport("example", "The company has 100 employees.").description, null);
});

test("short descriptions, multilingual text and legitimate specialist terms survive", () => {
  for (const text of [
    "We support graduates without access to career networks.",
    "We recruit finance directors to drive revenue growth.",
    "Nous recrutons des infirmiers pour les hôpitaux de Lyon.",
    "We place architects under construction industry contracts.",
    "We recruit web developers, website content writers and database administrators.",
  ]) {
    assert.equal(assessImport("example", text).description, text);
  }
});

test("duplicate signatures bind to the agency and release when the wording changes", () => {
  const key = copyKey("abc", "Hello, world.");
  assert.equal(copyKey("abc", "HELLO WORLD"), key);
  assert.notEqual(copyKey("abc", "Hello again"), key);
  assert.notEqual(copyKey("other", "Hello, world."), key);
});
