/**
 * DorkFi API Service
 *
 * Algorand: Express (`VITE_DORKFI_API_URL` or https://dorkfi-api.nautilus.sh)
 * Voi: dorkfiapi (`VITE_DORKFI_VOI_API_URL` or https://dorkfi.voi.api.nautilus.sh)
 * Unscoped reads fan out and merge so Portfolio still sees both networks.
 */

import {
  DORKFI_ALGORAND_NETWORK,
  DORKFI_VOI_NETWORK,
  dorkfiApiBaseUrl,
  dorkfiExpressApiBaseUrl,
  dorkfiVoiApiBaseUrl,
} from "@/services/dorkfiApiUrl";
import {
  mergeActivityResponse,
  mergeAvatarResponse,
  mergeGrowthResponse,
  mergeListResponse,
  mergeNetworkTotalsResponse,
  mergeUserResponse,
} from "@/services/dorkfiApiMerge";

export interface HealthResponse {
  status: string;
  time: string;
}

export interface DetailedHealthResponse extends HealthResponse {
  uptime: number;
}

export interface LendingPoolGlobalState {
  appId: number;
  network: string;
  contractVersion: number;
  deploymentVersion: number;
  owner: string;
  paused: number;
  secondsPerYear: number;
  stokenAppId: number;
  updatable: number;
  upgrader: string;
  [key: string]: any; // Allow additional properties
}

export interface Market {
  appId: number;
  network: string;
  marketId: number;
  paused: number;
  maxTotalDeposits: string;
  maxTotalBorrows: string;
  liquidationBonus: string;
  collateralFactor: string;
  liquidationThreshold: string;
  reserveFactor: string;
  borrowRate: string;
  slope: string;
  totalScaledDeposits: string;
  totalScaledBorrows: string;
  depositIndex: string;
  borrowIndex: string;
  lastUpdateTime: number;
  reserves: string;
  price: string;
  ntokenId: number;
  closeFactor: string;
  [key: string]: any; // Allow additional properties
}

export interface MarketData {
  appId: number;
  network: string;
  marketId: number;
  totalDeposits: string;
  totalBorrows: string;
  utilizationRate: number;
  supplyRate: number;
  borrowRate: number;
  lastUpdated: string;
  [key: string]: any; // Allow additional properties
}

export interface UserHealth {
  userAddress: string;
  network: string;
  appId: number;
  totalCollateralValue: string;
  totalBorrowValue: string;
  healthFactor: number;
  canBorrow: boolean;
  canWithdraw: boolean;
  canRepay: boolean;
  canSupply: boolean;
  [key: string]: any; // Allow additional properties
}

export interface User {
  userAddress: string;
  network: string;
  appId: number;
  totalCollateralValue: string;
  totalBorrowValue: string;
  healthFactor: number;
  lastUpdated: string;
  [key: string]: any; // Allow additional properties
}

export interface UserData {
  scaledDeposits: string;
  scaledBorrows: string;
  depositIndex: string;
  borrowIndex: string;
  lastUpdateTime: number;
  lastPrice: string;
  [key: string]: any; // Allow additional properties
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  count?: number;
  network?: string;
  appId?: number;
  error?: string;
}

export interface ApiListResponse<T> {
  success: boolean;
  count: number;
  data: T[];
  network?: string;
  appId?: number;
}

class DorkFiAPIService {
  private apiUrl(network?: string | null): string {
    return dorkfiApiBaseUrl(network);
  }

  private expressUrl(): string {
    return dorkfiExpressApiBaseUrl();
  }

  private voiUrl(): string {
    return dorkfiVoiApiBaseUrl();
  }

  private async readJson(
    url: string,
    init?: RequestInit
  ): Promise<{ ok: boolean; status: number; body: any }> {
    const response = await fetch(url, init);
    let body: any = {};
    try {
      body = await response.json();
    } catch {
      body = {};
    }
    return { ok: response.ok, status: response.status, body };
  }

  private async fetchBoth(path: string, init?: RequestInit) {
    const [express, voi] = await Promise.allSettled([
      this.readJson(`${this.expressUrl()}${path}`, init),
      this.readJson(`${this.voiUrl()}${path}`, init),
    ]);
    return {
      express: express.status === "fulfilled" ? express.value : null,
      voi: voi.status === "fulfilled" ? voi.value : null,
    };
  }

