/**
 * DorkFi HTTP origins.
 *
 * Algorand reads go to the Algorand facade. Voi reads go to the Voi facade.
 * Unscoped callers fan out and merge. Each origin is network-only; do not
 * source Voi rows from the Algorand origin.
 */

export const DORKFI_ALGORAND_API_DEFAULT_ORIGIN =
  "https://dorkfi.algorand.api.nautilus.sh";
export const DORKFI_VOI_API_DEFAULT_ORIGIN =
  "https://dorkfi.voi.api.nautilus.sh";

/** @deprecated Use DORKFI_ALGORAND_API_DEFAULT_ORIGIN. Kept for existing imports. */
export const DORKFI_EXPRESS_API_DEFAULT_ORIGIN = DORKFI_ALGORAND_API_DEFAULT_ORIGIN;

export const DORKFI_VOI_NETWORK = "voi-mainnet";
export const DORKFI_ALGORAND_NETWORK = "algorand-mainnet";

function trimOrigin(raw: unknown, fallback: string): string {
  const value = typeof raw === "string" ? raw.trim().replace(/\/+$/, "") : "";
  return value || fallback;
}

export function dorkfiAlgorandApiBaseUrl(
  raw: unknown = import.meta.env.VITE_DORKFI_API_URL
): string {
  return trimOrigin(raw, DORKFI_ALGORAND_API_DEFAULT_ORIGIN);
}

/** @deprecated Use dorkfiAlgorandApiBaseUrl. */
export function dorkfiExpressApiBaseUrl(
  raw: unknown = import.meta.env.VITE_DORKFI_API_URL
): string {
  return dorkfiAlgorandApiBaseUrl(raw);
}

export function dorkfiVoiApiBaseUrl(
  raw: unknown = import.meta.env.VITE_DORKFI_VOI_API_URL
): string {
  return trimOrigin(raw, DORKFI_VOI_API_DEFAULT_ORIGIN);
}

export function isVoiDorkfiNetwork(network?: string | null): boolean {
  return String(network ?? "").trim() === DORKFI_VOI_NETWORK;
}

/** Origin for a network-scoped DorkFi API call. Unknown / omitted networks use Algorand. */
export function dorkfiApiBaseUrl(network?: string | null): string {
  return isVoiDorkfiNetwork(network)
    ? dorkfiVoiApiBaseUrl()
    : dorkfiAlgorandApiBaseUrl();
}
