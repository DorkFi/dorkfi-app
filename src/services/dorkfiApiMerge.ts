/**
 * Merge Algorand facade and Voi facade payloads.
 * Happy path: Algorand rows come from the Algorand origin; Voi rows come from the Voi origin.
 * If the Algorand kill-switch points at Express, non-Voi Express rows are kept.
 */

import {
  DORKFI_ALGORAND_NETWORK,
  DORKFI_VOI_NETWORK,
} from "@/services/dorkfiApiUrl";

export type JsonRecord = Record<string, unknown>;

export function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function networkOf(row: unknown): string {
  const rec = asRecord(row);
  return String(rec?.network ?? "").trim();
}

export function isVoiRow(row: unknown): boolean {
  return networkOf(row) === DORKFI_VOI_NETWORK;
}

export function isAlgorandRow(row: unknown): boolean {
  const network = networkOf(row);
  return network === DORKFI_ALGORAND_NETWORK || network === "";
}

/** Keep Algorand-origin rows that are not Voi, then append Voi facade rows. */
export function mergeNetworkRows<T>(
  algorandRows: T[] | undefined,
  voiRows: T[] | undefined
): T[] {
  const algorand = (algorandRows ?? []).filter((row) => !isVoiRow(row));
  return [...algorand, ...(voiRows ?? [])];
}

export function mergeListResponse<T>(
  algorand: { success?: boolean; data?: T[]; count?: number } | null,
  voi: { success?: boolean; data?: T[]; count?: number } | null
): { success: boolean; count: number; data: T[] } {
  const data = mergeNetworkRows(algorand?.data, voi?.data);
  return {
    success: Boolean(algorand?.success || voi?.success),
    count: data.length,
    data,
  };
}

function firstNonNullString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

function unionNetworks(...lists: unknown[]): string[] {
  const out: string[] = [];
  for (const list of lists) {
    for (const item of asArray(list)) {
      const network = String(item ?? "").trim();
      if (network && !out.includes(network)) out.push(network);
    }
  }
  return out;
}

export function mergeUserPayload(
  algorandData: unknown,
  voiData: unknown
): JsonRecord {
  const algorand = asRecord(algorandData) ?? {};
  const voi = asRecord(voiData) ?? {};
  const algorandUser = asRecord(algorand.user) ?? {};
  const voiUser = asRecord(voi.user) ?? {};

  const userData = mergeNetworkRows(
    asArray(algorand.userData) as JsonRecord[],
    asArray(voi.userData) as JsonRecord[]
  );
  const globalUserData = mergeNetworkRows(
    asArray(algorand.globalUserData) as JsonRecord[],
    asArray(voi.globalUserData) as JsonRecord[]
  );
  const health = mergeNetworkRows(
    asArray(algorand.health) as JsonRecord[],
    asArray(voi.health) as JsonRecord[]
  );

  const networks = unionNetworks(
    algorandUser.networks,
    voiUser.networks,
    userData.map((row) => row.network),
    globalUserData.map((row) => row.network)
  );

  return {
    ...algorand,
    ...voi,
    user: {
      ...algorandUser,
      ...voiUser,
      userAddress:
        voiUser.userAddress ?? algorandUser.userAddress ?? algorand.userAddress,
      networks,
    },
    avatar: firstNonNullString(algorand.avatar, voi.avatar),
    health,
    globalUserData,
    userData,
  };
}

export function mergeUserResponse(
  algorand: { success?: boolean; data?: unknown; error?: string } | null,
  voi: { success?: boolean; data?: unknown; error?: string } | null
): { success: boolean; data?: JsonRecord; error?: string } {
  const algorandOk = Boolean(algorand?.success && algorand.data);
  const voiOk = Boolean(voi?.success && voi.data);

  if (algorandOk && voiOk) {
    return { success: true, data: mergeUserPayload(algorand?.data, voi?.data) };
  }
  if (algorandOk) {
    return { success: true, data: asRecord(algorand?.data) ?? undefined };
  }
  if (voiOk) {
    return { success: true, data: asRecord(voi?.data) ?? undefined };
  }
  return {
    success: false,
    error: voi?.error || algorand?.error || "User not found",
  };
}

function networkSlice(
  payload: unknown,
  network: string
): JsonRecord | null {
  const data = asRecord(payload);
  const networks = asArray(data?.networks);
  for (const row of networks) {
    const rec = asRecord(row);
    if (rec && String(rec.network ?? "") === network) return rec;
  }
  return null;
}

