type Tranche = {
  amountMinor: bigint;
  effectiveAt: Date;
};

type Allocation = Tranche & {
  releases: readonly Tranche[];
};

const zero = BigInt(0);

export function allocationPayments(allocations: readonly Allocation[], asOf: Date) {
  return allocations.flatMap(({ amountMinor, effectiveAt, releases }) => [
    { amountMinor, effectiveAt },
    ...releases.map((release) => ({ ...release, amountMinor: -release.amountMinor })),
  ]).filter(({ effectiveAt }) => effectiveAt <= asOf)
    .map(({ amountMinor, effectiveAt }) => ({ amountMinor, bookedAt: effectiveAt }));
}

export function planAllocation(tranches: readonly Tranche[], amountMinor: bigint) {
  if (amountMinor <= zero) return null;
  const plan: Tranche[] = [];
  let remaining = amountMinor;
  for (const tranche of tranches) {
    const used = tranche.amountMinor < remaining ? tranche.amountMinor : remaining;
    plan.push({ ...tranche, amountMinor: used });
    remaining -= used;
    if (remaining === zero) return plan;
  }
  return null;
}

export function availableTranches(
  amountMinor: bigint,
  bookedAt: Date,
  allocations: readonly Allocation[],
  returns: readonly Tranche[],
  asOf: Date,
) {
  // Group same-day corrections before consuming funds. A transfer between
  // obligations on that day leaves no interval with two active allocations.
  const changes = new Map<number, { released: bigint; allocated: bigint; returned: bigint }>();
  const register = (tranche: Tranche, kind: "released" | "allocated" | "returned") => {
    if (tranche.effectiveAt > asOf) return;
    const timestamp = tranche.effectiveAt.getTime();
    const change = changes.get(timestamp) ?? { released: zero, allocated: zero, returned: zero };
    change[kind] += tranche.amountMinor;
    changes.set(timestamp, change);
  };
  register({ amountMinor, effectiveAt: bookedAt }, "released");
  for (const allocation of allocations) {
    register(allocation, "allocated");
    for (const release of allocation.releases) register(release, "released");
  }
  for (const returned of returns) register(returned, "returned");

  const tranches: Tranche[] = [];
  const consume = (amount: bigint, latestFirst: boolean) => {
    while (amount > zero) {
      const index = latestFirst ? tranches.length - 1 : 0;
      const tranche = tranches[index];
      if (!tranche) throw new Error("Istoricul depășește suma disponibilă a încasării.");
      if (tranche.amountMinor > amount) {
        tranche.amountMinor -= amount;
        return;
      }
      amount -= tranche.amountMinor;
      tranches.splice(index, 1);
    }
  };
  for (const [timestamp, { released, allocated, returned }] of [...changes].sort(([a], [b]) => a - b)) {
    if (released > zero) tranches.push({ amountMinor: released, effectiveAt: new Date(timestamp) });
    consume(allocated, true);
    consume(returned, false);
  }
  return tranches;
}

export function planReturn(tranches: readonly Tranche[], amountMinor: bigint, debitBookedAt: Date) {
  const plan = planAllocation(tranches, amountMinor);
  if (!plan) return null;
  const availableAt = plan[plan.length - 1].effectiveAt;
  return { amountMinor, effectiveAt: availableAt > debitBookedAt ? availableAt : debitBookedAt };
}

export function distributePayment(
  amountMinor: bigint,
  obligations: readonly { id: string; periodStart: Date; capacity: bigint }[],
  explicitMonth: string | undefined,
  newestFirst: boolean,
) {
  const priority = (period: Date) => period.toISOString().slice(0, 7) === explicitMonth ? 0 : 1;
  const ordered = [...obligations].sort((left, right) =>
    priority(left.periodStart) - priority(right.periodStart)
    || (newestFirst ? -1 : 1) * (left.periodStart.getTime() - right.periodStart.getTime())
    || left.id.localeCompare(right.id),
  );
  const plan: { id: string; amountMinor: bigint }[] = [];
  let available = amountMinor;
  for (const item of ordered) {
    if (available <= zero) break;
    if (item.capacity <= zero) continue;
    const allocated = available < item.capacity ? available : item.capacity;
    plan.push({ id: item.id, amountMinor: allocated });
    available -= allocated;
  }
  return plan;
}
