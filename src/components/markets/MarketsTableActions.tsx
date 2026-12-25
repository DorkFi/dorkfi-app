
import DorkFiButton from "@/components/ui/DorkFiButton";
import {
  MINT_BORROW_CAP_TOOLTIP,
} from "@/constants/lendingCaps";
import { ArrowRightLeft, ArrowUpCircle, Pause } from "lucide-react";

interface MarketsTableActionsProps {
  asset: string;
  poolId?: string; // Pool ID to identify specific market when multiple markets exist for same symbol
  /** Row cache key from `useOnDemandMarketData` when display symbol + pool collide (e.g. Algo vs fALGO). */
  marketRowKey?: string;
  onDepositClick: (asset: string, poolId?: string, marketRowKey?: string) => void;
  onBorrowClick: (asset: string, poolId?: string, marketRowKey?: string) => void;
  onMintClick?: (asset: string, poolId?: string, marketRowKey?: string) => void;
  onMigrateClick?: (asset: string) => void;
  /** Withdraw the legacy PreFi balance to the wallet. Does not deposit into the live market. */
  onMigrationWithdrawClick?: (asset: string) => void;
  migrationBalance?: string; // Formatted balance to display
  isLoadingBalance?: boolean;
  isSToken?: boolean;
  /** When true, deposit is disabled (e.g. market at or over deposit cap). */
  depositDisabled?: boolean;
  /** When true, borrow is disabled (e.g. market at or over borrow cap). */
  borrowDisabled?: boolean;
  /** When true, supply, borrow, and mint stay disabled because the market is paused. */
  paused?: boolean;
  onDepositMouseEnter?: (e: React.MouseEvent) => void;
  onBorrowMouseEnter?: (e: React.MouseEvent) => void;
  onMintMouseEnter?: (e: React.MouseEvent) => void;
}

/**
 * Deposit / Borrow (or Mint for sToken) actions.
 * For mintable (sToken) markets, Mint is disabled when borrow cap utilization reaches the configured threshold.
 */
const MarketsTableActions = ({
  asset,
  poolId,
  marketRowKey,
  onDepositClick,
  onBorrowClick,
  onMintClick,
  onMigrateClick,
  onMigrationWithdrawClick,
  migrationBalance,
  isLoadingBalance = false,
  isSToken = false,
  depositDisabled = false,
  borrowDisabled = false,
  paused = false,
  onDepositMouseEnter,
  onBorrowMouseEnter,
  onMintMouseEnter,
}: MarketsTableActionsProps) => {
  const supplyDisabled = depositDisabled;
  const actionDisabled = borrowDisabled;
  const migrationActions = (
    <>
      {onMigrationWithdrawClick && !isSToken && (
        <DorkFiButton
          variant="withdraw"
          onClick={(e) => {
            e.stopPropagation();
            onMigrationWithdrawClick(asset);
          }}
          className="w-full"
          title="Withdraw this PreFi balance to your wallet"
        >
          <ArrowUpCircle className="h-4 w-4" />
          {migrationBalance ? `Withdraw ${migrationBalance} ${asset}` : "Withdraw"}
        </DorkFiButton>
      )}
      {onMigrateClick && !isSToken && (
        <DorkFiButton
          variant="secondary"
          onClick={(e) => {
            e.stopPropagation();
            onMigrateClick(asset);
          }}
          className="w-full border-blue-500 text-blue-600 hover:bg-blue-50 hover:border-blue-600 dark:text-blue-400 dark:border-blue-400 dark:hover:bg-blue-900/20"
        >
          <ArrowRightLeft className="h-4 w-4" /> 
          {migrationBalance ? `Migrate ${migrationBalance} ${asset}` : "Migrate"}
        </DorkFiButton>
      )}
    </>
  );

  if (paused) {
    return (
      <div className="flex flex-col space-y-2">
        <span
          className="inline-flex items-center justify-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200"
          title="Market is paused"
          aria-label="Market is paused"
        >
          <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Paused
        </span>
        {migrationActions}
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-2">
      <div className="flex flex-row space-x-2">
        {!isSToken && (
          <DorkFiButton
            variant="secondary"
            onMouseEnter={onDepositMouseEnter}
            onClick={(e) => {
              e.stopPropagation();
              if (supplyDisabled) return;
              onDepositClick(asset, poolId, marketRowKey);
            }}
            disabled={isLoadingBalance || supplyDisabled}
            title={depositDisabled ? "Market at supply cap" : undefined}
          >
            {isLoadingBalance ? "Loading..." : "Supply"}
          </DorkFiButton>
        )}
        <DorkFiButton
          variant={isSToken ? "mint" : "borrow-outline"}
          onMouseEnter={isSToken ? onMintMouseEnter : onBorrowMouseEnter}
          onClick={(e) => {
            e.stopPropagation();
            if (actionDisabled) return;
            if (isSToken && onMintClick) {
              onMintClick(asset, poolId, marketRowKey);
            } else {
              onBorrowClick(asset, poolId, marketRowKey);
            }
          }}
          disabled={actionDisabled}
          title={
            actionDisabled
              ? isSToken
                ? MINT_BORROW_CAP_TOOLTIP
                : "Market at borrow cap"
              : undefined
          }
          className={isSToken ? "min-w-[140px] flex-1" : ""}
        >
          {isSToken ? "Mint" : "Borrow"}
        </DorkFiButton>
      </div>
      {migrationActions}
    </div>
  );
};

export default MarketsTableActions;