function numericField(row: JsonRecord | null, key: string): number {
  const value = row?.[key];
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function mergeNetworkTotalsResponse(
  algorandBody: unknown,
  voiBody: unknown,
  totalKey: string,
  sliceKey: string
): JsonRecord {
  const algorand = asRecord(algorandBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const algorandData = asRecord(algorand.data) ?? {};
  const voiData = asRecord(voi.data) ?? {};

  const algorandSlice =
    networkSlice(algorandData, DORKFI_ALGORAND_NETWORK) ??
    ({ network: DORKFI_ALGORAND_NETWORK, [sliceKey]: 0 } as JsonRecord);
  const voiSlice =
    networkSlice(voiData, DORKFI_VOI_NETWORK) ??
    ({ network: DORKFI_VOI_NETWORK, [sliceKey]: 0 } as JsonRecord);

  const voiTotal =
    numericField(voiSlice, sliceKey) || numericField(voiData, totalKey);
  const algorandTotal =
    numericField(algorandSlice, sliceKey) ||
    (numericField(algorandData, totalKey) -
      numericField(networkSlice(algorandData, DORKFI_VOI_NETWORK), sliceKey));

  return {
    success: Boolean(algorand.success || voi.success),
    data: {
      ...algorandData,
      ...voiData,
      [totalKey]: algorandTotal + voiTotal,
      networks: [
        { ...voiSlice, network: DORKFI_VOI_NETWORK, [sliceKey]: voiTotal },
        {
          ...algorandSlice,
          network: DORKFI_ALGORAND_NETWORK,
          [sliceKey]: algorandTotal,
        },
      ],
      timestamp: voiData.timestamp ?? algorandData.timestamp ?? Date.now(),
    },
  };
}

function utcDateKey(timestamp: unknown): string | null {
  const n = typeof timestamp === "number" ? timestamp : Number(timestamp);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n).toISOString().slice(0, 10);
}

function pointValue(point: JsonRecord, keys: string[]): number {
  for (const key of keys) {
    const n = numericField(point, key);
    if (n !== 0 || point[key] === 0 || point[key] === "0") return n;
  }
  return 0;
}

/** Merge two growth series by UTC date, summing the chosen value keys. */
export function mergeGrowthResponse(
  algorandBody: unknown,
  voiBody: unknown,
  valueKeys: string[]
): JsonRecord {
  const algorand = asRecord(algorandBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const algorandData = asRecord(algorand.data) ?? {};
  const voiData = asRecord(voi.data) ?? {};

  const byDate = new Map<
    string,
    {
      timestamp: number;
      byNetwork: Record<string, { timestamp: number; value: number }>;
    }
  >();

  const ingest = (points: unknown, network: string) => {
    for (const raw of asArray(points)) {
      const point = asRecord(raw);
      if (!point) continue;
      const date = utcDateKey(point.timestamp);
      if (!date) continue;
      const timestamp = Number(point.timestamp);
      const value = pointValue(point, valueKeys);
      const existing = byDate.get(date) ?? {
        timestamp,
        byNetwork: {},
      };
      const previous = existing.byNetwork[network];
      if (!previous || timestamp >= previous.timestamp) {
        existing.byNetwork[network] = { timestamp, value };
      }
      existing.timestamp = Math.max(existing.timestamp, timestamp);
      byDate.set(date, existing);
    }
  };

  ingest(algorandData.dataPoints, DORKFI_ALGORAND_NETWORK);
  ingest(voiData.dataPoints, DORKFI_VOI_NETWORK);

  const dataPoints = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, point]) => {
      const networks = Object.entries(point.byNetwork).map(
        ([network, slice]) => ({
          network,
          [valueKeys[0]]: slice.value,
        })
      );
      const value = networks.reduce(
        (sum, slice) => sum + numericField(slice, valueKeys[0]),
        0
      );
      return {
        timestamp: point.timestamp,
        [valueKeys[0]]: value,
        value,
        networks,
      };
    });

  return {
    success: Boolean(algorand.success || voi.success),
    data: {
      ...algorandData,
      ...voiData,
      dataPoints,
      timestamp: voiData.timestamp ?? algorandData.timestamp ?? Date.now(),
    },
  };
}

export function mergeActivityResponse(
  algorandBody: unknown,
  voiBody: unknown,
  listKey: string
): JsonRecord {
  const algorand = asRecord(algorandBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const algorandData = asRecord(algorand.data) ?? {};
  const voiData = asRecord(voi.data) ?? {};
  const rows = [
    ...asArray(algorandData[listKey]),
    ...asArray(voiData[listKey]),
  ];
  return {
    success: Boolean(algorand.success || voi.success),
    count: rows.length,
    data: {
      ...algorandData,
      ...voiData,
      [listKey]: rows,
      summary: {
        ...(asRecord(algorandData.summary) ?? {}),
        ...(asRecord(voiData.summary) ?? {}),
      },
    },
  };
}

export function mergeAvatarResponse(
  algorandBody: unknown,
  voiBody: unknown
): JsonRecord {
  const algorand = asRecord(algorandBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const algorandAvatar = asRecord(algorand.data)?.avatar;
  const voiAvatar = asRecord(voi.data)?.avatar;
  return {
    success: Boolean(algorand.success || voi.success),
    data: {
      avatar: firstNonNullString(algorandAvatar, voiAvatar),
    },
  };
}
