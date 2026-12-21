import type { AllocationInput, AllocationPlan } from "./types";

/**
 * Pure allocation planner. No database access, so it can be unit tested.
 *
 * Rules:
 *  - mandatory providers are always included (they must have quota and be active);
 *  - the remaining seats rotate through the pool, starting after the provider
 *    that received the previous seat (a persistent round robin);
 *  - a provider that is inactive or out of quota is skipped;
 *  - if the plan cannot be completed the lead is not partially allocated: it is
 *    returned as pending with a reason instead.
 */
export function planAllocation(input: AllocationInput): AllocationPlan {
  const { mandatoryProviderIds, poolProviderIds, lastProviderId, providerState, seats } = input;
  const chosen: number[] = [];
  const blocked: string[] = [];

  for (const providerId of mandatoryProviderIds) {
    const state = providerState.get(providerId);
    if (!state) {
      blocked.push(`provider ${providerId} is missing from the provider table`);
      continue;
    }
    if (!state.active) {
      blocked.push(`mandatory provider ${providerId} is inactive`);
      continue;
    }
    if (state.remainingQuota <= 0) {
      blocked.push(`mandatory provider ${providerId} has used its full monthly quota`);
      continue;
    }
    chosen.push(providerId);
  }

  if (blocked.length > 0) {
    return { providerIds: [], pendingReason: blocked.join("; ") };
  }

  const remainingSeats = seats - chosen.length;
  if (remainingSeats <= 0) {
    return { providerIds: chosen, pendingReason: null };
  }

  const startIndex = lastProviderId === null ? 0 : poolProviderIds.indexOf(lastProviderId) + 1;
  const rotated = [
    ...poolProviderIds.slice(startIndex >= 0 ? startIndex : 0),
    ...poolProviderIds.slice(0, startIndex >= 0 ? startIndex : 0),
  ];

  for (const providerId of rotated) {
    if (chosen.length >= seats) break;
    if (chosen.includes(providerId)) continue;
    const state = providerState.get(providerId);
    if (!state || !state.active || state.remainingQuota <= 0) continue;
    chosen.push(providerId);
  }

  if (chosen.length < seats) {
    return {
      providerIds: [],
      pendingReason:
        `only ${chosen.length} of ${seats} seats could be filled for this service: ` +
        `every remaining provider in the pool is inactive or out of quota`,
    };
  }

  return { providerIds: chosen, pendingReason: null };
}

/** Round-robin cursor update: the next seat starts after the last chosen pool provider. */
export function nextCursor(plan: AllocationPlan, poolProviderIds: number[], previous: number | null): number | null {
  const lastFromPool = [...plan.providerIds].reverse().find((id) => poolProviderIds.includes(id));
  return lastFromPool ?? previous;
}
