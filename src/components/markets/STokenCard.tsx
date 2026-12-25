import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { OnDemandMarketData } from "@/hooks/useOnDemandMarketData";
import DorkFiCard from "@/components/ui/DorkFiCard";
import DorkFiButton from "@/components/ui/DorkFiButton";
import BorrowAPYDisplay from "@/components/BorrowAPYDisplay";
import { useNumberI18n } from "@/contexts/LocaleSettingsContext";
import { useNetwork } from "@/contexts/NetworkContext";
import { cn } from "@/lib/utils";
import {
  borrowApyBadgeClassName,
  BORROW_APY_BADGE_STOKEN,
} from "@/constants/marketUi";
import {
  isAtBorrowCap,
  MINT_BORROW_CAP_TOOLTIP,
} from "@/constants/lendingCaps";
import { MarketRowTokenIcon } from "./MarketRowTokenIcon";
import { MarketRowStatusBadges } from "./MarketRowStatusBadges";
import {
  isMarketRowPaused,
  PAUSED_MARKET_FIGURES_CLASS,
} from "@/utils/marketsPausedDisplay";

interface STokenCardProps {
  market: OnDemandMarketData;
  /** A/B/D pool badge from parent (mobile card view). */
  marketLabel?: string | null;
  onRowClick: (market: OnDemandMarketData) => void;
  onInfoClick: (e: React.MouseEvent, market: OnDemandMarketData) => void;
  onDepositClick: (asset: string) => void;
  onBorrowClick: (asset: string) => void;
  onMintClick?: (asset: string, poolId?: string, marketRowKey?: string) => void;
  marketRowKey?: string;
  onMintMouseEnter?: (e: React.MouseEvent) => void;
  className?: string;
}

const STokenCard = ({ 
  market,
  marketLabel,
  onRowClick, 
  onInfoClick, 
  onDepositClick, 
  onBorrowClick,
  onMintClick,
  marketRowKey: marketRowKeyProp,
  onMintMouseEnter,
  className,
}: STokenCardProps) => {
  const { formatCurrency, formatPercent, formatNumber } = useNumberI18n();
  const { currentNetwork } = useNetwork();
  const borrowCapReached = isAtBorrowCap(
    Number(market.totalBorrow ?? 0),
    Number(market.borrowCap ?? 0)
  );
  const paused = isMarketRowPaused(market);
  const mintDisabled = paused || borrowCapReached;
  const poolId = market.marketInfo?.poolId ?? market.poolId;
  const marketRowKey =
    marketRowKeyProp ?? (market as { _sortKey?: string })._sortKey;

  return (
    <DorkFiCard
      key={market.asset}
      className={cn(
        "flex flex-col md:flex-row md:items-stretch gap-4 md:gap-6 border-l-4 border-l-purple-500 bg-gradient-to-r from-purple-50/30 to-pink-50/30 dark:from-purple-900/10 dark:to-pink-900/10 hover:from-purple-50 hover:to-pink-50 dark:hover:from-purple-900/20 dark:hover:to-pink-900/20 transition-all duration-300",
        className
      )}
      onClick={() => onRowClick(market)}
    >
      {/* Header with logo, asset info, and info button */}
      <div className="flex flex-col items-center text-center md:flex-col-reverse md:items-start md:text-left md:justify-normal">
        <div className="flex items-center gap-3 flex-1">
          <MarketRowTokenIcon
            market={market}
            poolLetterLabel={marketLabel ?? null}
            imgClassName="w-10 h-10 md:w-8 md:h-8 flex-shrink-0 rounded-full object-contain"
          />
          <div className="flex flex-col items-center justify-center gap-1 text-center flex-1">
            <div className="font-semibold text-lg leading-tight">{market.asset}</div>
            <Badge variant="outline" className="text-xs px-2 py-0.5 h-4 flex items-center justify-center whitespace-nowrap">
              CF {market.collateralFactor}%
            </Badge>
            <MarketRowStatusBadges market={market} className="justify-center" />
          </div>
        </div>
        {/* Removed info icon */}
      </div>

      {/* APY and Supply/Borrow Info */}
      <div className={`grid grid-cols-1 gap-4 sm:gap-2 md:grid-cols-1 text-center ${
        paused ? PAUSED_MARKET_FIGURES_CLASS : ""
      }`}>
        <div className="flex flex-col items-center md:items-start">
          <div className="text-sm text-muted-foreground mb-1">Borrow APY</div>
          <Badge
            className={borrowApyBadgeClassName(
              market.intrinsicBorrowApyPercent,
              BORROW_APY_BADGE_STOKEN
            )}
          >
            <BorrowAPYDisplay 
              apyCalculation={market.apyCalculation}
              borrowApyCalculation={market.borrowApyCalculation}
              fallbackAPY={market.borrowAPY}
              intrinsicBorrowApyPercent={market.intrinsicBorrowApyPercent}
              showTooltip={true}
              networkId={currentNetwork}
              asset={market.asset}
              poolId={market.marketInfo?.poolId ?? market.poolId}
              market={market}
            />
          </Badge>
          <div className="text-xs text-purple-700 dark:text-purple-300 mt-1">
            {formatCurrency(Math.round(market.totalBorrowUSD / 1_000_000), "USD", { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-muted-foreground">
            {formatNumber(market.totalBorrow, { maximumFractionDigits: 3 })} {market.asset}
          </div>
        </div>
      </div>

      {market.asset !== "WAD" && (
        <div className={`text-center ${paused ? PAUSED_MARKET_FIGURES_CLASS : ""}`}>
          <div className="flex items-center justify-center md:justify-between mb-2">
            <span className="text-sm text-muted-foreground">Utilization</span>
            <span className="text-sm font-medium ml-2 md:ml-0 text-purple-700 dark:text-purple-300">{formatPercent(market.utilization / 100, { maximumFractionDigits: 2 })}</span>
          </div>
          <div className="flex justify-center md:justify-start">
            <Progress 
              value={market.utilization} 
              className="h-2 w-full max-w-[200px] md:max-w-none [&>div]:bg-gradient-to-r [&>div]:from-purple-500 [&>div]:to-pink-500" 
            />
          </div>
        </div>
      )}

      {paused ? null : (
      <div className="flex gap-2 pt-1 justify-center md:justify-start">
        <DorkFiButton
          variant="secondary"
          onClick={e => {
            e.stopPropagation();
            if (mintDisabled) return;
            onMintClick?.(market.asset, poolId, marketRowKey);
          }}
          onMouseEnter={onMintMouseEnter}
          disabled={mintDisabled}
          title={
            borrowCapReached
              ? MINT_BORROW_CAP_TOOLTIP
              : undefined
          }
          className="w-full bg-purple-100 hover:bg-purple-200 text-purple-800 dark:bg-purple-900 dark:hover:bg-purple-800 dark:text-purple-200"
        >
          Mint
        </DorkFiButton>
      </div>
      )}
    </DorkFiCard>
  );
};

export default STokenCard;
