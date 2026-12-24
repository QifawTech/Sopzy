export function franchiseErrorMessage(error: unknown, fallback = "Could not load data"): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
}
