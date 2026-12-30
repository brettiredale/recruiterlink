import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MIN_AGENCIES_TO_INDEX,
  isAgencyIndexable,
  isCountryIndexable,
  isUnclaimedImport,
  isCityIndexable,
  isCitySpecialismIndexable,
  isPagedListIndexable,
  robotsRule,
} from "../indexability.ts";

test("cities are indexable from three agencies", () => {
  assert.equal(MIN_AGENCIES_TO_INDEX, 3);
  assert.equal(isCityIndexable(0), false);
  assert.equal(isCityIndexable(2), false);
  assert.equal(isCityIndexable(3), true);
  assert.equal(isCityIndexable(3794), true);
});

test("city + specialism pages need an indexable city, three agencies and a real specialism", () => {
  const ok = { cityAgencyCount: 73, pairAgencyCount: 14, specialismSlug: "information-technology" };
  assert.equal(isCitySpecialismIndexable(ok), true);
  assert.equal(isCitySpecialismIndexable({ ...ok, pairAgencyCount: 3 }), true);
  assert.equal(isCitySpecialismIndexable({ ...ok, pairAgencyCount: 2 }), false);
  assert.equal(isCitySpecialismIndexable({ ...ok, cityAgencyCount: 2, pairAgencyCount: 2 }), false);
  assert.equal(isCitySpecialismIndexable({ ...ok, specialismSlug: "human-resources" }), false);
  assert.equal(isCitySpecialismIndexable({ ...ok, specialismSlug: "consulting-advisory" }), false);
});

test("only the first page of a list is indexable", () => {
  assert.equal(isPagedListIndexable(1, true), true);
  assert.equal(isPagedListIndexable(1, false), false);
  assert.equal(isPagedListIndexable(2, true), false);
});

test("before launch nothing is indexed or followed", () => {
  assert.deepEqual(robotsRule(true, false), { index: false, follow: false });
  assert.deepEqual(robotsRule(false, false), { index: false, follow: false });
});

test("after launch thin pages are noindex but their links are followed", () => {
  assert.deepEqual(robotsRule(true, true), { index: true, follow: true });
  assert.deepEqual(robotsRule(false, true), { index: false, follow: true });
});

test("a country needs enough listings for a comparison", () => {
  assert.equal(isCountryIndexable(2), false);
  assert.equal(isCountryIndexable(3), true);
});

test("a filter must narrow the list, even when both counts clear the minimum", () => {
  const filter = { cityAgencyCount: 4, pairAgencyCount: 4, specialismSlug: "legal" };
  assert.equal(isCitySpecialismIndexable(filter), false);
  assert.equal(isCitySpecialismIndexable({ ...filter, pairAgencyCount: 5 }), false);
  assert.equal(isCitySpecialismIndexable({ ...filter, pairAgencyCount: 3 }), true);
});

test("hide generated introductions on unclaimed imports only", () => {
  assert.equal(isUnclaimedImport({ legacy_slug: "old", is_claimed: false }), true);
  assert.equal(isUnclaimedImport({ legacy_slug: "old", is_claimed: true }), false);
  assert.equal(isUnclaimedImport({ legacy_slug: null, is_claimed: false }), false);
});

test("profiles must have a location, web address and meaningful visible text", () => {
  const agency = { cityId: 17, website: "https://example.com", description: "a".repeat(80) };
  assert.equal(isAgencyIndexable(agency), true);
  assert.equal(isAgencyIndexable({ ...agency, duplicateCopy: true }), false);
  assert.equal(isAgencyIndexable({ ...agency, cityId: null }), false);
  for (const website of [null, "bad-url", "https://", "ftp://example.com"]) {
    assert.equal(isAgencyIndexable({ ...agency, website }), false);
  }
  for (const description of [null, "<p>" + "a".repeat(79) + "</p>", "a" + " ".repeat(80) + "b"]) {
    assert.equal(isAgencyIndexable({ ...agency, description }), false);
  }
});
