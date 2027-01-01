/**
 * Merge Express (Algorand + legacy Voi) and dorkfiapi (Voi) payloads.
 * Happy path: Voi rows come from dorkfiapi; Algorand rows come from Express.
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

/** Keep Express rows that are not Voi, then append Voi rows from dorkfiapi. */
export function mergeNetworkRows<T>(
  expressRows: T[] | undefined,
  voiRows: T[] | undefined
): T[] {
  const algorand = (expressRows ?? []).filter((row) => !isVoiRow(row));
  return [...algorand, ...(voiRows ?? [])];
}

export function mergeListResponse<T>(
  express: { success?: boolean; data?: T[]; count?: number } | null,
  voi: { success?: boolean; data?: T[]; count?: number } | null
): { success: boolean; count: number; data: T[] } {
  const data = mergeNetworkRows(express?.data, voi?.data);
  return {
    success: Boolean(express?.success || voi?.success),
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
  expressData: unknown,
  voiData: unknown
): JsonRecord {
  const express = asRecord(expressData) ?? {};
  const voi = asRecord(voiData) ?? {};
  const expressUser = asRecord(express.user) ?? {};
  const voiUser = asRecord(voi.user) ?? {};

  const userData = mergeNetworkRows(
    asArray(express.userData) as JsonRecord[],
    asArray(voi.userData) as JsonRecord[]
  );
  const globalUserData = mergeNetworkRows(
    asArray(express.globalUserData) as JsonRecord[],
    asArray(voi.globalUserData) as JsonRecord[]
  );
  const health = mergeNetworkRows(
    asArray(express.health) as JsonRecord[],
    asArray(voi.health) as JsonRecord[]
  );

  const networks = unionNetworks(
    expressUser.networks,
    voiUser.networks,
    userData.map((row) => row.network),
    globalUserData.map((row) => row.network)
  );

  return {
    ...express,
    ...voi,
    user: {
      ...expressUser,
      ...voiUser,
      userAddress:
        voiUser.userAddress ?? expressUser.userAddress ?? express.userAddress,
      networks,
    },
    avatar: firstNonNullString(express.avatar, voi.avatar),
    health,
    globalUserData,
    userData,
  };
}

export function mergeUserResponse(
  express: { success?: boolean; data?: unknown; error?: string } | null,
  voi: { success?: boolean; data?: unknown; error?: string } | null
): { success: boolean; data?: JsonRecord; error?: string } {
  const expressOk = Boolean(express?.success && express.data);
  const voiOk = Boolean(voi?.success && voi.data);

  if (expressOk && voiOk) {
    return { success: true, data: mergeUserPayload(express?.data, voi?.data) };
  }
  if (expressOk) {
    return { success: true, data: asRecord(express?.data) ?? undefined };
  }
  if (voiOk) {
    return { success: true, data: asRecord(voi?.data) ?? undefined };
  }
  return {
    success: false,
    error: voi?.error || express?.error || "User not found",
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
  expressBody: unknown,
  voiBody: unknown,
  totalKey: string,
  sliceKey: string
): JsonRecord {
  const express = asRecord(expressBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const expressData = asRecord(express.data) ?? {};
  const voiData = asRecord(voi.data) ?? {};

  const algorandSlice =
    networkSlice(expressData, DORKFI_ALGORAND_NETWORK) ??
    ({ network: DORKFI_ALGORAND_NETWORK, [sliceKey]: 0 } as JsonRecord);
  const voiSlice =
    networkSlice(voiData, DORKFI_VOI_NETWORK) ??
    networkSlice(expressData, DORKFI_VOI_NETWORK) ??
    ({ network: DORKFI_VOI_NETWORK, [sliceKey]: 0 } as JsonRecord);

  const voiTotal =
    numericField(voiSlice, sliceKey) ||
    numericField(voiData, totalKey) ||
    numericField(networkSlice(expressData, DORKFI_VOI_NETWORK), sliceKey);
  const algorandTotal =
    numericField(algorandSlice, sliceKey) ||
    (numericField(expressData, totalKey) -
      numericField(networkSlice(expressData, DORKFI_VOI_NETWORK), sliceKey));

  return {
    success: Boolean(express.success || voi.success),
    data: {
      ...expressData,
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
      timestamp: voiData.timestamp ?? expressData.timestamp ?? Date.now(),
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
  expressBody: unknown,
  voiBody: unknown,
  valueKeys: string[]
): JsonRecord {
  const express = asRecord(expressBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const expressData = asRecord(express.data) ?? {};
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

  ingest(expressData.dataPoints, DORKFI_ALGORAND_NETWORK);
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
    success: Boolean(express.success || voi.success),
    data: {
      ...expressData,
      ...voiData,
      dataPoints,
      timestamp: voiData.timestamp ?? expressData.timestamp ?? Date.now(),
    },
  };
}

export function mergeActivityResponse(
  expressBody: unknown,
  voiBody: unknown,
  listKey: string
): JsonRecord {
  const express = asRecord(expressBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const expressData = asRecord(express.data) ?? {};
  const voiData = asRecord(voi.data) ?? {};
  const rows = [
    ...asArray(expressData[listKey]),
    ...asArray(voiData[listKey]),
  ];
  return {
    success: Boolean(express.success || voi.success),
    count: rows.length,
    data: {
      ...expressData,
      ...voiData,
      [listKey]: rows,
      summary: {
        ...(asRecord(expressData.summary) ?? {}),
        ...(asRecord(voiData.summary) ?? {}),
      },
    },
  };
}

export function mergeAvatarResponse(
  expressBody: unknown,
  voiBody: unknown
): JsonRecord {
  const express = asRecord(expressBody) ?? {};
  const voi = asRecord(voiBody) ?? {};
  const expressAvatar = asRecord(express.data)?.avatar;
  const voiAvatar = asRecord(voi.data)?.avatar;
  return {
    success: Boolean(express.success || voi.success),
    data: {
      avatar: firstNonNullString(expressAvatar, voiAvatar),
    },
  };
}
