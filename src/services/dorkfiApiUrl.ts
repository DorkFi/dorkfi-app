/**
 * DorkFi HTTP origins.
 *
 * Algorand stays on Express. Voi reads go to the Voi facade (`dorkfiapi`).
 * Unscoped callers fan out and merge; they should not send Voi traffic to Express
 * except as a failure fallback inside the API service.
 */

export const DORKFI_EXPRESS_API_DEFAULT_ORIGIN =
  "https://dorkfi-api.nautilus.sh";
export const DORKFI_VOI_API_DEFAULT_ORIGIN =
  "https://dorkfi.voi.api.nautilus.sh";

export const DORKFI_VOI_NETWORK = "voi-mainnet";
export const DORKFI_ALGORAND_NETWORK = "algorand-mainnet";

function trimOrigin(raw: unknown, fallback: string): string {
  const value = typeof raw === "string" ? raw.trim().replace(/\/+$/, "") : "";
  return value || fallback;
}

export function dorkfiExpressApiBaseUrl(
  raw: unknown = import.meta.env.VITE_DORKFI_API_URL
): string {
  return trimOrigin(raw, DORKFI_EXPRESS_API_DEFAULT_ORIGIN);
}

export function dorkfiVoiApiBaseUrl(
  raw: unknown = import.meta.env.VITE_DORKFI_VOI_API_URL
): string {
  return trimOrigin(raw, DORKFI_VOI_API_DEFAULT_ORIGIN);
}

export function isVoiDorkfiNetwork(network?: string | null): boolean {
  return String(network ?? "").trim() === DORKFI_VOI_NETWORK;
}

/** Origin for a network-scoped DorkFi API call. Unknown / omitted networks use Express. */
export function dorkfiApiBaseUrl(network?: string | null): string {
  return isVoiDorkfiNetwork(network)
    ? dorkfiVoiApiBaseUrl()
    : dorkfiExpressApiBaseUrl();
}
