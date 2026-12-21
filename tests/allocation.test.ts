import { describe, expect, it } from "vitest";
import { planAllocation, nextCursor } from "../src/lib/allocation";

const state = (entries: [number, { active: boolean; remainingQuota: number }][]) => new Map(entries);

const allFresh = state([
  [1, { active: true, remainingQuota: 10 }],
  [2, { active: true, remainingQuota: 10 }],
  [3, { active: true, remainingQuota: 10 }],
  [4, { active: true, remainingQuota: 10 }],
]);

describe("planAllocation", () => {
  it("always includes the mandatory provider and fills the rest from the pool", () => {
    const plan = planAllocation({
      mandatoryProviderIds: [1],
      poolProviderIds: [2, 3, 4],
      lastProviderId: null,
      providerState: allFresh,
      seats: 3,
    });
    expect(plan.pendingReason).toBeNull();
    expect(plan.providerIds).toEqual([1, 2, 3]);
  });

  it("rotates the pool instead of repeating the same pair", () => {
    const first = planAllocation({
      mandatoryProviderIds: [1],
      poolProviderIds: [2, 3, 4],
      lastProviderId: null,
      providerState: allFresh,
      seats: 3,
    });
    const second = planAllocation({
      mandatoryProviderIds: [1],
      poolProviderIds: [2, 3, 4],
      lastProviderId: nextCursor(first, [2, 3, 4], null),
      providerState: allFresh,
      seats: 3,
    });
    expect(first.providerIds).toEqual([1, 2, 3]);
    expect(second.providerIds).toEqual([1, 4, 2]);
  });

  it("skips a pool provider that is out of quota", () => {
    const plan = planAllocation({
      mandatoryProviderIds: [1],
      poolProviderIds: [2, 3, 4],
      lastProviderId: null,
      providerState: state([
        [1, { active: true, remainingQuota: 10 }],
        [2, { active: true, remainingQuota: 0 }],
        [3, { active: true, remainingQuota: 4 }],
        [4, { active: true, remainingQuota: 4 }],
      ]),
      seats: 3,
    });
    expect(plan.providerIds).toEqual([1, 3, 4]);
  });

  it("marks the lead pending when a mandatory provider is exhausted", () => {
    const plan = planAllocation({
      mandatoryProviderIds: [1, 4],
      poolProviderIds: [2, 3, 5, 6, 7, 8],
      lastProviderId: null,
      providerState: state([
        [1, { active: true, remainingQuota: 3 }],
        [4, { active: true, remainingQuota: 0 }],
        [2, { active: true, remainingQuota: 10 }],
      ]),
      seats: 3,
    });
    expect(plan.providerIds).toEqual([]);
    expect(plan.pendingReason).toContain("mandatory provider 4");
  });

  it("marks the lead pending when the pool cannot fill every seat", () => {
    const plan = planAllocation({
      mandatoryProviderIds: [1],
      poolProviderIds: [2, 3, 4],
      lastProviderId: null,
      providerState: state([
        [1, { active: true, remainingQuota: 5 }],
        [2, { active: true, remainingQuota: 0 }],
        [3, { active: true, remainingQuota: 0 }],
        [4, { active: false, remainingQuota: 5 }],
      ]),
      seats: 3,
    });
    expect(plan.providerIds).toEqual([]);
    expect(plan.pendingReason).toContain("only 1 of 3 seats");
  });

  it("never assigns the same provider twice", () => {
    const plan = planAllocation({
      mandatoryProviderIds: [1, 4],
      poolProviderIds: [1, 4, 2],
      lastProviderId: null,
      providerState: allFresh,
      seats: 3,
    });
    expect(new Set(plan.providerIds).size).toBe(plan.providerIds.length);
  });
});
