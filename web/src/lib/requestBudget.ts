const limits = new WeakMap<Request, number>();

export function attachRequestBudget(
  request: Request,
  budget?: number
): Request {
  if (budget !== undefined &&
      Number.isFinite(budget) &&
      budget >= 0) {
    limits.set(request, budget);
  }
  return request;
}

export function effectiveRequestBudget(
  request: Request,
  savedBudget: number | null
): number | null {
  const limit = limits.get(request);
  if (limit === undefined) return savedBudget;
  return savedBudget === null
    ? limit
    : Math.min(savedBudget, limit);
}