  private appendQuery(
    path: string,
    params: Record<string, string | number | undefined>
  ): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === "") continue;
      search.set(key, String(value));
    }
    const qs = search.toString();
    return qs ? `${path}?${qs}` : path;
  }

  private async fetchAnalytics(
    path: string,
    network?: string
  ): Promise<any> {
    if (network) {
      const { ok, status, body } = await this.readJson(
        `${this.apiUrl(network)}${path}`
      );
      if (!ok) throw new Error(`HTTP error! status: ${status}`);
      return body;
    }
    return null;
  }

  private async fetchMergedActivity(
    endpoint: string,
    listKey: string,
    params: Record<string, string | number | undefined>,
    network?: string
  ): Promise<any> {
    if (network) {
      const path = this.appendQuery(endpoint, { ...params, network });
      return this.fetchAnalytics(path, network);
    }
    const expressPath = this.appendQuery(endpoint, {
      ...params,
      network: DORKFI_ALGORAND_NETWORK,
    });
    const voiPath = this.appendQuery(endpoint, {
      ...params,
      network: DORKFI_VOI_NETWORK,
    });
    const [express, voi] = await Promise.allSettled([
      this.readJson(`${this.expressUrl()}${expressPath}`),
      this.readJson(`${this.voiUrl()}${voiPath}`),
    ]);
    const expressBody =
      express.status === "fulfilled" && express.value.ok
        ? express.value.body
        : null;
    const voiBody =
      voi.status === "fulfilled" && voi.value.ok ? voi.value.body : null;
    if (!expressBody && !voiBody) {
      throw new Error(`HTTP error! failed to fetch ${endpoint}`);
    }
    return mergeActivityResponse(expressBody, voiBody, listKey);
  }

  /**
   * Health check endpoint
   * @returns Promise<HealthResponse>
   */
  async healthCheck(): Promise<HealthResponse> {
    try {
      const response = await fetch(`${this.expressUrl()}/`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Error checking DorkFi API health:", error);
      throw error;
    }
  }

  /**
   * Detailed health check with statistics
   * @returns Promise<DetailedHealthResponse>
   */
  async detailedHealthCheck(): Promise<DetailedHealthResponse> {
    try {
      const response = await fetch(`${this.expressUrl()}/health/detailed`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Error checking DorkFi API detailed health:", error);
      throw error;
    }
  }

  /**
   * Get all lending pool global states
   * @returns Promise<ApiListResponse<LendingPoolGlobalState>>
   */
  async getAllLendingPoolGlobalStates(): Promise<
    ApiListResponse<LendingPoolGlobalState>
  > {
    try {
      const { express, voi } = await this.fetchBoth("/lending-pool/global-state");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch lending pool global states");
      }
      return mergeListResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : express?.ok ? { success: true, data: (express.body?.data ?? []).filter((row: { network?: string }) => row.network === DORKFI_VOI_NETWORK) } : null
      );
    } catch (error) {
      console.error("Error fetching all lending pool global states:", error);
      throw error;
    }
  }

  /**
   * Get all lending pool global states for a network
   * @param network - Network identifier (e.g., "algorand-mainnet", "voi-mainnet")
   * @returns Promise<ApiListResponse<LendingPoolGlobalState>>
   */
  async getLendingPoolGlobalStatesByNetwork(
    network: string
  ): Promise<ApiListResponse<LendingPoolGlobalState>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/lending-pool/global-state/${encodeURIComponent(
          network
        )}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching lending pool global states for network ${network}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get lending pool global state for a specific app ID and network
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @returns Promise<ApiResponse<LendingPoolGlobalState>>
   */
  async getLendingPoolGlobalState(
    network: string,
    appId: number
  ): Promise<ApiResponse<LendingPoolGlobalState>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/lending-pool/global-state/${encodeURIComponent(
          network
        )}/${appId}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching lending pool global state for network ${network}, appId ${appId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all markets
   * @returns Promise<ApiListResponse<Market>>
   */
  async getAllMarkets(): Promise<ApiListResponse<Market>> {
    try {
      const { express, voi } = await this.fetchBoth("/markets");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch markets");
      }
      return mergeListResponse(
        express?.ok ? express.body : null,
        voi?.ok
          ? voi.body
          : express?.ok
            ? {
                success: true,
                data: (express.body?.data ?? []).filter(
                  (row: { network?: string }) => row.network === DORKFI_VOI_NETWORK
                ),
              }
            : null
      );
    } catch (error) {
      console.error("Error fetching all markets:", error);
      throw error;
    }
  }

  /**
   * Get all markets for a network
   * @param network - Network identifier
   * @returns Promise<ApiListResponse<Market>>
   */
  async getMarketsByNetwork(network: string): Promise<ApiListResponse<Market>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/markets/${encodeURIComponent(network)}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(`Error fetching markets for network ${network}:`, error);
      throw error;
    }
  }

  /**
   * Get all markets for a specific app ID and network
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @returns Promise<ApiListResponse<Market>>
   */
  async getMarketsByAppId(
    network: string,
    appId: number
  ): Promise<ApiListResponse<Market>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/markets/${encodeURIComponent(network)}/${appId}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching markets for network ${network}, appId ${appId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get a specific market
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @param marketId - Market ID
   * @returns Promise<ApiResponse<Market>>
   */
  async getMarket(
    network: string,
    appId: number,
    marketId: number
  ): Promise<ApiResponse<Market>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/markets/${encodeURIComponent(
          network
        )}/${appId}/${marketId}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching market for network ${network}, appId ${appId}, marketId ${marketId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all market data
   * @returns Promise<ApiListResponse<MarketData>>
   */
  async getAllMarketData(): Promise<ApiListResponse<MarketData>> {
    try {
      const { express, voi } = await this.fetchBoth("/market-data");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch market data");
      }
      return mergeListResponse(
        express?.ok ? express.body : null,
        voi?.ok
          ? voi.body
          : express?.ok
            ? {
                success: true,
                data: (express.body?.data ?? []).filter(
                  (row: { network?: string }) => row.network === DORKFI_VOI_NETWORK
                ),
              }
            : null
      );
    } catch (error) {
      console.error("Error fetching all market data:", error);
      throw error;
    }
  }

  /**
   * Get all market data for a network
   * @param network - Network identifier
   * @returns Promise<ApiListResponse<MarketData>>
   */
  async getMarketDataByNetwork(
    network: string
  ): Promise<ApiListResponse<MarketData>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/market-data/${encodeURIComponent(network)}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching market data for network ${network}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Alias for getMarketDataByNetwork
   * Get all market data for a network
   * @param network - Network identifier
   * @returns Promise<ApiListResponse<MarketData>>
   */
  async getAllMarketDataByNetwork(
    network: string
  ): Promise<ApiListResponse<MarketData>> {
    return this.getMarketDataByNetwork(network);
  }

  /**
   * Get all market data for an app ID and network
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @returns Promise<ApiListResponse<MarketData>>
   */
  async getMarketDataByAppId(
    network: string,
    appId: number
  ): Promise<ApiListResponse<MarketData>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/market-data/${encodeURIComponent(network)}/${appId}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching market data for network ${network}, appId ${appId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get market data for a specific market
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @param marketId - Market ID
   * @returns Promise<ApiResponse<MarketData>>
   */
  async getMarketData(
    network: string,
    appId: number,
    marketId: number
  ): Promise<ApiResponse<MarketData>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/market-data/${encodeURIComponent(
          network
        )}/${appId}/${marketId}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching market data for network ${network}, appId ${appId}, marketId ${marketId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Fetch fresh market data from blockchain
   * Fetches fresh market data directly from the blockchain for a specific network, app ID, and market ID.
   * Bypasses the store and returns the fresh data.
   * @param network - Network identifier (e.g., algorand-mainnet, voi-mainnet)
   * @param appId - Application ID of the lending pool
   * @param marketId - Market ID
   * @returns Promise<ApiResponse<MarketData>>
   */
  async fetchFreshMarketData(
    network: string,
    appId: number,
    marketId: number
  ): Promise<ApiResponse<MarketData>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/market-data/${encodeURIComponent(
          network
        )}/${appId}/${marketId}`,
        {
          method: "POST",
        }
      );

      if (!response.ok) {
        if (response.status === 400 || response.status === 404 || response.status === 500) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching fresh market data for network ${network}, appId ${appId}, marketId ${marketId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all user health records across networks.
   */
  async getAllUserHealth(): Promise<ApiListResponse<UserHealth>> {
    try {
      const [algorand, voi] = await Promise.all([
        this.getUserHealthByNetwork(DORKFI_ALGORAND_NETWORK),
        this.getUserHealthByNetwork(DORKFI_VOI_NETWORK),
      ]);
      const data = [
        ...(algorand.success ? algorand.data ?? [] : []),
        ...(voi.success ? voi.data ?? [] : []),
      ];
      return {
        success: algorand.success || voi.success,
        count: data.length,
        data,
      };
    } catch (error) {
      console.error("Error fetching all user health records:", error);
      throw error;
    }
  }

  /**
   * Get user health for a specific user address
   * @param userAddress - User address
   * @returns Promise<ApiResponse<UserHealth>>
   */
  async getUserHealthByAddress(
    userAddress: string
  ): Promise<ApiResponse<UserHealth>> {
    try {
      const response = await fetch(
        `${this.expressUrl()}/user-health/user/${encodeURIComponent(userAddress)}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching user health for address ${userAddress}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all user health data for a network
   * @param network - Network identifier
   * @returns Promise<ApiListResponse<UserHealth>>
   */
  async getUserHealthByNetwork(
    network: string
  ): Promise<ApiListResponse<UserHealth>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/user-health/${encodeURIComponent(network)}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching user health for network ${network}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all user health data for an app ID and network
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @returns Promise<ApiListResponse<UserHealth>>
   */
  async getUserHealthByAppId(
    network: string,
    appId: number
  ): Promise<ApiListResponse<UserHealth>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/user-health/${encodeURIComponent(network)}/${appId}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching user health for network ${network}, appId ${appId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get user health for a specific user address, app ID, and network
   * @param network - Network identifier
   * @param appId - Application ID of the lending pool
   * @param userAddress - User address
   * @returns Promise<ApiResponse<UserHealth>>
   */
  async getUserHealth(
    network: string,
    appId: number,
    userAddress: string
  ): Promise<ApiResponse<UserHealth>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/user-health/${encodeURIComponent(
          network
        )}/${appId}/${encodeURIComponent(userAddress)}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching user health for network ${network}, appId ${appId}, userAddress ${userAddress}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Fetch fresh user health data from blockchain
   * Fetches fresh user health data directly from the blockchain for a specific network, app ID, and user address.
   * Bypasses the store and returns the fresh data.
   * @param network - Network identifier (e.g., algorand-mainnet, voi-mainnet)
   * @param appId - Application ID of the lending pool
   * @param userAddress - User address
   * @returns Promise<ApiResponse<UserHealth>>
   */
  async fetchFreshUserHealth(
    network: string,
    appId: number,
    userAddress: string
  ): Promise<ApiResponse<UserHealth>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/user-health/${encodeURIComponent(
          network
        )}/${appId}/${encodeURIComponent(userAddress)}`,
        {
          method: "POST",
        }
      );

      if (!response.ok) {
        if (response.status === 400 || response.status === 404 || response.status === 500) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching fresh user health for network ${network}, appId ${appId}, userAddress ${userAddress}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all users
   * @returns Promise<ApiListResponse<User>>
   */
  async getAllUsers(): Promise<ApiListResponse<User>> {
    try {
      const { express, voi } = await this.fetchBoth("/users");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch users");
      }
      return mergeListResponse(
        express?.ok ? express.body : null,
        voi?.ok
          ? voi.body
          : express?.ok
            ? {
                success: true,
                data: (express.body?.data ?? []).filter(
                  (row: { network?: string }) => row.network === DORKFI_VOI_NETWORK
                ),
              }
            : null
      );
    } catch (error) {
      console.error("Error fetching all users:", error);
      throw error;
    }
  }

  /**
   * Get all users for a network
   * @param network - Network identifier
   * @returns Promise<ApiListResponse<User>>
   */
  async getUsersByNetwork(network: string): Promise<ApiListResponse<User>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/users/network/${encodeURIComponent(network)}`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(`Error fetching users for network ${network}:`, error);
      throw error;
    }
  }

  /**
   * Get user information for a specific address
   * @param userAddress - User address
   * @returns Promise<ApiResponse<User>>
   */
  async getUser(userAddress: string): Promise<ApiResponse<User>> {
    try {
      const path = `/users/${encodeURIComponent(userAddress)}`;
      const init = { cache: "no-store" as RequestCache };
      const { express, voi } = await this.fetchBoth(path, init);

      if (!express && !voi) {
        throw new Error("HTTP error! failed to fetch user");
      }

      const expressBody = express?.body ?? null;
      const voiBody = voi?.body ?? null;
      const merged = mergeUserResponse(
        express && (express.ok || express.status === 404) ? expressBody : null,
        voi && (voi.ok || voi.status === 404) ? voiBody : null
      );

      if (!express?.ok && express?.status !== 404 && !voi?.ok) {
        throw new Error(`HTTP error! status: ${express?.status ?? voi?.status}`);
      }

      return merged as ApiResponse<User>;
    } catch (error) {
      console.error(`Error fetching user for address ${userAddress}:`, error);
      throw error;
    }
  }

  /**
   * Update user profile (notify API that profile has been updated)
   * @param userAddress - User address
   * @returns Promise<ApiResponse<any>>
   */
  async updateUserProfile(
    userAddress: string,
    network?: string
  ): Promise<ApiResponse<any>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network ?? DORKFI_VOI_NETWORK)}/user-profile`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            address: userAddress,
          }),
        }
      );

      if (!response.ok) {
        if (response.status === 400 || response.status === 404 || response.status === 500) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error updating user profile for address ${userAddress}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Set a user's profile avatar (e.g. a bridged Dork NFT on Algorand). Lets users pick a PFP
   * without an enVoi (.voi) name by storing the choice against their address.
   *
   * Field names match the API profile schema: `avatar` is the image URL and `avatarDorkfi` is the
   * canonical `arc72:<contract>:<token>` value.
   * @param userAddress - User address
   * @param avatar - Avatar selection: canonical `avatarValue` (`arc72:<contract>:<token>`), image URL, and network
   * @returns Promise<ApiResponse<any>>
   */
  async setUserAvatar(
    userAddress: string,
    avatar: { avatarValue: string; imageUrl: string; network: string }
  ): Promise<ApiResponse<any>> {
    try {
      const response = await fetch(`${this.apiUrl(avatar.network)}/user-profile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          address: userAddress,
          avatar: avatar.imageUrl,
          avatarDorkfi: avatar.avatarValue,
          network: avatar.network,
        }),
      });

      if (!response.ok) {
        if (
          response.status === 400 ||
          response.status === 404 ||
          response.status === 500
        ) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error setting user avatar for address ${userAddress}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get a user's cached profile avatar image URL by address.
   * Reads `GET /user-profile/{address}` which returns `data.avatar` (or null when not cached).
   * @param userAddress - User address
   * @returns Promise<ApiResponse<{ avatar: string | null }>>
   */
  async getUserAvatar(
    userAddress: string
  ): Promise<ApiResponse<{ avatar: string | null }>> {
    try {
      const path = `/user-profile/${encodeURIComponent(userAddress)}`;
      const { express, voi } = await this.fetchBoth(path);
      if (!express?.ok && !voi?.ok) {
        if (express?.status === 404 || voi?.status === 404) {
          return (express?.body ?? voi?.body) as ApiResponse<{
            avatar: string | null;
          }>;
        }
        throw new Error("HTTP error! failed to fetch user avatar");
      }
      return mergeAvatarResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : null
      ) as ApiResponse<{ avatar: string | null }>;
    } catch (error) {
      console.error(
        `Error fetching user avatar for address ${userAddress}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Fetch fresh user data and update store
   * Fetches fresh user data from the blockchain for a specific user, network, app ID, and market ID, then updates the store
   * @param userAddress - User address
   * @param network - Network identifier (e.g., algorand-mainnet, voi-mainnet)
   * @param appId - Application ID of the lending pool
   * @param marketId - Market ID
   * @returns Promise<ApiResponse<UserData>>
   */
  async fetchFreshUserData(
    userAddress: string,
    network: string,
    appId: number,
    marketId: number
  ): Promise<ApiResponse<UserData>> {
    try {
      const response = await fetch(
        `${this.apiUrl(network)}/user-data/user/${encodeURIComponent(
          userAddress
        )}/${encodeURIComponent(network)}/${appId}/${marketId}`,
        {
          method: "POST",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        if (response.status === 400 || response.status === 404 || response.status === 500) {
          const errorData = await response.json();
          return errorData;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(
        `Error fetching fresh user data for userAddress ${userAddress}, network ${network}, appId ${appId}, marketId ${marketId}:`,
        error
      );
      throw error;
    }
  }

  // ==================== Analytics Endpoints ====================

  /**
   * Get current TVL (Total Value Locked)
   * @returns Promise<ApiResponse<{ totalTVL: number }>>
   */
  async getTVL(): Promise<ApiResponse<{ totalTVL: number }>> {
    try {
      const { express, voi } = await this.fetchBoth("/analytics/tvl");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch TVL");
      }
      return mergeNetworkTotalsResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : null,
        "totalTVL",
        "tvl"
      ) as ApiResponse<{ totalTVL: number }>;
    } catch (error) {
      console.error("Error fetching TVL:", error);
      throw error;
    }
  }

  /**
   * Get TVL growth data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param period - Period (day, week, month)
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ growth24h?: number; growth7d?: number; growth30d?: number; dataPoints: Array<{ timestamp: number; value: number; network?: string }> }>>
   */
  async getTVLGrowth(
    startTime?: number,
    endTime?: number,
    period: string = "day",
    network?: string
  ): Promise<
    ApiResponse<{
      growth24h?: number;
      growth7d?: number;
      growth30d?: number;
      dataPoints: Array<{
        timestamp: number;
        value: number;
        network?: string;
      }>;
    }>
  > {
    try {
      const path = this.appendQuery("/analytics/tvl-growth", {
        period,
        startTime,
        endTime,
        network,
      });
      if (network) {
        return (await this.fetchAnalytics(path, network)) as ApiResponse<{
          growth24h?: number;
          growth7d?: number;
          growth30d?: number;
          dataPoints: Array<{
            timestamp: number;
            value: number;
            network?: string;
          }>;
        }>;
      }
      const expressPath = this.appendQuery("/analytics/tvl-growth", {
        period,
        startTime,
        endTime,
        network: DORKFI_ALGORAND_NETWORK,
      });
      const voiPath = this.appendQuery("/analytics/tvl-growth", {
        period,
        startTime,
        endTime,
        network: DORKFI_VOI_NETWORK,
      });
      const [express, voi] = await Promise.allSettled([
        this.readJson(`${this.expressUrl()}${expressPath}`),
        this.readJson(`${this.voiUrl()}${voiPath}`),
      ]);
      const expressBody =
        express.status === "fulfilled" && express.value.ok
          ? express.value.body
          : null;
      const voiBody =
        voi.status === "fulfilled" && voi.value.ok ? voi.value.body : null;
      if (!expressBody && !voiBody) {
        throw new Error("HTTP error! failed to fetch TVL growth");
      }
      return mergeGrowthResponse(expressBody, voiBody, [
        "tvl",
        "value",
      ]) as ApiResponse<{
        growth24h?: number;
        growth7d?: number;
        growth30d?: number;
        dataPoints: Array<{
          timestamp: number;
          value: number;
          network?: string;
        }>;
      }>;
    } catch (error) {
      console.error("Error fetching TVL growth:", error);
      throw error;
    }
  }

  /**
   * Get total borrowed amount
   * @returns Promise<ApiResponse<{ totalBorrowed: number }>>
   */
  async getTotalBorrowed(): Promise<ApiResponse<{ totalBorrowed: number }>> {
    try {
      const { express, voi } = await this.fetchBoth("/analytics/borrowed");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch borrowed");
      }
      return mergeNetworkTotalsResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : null,
        "totalBorrowed",
        "totalBorrowed"
      ) as ApiResponse<{ totalBorrowed: number }>;
    } catch (error) {
      console.error("Error fetching total borrowed:", error);
      throw error;
    }
  }

  /**
   * Get borrowed growth percentages
   * @returns Promise<ApiResponse<{ growth24h?: number; growth7d?: number; growth30d?: number }>>
   */
  async getBorrowedGrowth(): Promise<
    ApiResponse<{ growth24h?: number; growth7d?: number; growth30d?: number }>
  > {
    try {
      const { express, voi } = await this.fetchBoth("/analytics/borrowed-growth");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch borrowed growth");
      }
      return mergeGrowthResponse(
        express?.ok
          ? {
              ...express.body,
              data: {
                ...(express.body?.data ?? {}),
                dataPoints: (express.body?.data?.dataPoints ?? []).map(
                  (point: { networks?: Array<{ network?: string; totalBorrowed?: number }>; timestamp: number; totalBorrowed?: number }) => {
                    const algo = (point.networks ?? []).find(
                      (row) => row.network === DORKFI_ALGORAND_NETWORK
                    );
                    return {
                      timestamp: point.timestamp,
                      totalBorrowed: algo?.totalBorrowed ?? 0,
                    };
                  }
                ),
              },
            }
          : null,
        voi?.ok ? voi.body : null,
        ["totalBorrowed", "value"]
      ) as ApiResponse<{
        growth24h?: number;
        growth7d?: number;
        growth30d?: number;
      }>;
    } catch (error) {
      console.error("Error fetching borrowed growth:", error);
      throw error;
    }
  }

  /**
   * Get WAD circulation
   * @returns Promise<ApiResponse<{ totalWadCirculation: string }>>
   */
  async getWADCirculation(): Promise<
    ApiResponse<{ totalWadCirculation: string }>
  > {
    try {
      const { express, voi } = await this.fetchBoth("/analytics/wad-circulation");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch WAD circulation");
      }
      const merged = mergeNetworkTotalsResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : null,
        "totalWadCirculation",
        "wadCirculation"
      );
      const data = merged.data as { totalWadCirculation?: number | string };
      return {
        success: Boolean(merged.success),
        data: {
          ...(merged.data as object),
          totalWadCirculation: String(data.totalWadCirculation ?? "0"),
        },
      } as ApiResponse<{ totalWadCirculation: string }>;
    } catch (error) {
      console.error("Error fetching WAD circulation:", error);
      throw error;
    }
  }

  /**
   * Get WAD supply growth data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param period - Period (day, week, month)
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ growth24h?: number; growth7d?: number; growth30d?: number; dataPoints: Array<{ timestamp: number; value: number; network?: string }> }>>
   */
  async getWADSupplyGrowth(
    startTime?: number,
    endTime?: number,
    period: string = "day",
    network?: string
  ): Promise<
    ApiResponse<{
      growth24h?: number;
      growth7d?: number;
      growth30d?: number;
      dataPoints: Array<{
        timestamp: number;
        value: number;
        network?: string;
      }>;
    }>
  > {
    try {
      if (network) {
        const path = this.appendQuery("/analytics/wad-supply-growth", {
          period,
          startTime,
          endTime,
          network,
        });
        return (await this.fetchAnalytics(path, network)) as ApiResponse<{
          growth24h?: number;
          growth7d?: number;
          growth30d?: number;
          dataPoints: Array<{
            timestamp: number;
            value: number;
            network?: string;
          }>;
        }>;
      }
      const expressPath = this.appendQuery("/analytics/wad-supply-growth", {
        period,
        startTime,
        endTime,
        network: DORKFI_ALGORAND_NETWORK,
      });
      const voiPath = this.appendQuery("/analytics/wad-supply-growth", {
        period,
        startTime,
        endTime,
        network: DORKFI_VOI_NETWORK,
      });
      const [express, voi] = await Promise.allSettled([
        this.readJson(`${this.expressUrl()}${expressPath}`),
        this.readJson(`${this.voiUrl()}${voiPath}`),
      ]);
      const expressBody =
        express.status === "fulfilled" && express.value.ok
          ? express.value.body
          : null;
      const voiBody =
        voi.status === "fulfilled" && voi.value.ok ? voi.value.body : null;
      if (!expressBody && !voiBody) {
        throw new Error("HTTP error! failed to fetch WAD supply growth");
      }
      return mergeGrowthResponse(expressBody, voiBody, [
        "supply",
        "value",
      ]) as ApiResponse<{
        growth24h?: number;
        growth7d?: number;
        growth30d?: number;
        dataPoints: Array<{
          timestamp: number;
          value: number;
          network?: string;
        }>;
      }>;
    } catch (error) {
      console.error("Error fetching WAD supply growth:", error);
      throw error;
    }
  }

  /**
   * Get active wallets count
   * @returns Promise<ApiResponse<{ totalActiveWallets: number }>>
   */
  async getActiveWallets(): Promise<
    ApiResponse<{ totalActiveWallets: number }>
  > {
    try {
      const { express, voi } = await this.fetchBoth("/analytics/active-wallets");
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch active wallets");
      }
      return mergeNetworkTotalsResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : null,
        "totalActiveWallets",
        "activeWallets"
      ) as ApiResponse<{ totalActiveWallets: number }>;
    } catch (error) {
      console.error("Error fetching active wallets:", error);
      throw error;
    }
  }

  /**
   * Get active wallets growth percentages
   * @returns Promise<ApiResponse<{ growth24h?: number; growth7d?: number; growth30d?: number }>>
   */
  async getActiveWalletsGrowth(): Promise<
    ApiResponse<{ growth24h?: number; growth7d?: number; growth30d?: number }>
  > {
    try {
      const { express, voi } = await this.fetchBoth(
        "/analytics/active-wallets-growth"
      );
      if (!express?.ok && !voi?.ok) {
        throw new Error("HTTP error! failed to fetch active wallets growth");
      }
      return mergeGrowthResponse(
        express?.ok ? express.body : null,
        voi?.ok ? voi.body : null,
        ["activeWallets", "value", "totalActiveWallets"]
      ) as ApiResponse<{
        growth24h?: number;
        growth7d?: number;
        growth30d?: number;
      }>;
    } catch (error) {
      console.error("Error fetching active wallets growth:", error);
      throw error;
    }
  }

  /**
   * Get deposits data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param limit - Maximum number of results
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ deposits: Array<{ timestamp: number; round: number; amount?: string; depositValueUSD: string; network?: string }>; summary: { totalDepositValueUSD: string } }>>
   */
  async getDeposits(
    startTime?: number,
    endTime?: number,
    limit: number = 10000,
    network?: string
  ): Promise<
    ApiResponse<{
      deposits: Array<{
        timestamp: number;
        round: number;
        amount?: string;
        depositValueUSD: string;
        network?: string;
      }>;
      summary: { totalDepositValueUSD: string };
    }>
  > {
    try {
      return await this.fetchMergedActivity(
        "/analytics/deposits",
        "deposits",
        { limit, startTime, endTime },
        network
      );
    } catch (error) {
      console.error("Error fetching deposits:", error);
      throw error;
    }
  }

  /**
   * Get withdrawals data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param limit - Maximum number of results
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ withdrawals: Array<{ timestamp: number; round: number; amount?: string; withdrawValueUSD?: string; withdrawalValueUSD?: string; network?: string }>; summary: { totalWithdrawValueUSD?: string; totalWithdrawalValueUSD?: string } }>>
   */
  async getWithdrawals(
    startTime?: number,
    endTime?: number,
    limit: number = 10000,
    network?: string
  ): Promise<
    ApiResponse<{
      withdrawals: Array<{
        timestamp: number;
        round: number;
        amount?: string;
        marketId?: string;
        appId?: number | string;
        withdrawValueUSD?: string;
        withdrawalValueUSD?: string;
        network?: string;
      }>;
      summary: {
        totalWithdrawValueUSD?: string;
        totalWithdrawalValueUSD?: string;
      };
    }>
  > {
    try {
      return await this.fetchMergedActivity(
        "/analytics/withdrawals",
        "withdrawals",
        { limit, startTime, endTime },
        network
      );
    } catch (error) {
      console.error("Error fetching withdrawals:", error);
      throw error;
    }
  }

  /**
   * Get health factor distribution
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ distribution: Array<{ range: string; count: number }> }>>
   */
  async getHealthFactorDistribution(
    network?: string
  ): Promise<
    ApiResponse<{
      distribution: Array<{ range: string; count: number }>;
    }>
  > {
    try {
      if (network) {
        const path = this.appendQuery(
          "/analytics/health-factor-distribution",
          { network }
        );
        return (await this.fetchAnalytics(path, network)) as ApiResponse<{
          distribution: Array<{ range: string; count: number }>;
        }>;
      }
      const [express, voi] = await Promise.allSettled([
        this.readJson(
          `${this.expressUrl()}/analytics/health-factor-distribution?network=${DORKFI_ALGORAND_NETWORK}`
        ),
        this.readJson(
          `${this.voiUrl()}/analytics/health-factor-distribution?network=${DORKFI_VOI_NETWORK}`
        ),
      ]);
      const expressBody =
        express.status === "fulfilled" && express.value.ok
          ? express.value.body
          : null;
      const voiBody =
        voi.status === "fulfilled" && voi.value.ok ? voi.value.body : null;
      if (!expressBody && !voiBody) {
        throw new Error("HTTP error! failed to fetch health factor distribution");
      }
      const counts = new Map<string, number>();
      for (const row of [
        ...(expressBody?.data?.distribution ?? []),
        ...(voiBody?.data?.distribution ?? []),
      ]) {
        const range = String(row?.range ?? "");
        counts.set(range, (counts.get(range) ?? 0) + Number(row?.count ?? 0));
      }
      return {
        success: true,
        data: {
          distribution: [...counts.entries()].map(([range, count]) => ({
            range,
            count,
          })),
        },
      };
    } catch (error) {
      console.error("Error fetching health factor distribution:", error);
      throw error;
    }
  }

  /**
   * Get borrows data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param limit - Maximum number of results
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ borrows: Array<{ timestamp: number; round: number; borrowValueUSD: string; network?: string }>; summary: { totalBorrowValueUSD: string } }>>
   */
  async getBorrows(
    startTime?: number,
    endTime?: number,
    limit: number = 10000,
    network?: string
  ): Promise<
    ApiResponse<{
      borrows: Array<{
        timestamp: number;
        round: number;
        amount?: string;
        borrowValueUSD: string;
        network?: string;
      }>;
      summary: { totalBorrowValueUSD: string };
    }>
  > {
    try {
      return await this.fetchMergedActivity(
        "/analytics/borrows",
        "borrows",
        { limit, startTime, endTime },
        network
      );
    } catch (error) {
      console.error("Error fetching borrows:", error);
      throw error;
    }
  }

  /**
   * Get repays data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param limit - Maximum number of results
   * @param network - Optional network filter
   * @returns Promise<ApiResponse<{ repays: Array<{ timestamp: number; round: number; repayValueUSD: string; network?: string }>; summary: { totalRepayValueUSD: string } }>>
   */
  async getRepays(
    startTime?: number,
    endTime?: number,
    limit: number = 10000,
    network?: string
  ): Promise<
    ApiResponse<{
      repays: Array<{
        timestamp: number;
        round: number;
        amount?: string;
        repayValueUSD: string;
        network?: string;
      }>;
      summary: { totalRepayValueUSD: string };
    }>
  > {
    try {
      return await this.fetchMergedActivity(
        "/analytics/repays",
        "repays",
        { limit, startTime, endTime },
        network
      );
    } catch (error) {
      console.error("Error fetching repays:", error);
      throw error;
    }
  }

  /**
   * Get user activity data
   * @param startTime - Start timestamp in milliseconds
   * @param endTime - End timestamp in milliseconds
   * @param type - Activity type (deposit, withdraw, borrow, repay)
   * @param limit - Maximum number of results
   * @param network - Optional network filter
   * @param appId - Optional app ID filter
   * @param userAddress - Optional user address filter
   * @returns Promise<ApiResponse<{ activities: Array<any> }>>
   */
  async getUserActivity(
    startTime?: number,
    endTime?: number,
    type?: string,
    limit: number = 10000,
    network?: string,
    appId?: number,
    userAddress?: string
  ): Promise<ApiResponse<{ activities: Array<any> }>> {
    try {
      return await this.fetchMergedActivity(
        "/analytics/user-activity",
        "activities",
        { limit, startTime, endTime, type, appId, userAddress },
        network
      );
    } catch (error) {
      console.error("Error fetching user activity:", error);
      throw error;
    }
  }
}

// Export a singleton instance
export const dorkfiAPIService = new DorkFiAPIService();
export default dorkfiAPIService;
