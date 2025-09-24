<?php

namespace App\Jobs;

use App\Models\User;
use App\Models\Trade;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;

class RunBots implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): void
    {
        $users = User::where('bot_enabled', true)->get();
        if ($users->isEmpty()) return;

        // fetch BTC price series once (for hybrid signal)
        $series = $this->fetchBtcSeries();
        if (empty($series)) return;
        $last = (float) end($series);

        foreach ($users as $user) {
            $this->runUserBot($user, $series, $last);
        }
    }

    private function fetchBtcPrice(): ?float
    {
        try {
            $resp = Http::timeout(10)->get('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT');
            if (!$resp->ok()) {
                \Log::warning('Failed to fetch BTC price from Binance API', ['status' => $resp->status()]);
                return null;
            }

            $data = $resp->json();
            $price = (float) ($data['price'] ?? null);

            // Validate price is reasonable (between $1 and $200,000)
            if ($price <= 0 || $price > 200000) {
                \Log::warning('Invalid BTC price received', ['price' => $price]);
                return null;
            }

            return $price;
        } catch (\Throwable $e) {
            \Log::error('Error fetching BTC price', ['error' => $e->getMessage()]);
            return null;
        }
    }

    private function fetchBtcSeries(): array
    {
        try {
            $resp = Http::timeout(10)->get('https://api.binance.com/api/v3/klines', [
                'symbol' => 'BTCUSDT',
                'interval' => '1m',
                'limit' => 60,
            ]);
            if (!$resp->ok()) return [];
            $data = $resp->json();
            $closes = [];
            foreach ($data as $k) {
                // kline array: [openTime, open, high, low, close, ...]
                $closes[] = (float) ($k[4] ?? null);
            }
            return array_values(array_filter($closes, fn($v) => $v > 0));
        } catch (\Throwable $e) {
            // fallback to single price
            $p = $this->fetchBtcPrice();
            return $p ? array_fill(0, 60, (float)$p) : [];
        }
    }

    private function runUserBot(User $user, array $series, float $lastPrice): void
    {
        // Validate price is reasonable for BTC
        if ($lastPrice < 50000 || $lastPrice > 150000) {
            \Log::error('Invalid BTC price detected', [
                'user_id' => $user->id,
                'price' => $lastPrice,
                'series_count' => count($series)
            ]);
            return;
        }

        // Calculate signal strength for better decision making
        $signalStrength = $this->calculateSignalStrength($series);

        // Hybrid signal based on EMA crossover, RSI, Fractal breakout, Parabolic SAR
        $signal = $this->hybridSignal($series);

        // Scale positions gradually from 1 to maximum (4) based on signal strength
        $openCount = Trade::where('user_id', $user->id)->whereNull('closed_at')->count();
        $maxPositions = 4;

        \Log::info('Bot execution', [
            'user_id' => $user->id,
            'signal' => $signal,
            'signal_strength' => $signalStrength,
            'open_positions' => $openCount,
            'current_price' => $lastPrice,
            'price_series_sample' => array_slice($series, -5)
        ]);

        if ($signal !== 0 && $openCount < $maxPositions) {
            $side = $signal > 0 ? 'BUY' : 'SELL';

            // Calculate how many positions to open based on current count and signal strength
            $positionsToOpen = $this->calculatePositionsToOpen($openCount, $maxPositions, $signal);

            \Log::info('Opening positions', [
                'user_id' => $user->id,
                'side' => $side,
                'positions_to_open' => $positionsToOpen,
                'price' => $lastPrice,
                'signal_strength' => $signalStrength
            ]);

            for ($i = 0; $i < $positionsToOpen; $i++) {
                $this->openTrade($user, $side, 1, $lastPrice);
            }
        }

        // Close positions on TP/SL (TP 20% of notional, SL 40%)
        $open = Trade::where('user_id', $user->id)->whereNull('closed_at')->get();
        foreach ($open as $t) {
            $notional = (float)$t->qty * (float)$t->entry_price;
            $pnl = ($lastPrice - (float)$t->entry_price) * (float)$t->qty;
            if ($t->side === 'SELL') $pnl = -$pnl;

            if ($pnl >= 0.20 * $notional || -$pnl >= 0.40 * $notional) {
                \Log::info('Closing position', [
                    'user_id' => $user->id,
                    'trade_id' => $t->id,
                    'side' => $t->side,
                    'entry_price' => $t->entry_price,
                    'exit_price' => $lastPrice,
                    'pnl' => $pnl,
                    'reason' => $pnl >= 0.20 * $notional ? 'TP' : 'SL'
                ]);

                $this->closeTrade($t, $lastPrice);
            }
        }
    }

    private function openTrade(User $user, string $side, float $qty, float $price): void
    {
        Trade::create([
            'user_id' => $user->id,
            'asset' => 'sBTC',
            'side' => $side,
            'qty' => $qty,
            'entry_price' => $price,
            'opened_at' => now(),
        ]);
    }

    private function closeTrade(Trade $trade, float $price): void
    {
        $pnl = ($price - (float)$trade->entry_price) * (float)$trade->qty;
        if ($trade->side === 'SELL') $pnl = -$pnl;
        $trade->exit_price = $price;
        $trade->profit_loss = $pnl;
        $trade->closed_at = now();
        $trade->save();
    }

    // --- Indicator helpers (simple) ---
    private function sma(array $values, int $period): ?float
    {
        $n = count($values);
        if ($n < $period) return null;
        $slice = array_slice($values, -$period);
        return array_sum($slice) / $period;
    }

    private function ema(array $values, int $period): ?float
    {
        $n = count($values);
        if ($n < $period) return null;
        $k = 2 / ($period + 1);
        $ema = $this->sma(array_slice($values, 0, $period), $period);
        if ($ema === null) return null;
        for ($i = $period; $i < $n; $i++) {
            $ema = $values[$i] * $k + $ema * (1 - $k);
        }
        return $ema;
    }

    private function rsi(array $values, int $period = 14): ?float
    {
        $n = count($values);
        if ($n <= $period) return null;
        $gains = 0.0; $losses = 0.0;
        for ($i = $n - $period; $i < $n; $i++) {
            $diff = $values[$i] - $values[$i - 1];
            if ($diff > 0) $gains += $diff; else $losses += abs($diff);
        }
        $avgGain = $gains / $period;
        $avgLoss = $losses / $period;
        if ($avgLoss == 0) return 100.0;
        $rs = $avgGain / $avgLoss;
        return 100 - 100 / (1 + $rs);
    }

    private function emaCrossoverSignal(array $prices, int $fast = 9, int $slow = 20, float $thr = 0.002): int
    {
        $f = $this->ema($prices, $fast);
        $s = $this->ema($prices, $slow);
        if ($f === null || $s === null) return 0;
        if ($f > $s * (1 + $thr)) return 1;
        if ($f < $s * (1 - $thr)) return -1;
        return 0;
    }

    private function rsiSignal(array $prices, int $period = 14, float $oversold = 30, float $overbought = 70): int
    {
        $v = $this->rsi($prices, $period);
        if ($v === null) return 0;
        if ($v <= $oversold) return 1;
        if ($v >= $overbought) return -1;
        return 0;
    }

    private function fractalBreakoutSignal(array $prices, int $window = 5): int
    {
        $n = count($prices);
        if ($n < $window + 2) return 0;
        $slice = array_slice($prices, -$window);
        $last = $prices[$n - 1];
        $hi = max($slice); $lo = min($slice);
        if ($last > $hi) return 1;
        if ($last < $lo) return -1;
        return 0;
    }

    private function parabolicSarSignal(array $prices, float $step = 0.02, float $max = 0.2): int
    {
        $len = count($prices);
        if ($len < 5) return 0;
        $isLong = $prices[$len - 1] >= $prices[$len - 2];
        $ep = $isLong ? max(array_slice($prices, -5)) : min(array_slice($prices, -5));
        $af = $step;
        $sar = $prices[$len - 2];
        for ($i = $len - 4; $i < $len; $i++) {
            $sar = $sar + $af * ($ep - $sar);
            $p = $prices[$i];
            if ($isLong) {
                if ($p > $ep) { $ep = $p; $af = min($max, $af + $step); }
                if ($p < $sar) { $isLong = false; $ep = min(array_slice($prices, max(0,$i-4), 5)); $af = $step; $sar = $ep; }
            } else {
                if ($p < $ep) { $ep = $p; $af = min($max, $af + $step); }
                if ($p > $sar) { $isLong = true; $ep = max(array_slice($prices, max(0,$i-4), 5)); $af = $step; $sar = $ep; }
            }
        }
        return $isLong ? 1 : -1;
    }

    private function sentriSignal(array $prices): int
    {
        // Simplified SENTRI signal for trading integration
        // Returns -1 (sell), 0 (hold), 1 (buy) based on spoofing detection
        
        if (count($prices) < 20) return 0;
        
        // Simple spoofing detection based on price volatility and patterns
        $recentPrices = array_slice($prices, -20);
        $volatility = $this->calculateVolatility($recentPrices);
        $priceChange = $recentPrices[count($recentPrices) - 1] - $recentPrices[count($recentPrices) - 2];
        
        $avgChange = 0;
        $recent10 = array_slice($recentPrices, -10);
        for ($i = 1; $i < count($recent10); $i++) {
            $avgChange += $recent10[$i] - $recent10[$i - 1];
        }
        $avgChange /= 9;
        
        // Detect potential spoofing: sudden large price movements with high volatility
        $spoofingThreshold = $volatility * 2;
        $isPotentialSpoof = abs($priceChange) > $spoofingThreshold && 
                           abs($priceChange) > abs($avgChange) * 3;
        
        if ($isPotentialSpoof) {
            // If spoofing detected, return opposite signal to protect against manipulation
            return $priceChange > 0 ? -1 : 1; // Counter-trend signal when spoofing detected
        }
        
        return 0; // No spoofing detected, neutral signal
    }

    private function calculateVolatility(array $prices): float
    {
        if (count($prices) < 2) return 0;
        $changes = [];
        for ($i = 1; $i < count($prices); $i++) {
            $changes[] = ($prices[$i] - $prices[$i-1]) / $prices[$i-1];
        }
        $mean = array_sum($changes) / count($changes);
        $variance = 0;
        foreach ($changes as $change) {
            $variance += pow($change - $mean, 2);
        }
        $variance /= count($changes);
        return sqrt($variance);
    }

    private function liquiditySignal(array $prices): int
    {
        // Simplified liquidity analysis based on price stability
        if (count($prices) < 10) return 0;
        
        $recentPrices = array_slice($prices, -10);
        $volatility = $this->calculateVolatility($recentPrices);
        
        // Low volatility suggests good liquidity, high volatility suggests poor liquidity
        if ($volatility < 0.01) return 1; // Good liquidity, buy signal
        if ($volatility > 0.03) return -1; // Poor liquidity, sell signal
        return 0;
    }

    private function deltaSignal(array $prices): int
    {
        // Simplified delta analysis based on price momentum
        if (count($prices) < 5) return 0;
        
        $recentPrices = array_slice($prices, -5);
        $delta = $recentPrices[4] - $recentPrices[0];
        $avgPrice = array_sum($recentPrices) / count($recentPrices);
        $deltaPercent = $delta / $avgPrice;
        
        if ($deltaPercent > 0.02) return 1; // Strong positive delta, buy
        if ($deltaPercent < -0.02) return -1; // Strong negative delta, sell
        return 0;
    }

    private function structureSignal(array $prices): int
    {
        // Simplified market structure analysis
        if (count($prices) < 8) return 0;
        
        $recentPrices = array_slice($prices, -8);
        $highs = [];
        $lows = [];
        
        // Find local highs and lows
        for ($i = 1; $i < count($recentPrices) - 1; $i++) {
            if ($recentPrices[$i] > $recentPrices[$i-1] && $recentPrices[$i] > $recentPrices[$i+1]) {
                $highs[] = $recentPrices[$i];
            }
            if ($recentPrices[$i] < $recentPrices[$i-1] && $recentPrices[$i] < $recentPrices[$i+1]) {
                $lows[] = $recentPrices[$i];
            }
        }
        
        if (count($highs) >= 2 && count($lows) >= 2) {
            $lastHigh = max($highs);
            $lastLow = min($lows);
            $currentPrice = $recentPrices[count($recentPrices) - 1];
            
            // Higher highs and higher lows = bullish structure
            if ($currentPrice > $lastHigh) return 1;
            // Lower highs and lower lows = bearish structure
            if ($currentPrice < $lastLow) return -1;
        }
        
        return 0;
    }

    private function volumeSignal(array $prices): int
    {
        // Simplified volume analysis based on price movement intensity
        if (count($prices) < 6) return 0;
        
        $recentPrices = array_slice($prices, -6);
        $movements = [];
        
        for ($i = 1; $i < count($recentPrices); $i++) {
            $movements[] = abs($recentPrices[$i] - $recentPrices[$i-1]);
        }
        
        $avgMovement = array_sum($movements) / count($movements);
        $lastMovement = $movements[count($movements) - 1];
        
        // High volume (intense movement) suggests strong signal
        if ($lastMovement > $avgMovement * 1.5) {
            return $recentPrices[count($recentPrices) - 1] > $recentPrices[count($recentPrices) - 2] ? 1 : -1;
        }
        
        return 0;
    }

    private function calculatePositionsToOpen(int $currentCount, int $maxPositions, int $signal): int
    {
        // If no positions, start with 1
        if ($currentCount === 0) {
            return 1;
        }

        // Determine how many positions to add based on current count and signal strength
        $remainingSlots = $maxPositions - $currentCount;

        if ($remainingSlots <= 0) {
            return 0;
        }

        // Signal strength determines position scaling:
        // - Strong signal (|signal| >= 1): add up to 2 positions at once
        // - Weak signal (|signal| < 1): add 1 position
        $signalStrength = abs($signal);

        \Log::info('Position calculation debug', [
            'current_count' => $currentCount,
            'max_positions' => $maxPositions,
            'remaining_slots' => $remainingSlots,
            'signal' => $signal,
            'signal_strength' => $signalStrength
        ]);

        // For strong signals, add more positions at once
        if ($signalStrength >= 1) {
            $positions = min(2, $remainingSlots);
            \Log::info('Strong signal detected, opening positions', ['positions' => $positions]);
            return $positions;
        }

        // For weak signals, add 1 position
        $positions = min(1, $remainingSlots);
        \Log::info('Weak signal detected, opening positions', ['positions' => $positions]);
        return $positions;
    }

    private function calculateSignalStrength(array $prices): float
    {
        // Calculate signal strength based on multiple indicators' confidence
        $signals = [
            'ema' => $this->emaCrossoverSignal($prices, 9, 20, 0.002),
            'rsi' => $this->rsiSignal($prices, 14, 30, 70),
            'fractal' => $this->fractalBreakoutSignal($prices, 5),
            'sar' => $this->parabolicSarSignal($prices, 0.02, 0.2),
            'sentri' => $this->sentriSignal($prices),
            'liquidity' => $this->liquiditySignal($prices),
            'delta' => $this->deltaSignal($prices),
            'structure' => $this->structureSignal($prices),
            'volume' => $this->volumeSignal($prices),
        ];

        // Count non-zero signals to determine confidence
        $nonZeroSignals = array_filter($signals, fn($s) => $s !== 0);
        $confidence = count($nonZeroSignals) / count($signals);

        // Calculate the strength based on signal agreement
        $sum = array_sum($signals);
        $maxPossibleSum = count($signals); // All signals agreeing would be 9
        $strength = abs($sum) / $maxPossibleSum;

        // Combine strength and confidence for final signal strength
        $finalStrength = $strength * $confidence;

        \Log::info('Signal strength calculation', [
            'individual_signals' => $signals,
            'non_zero_count' => count($nonZeroSignals),
            'confidence' => $confidence,
            'sum' => $sum,
            'strength' => $strength,
            'final_strength' => $finalStrength
        ]);

        return $finalStrength;
    }

    private function hybridSignal(array $prices): int
    {
        $s1 = $this->emaCrossoverSignal($prices, 9, 20, 0.002);
        $s2 = $this->rsiSignal($prices, 14, 30, 70);
        $s3 = $this->fractalBreakoutSignal($prices, 5);
        $s4 = $this->parabolicSarSignal($prices, 0.02, 0.2);
        $s5 = $this->sentriSignal($prices);

        // Add more advanced signals for better accuracy
        $s6 = $this->liquiditySignal($prices);
        $s7 = $this->deltaSignal($prices);
        $s8 = $this->structureSignal($prices);
        $s9 = $this->volumeSignal($prices);

        $votes = [$s1, $s2, $s3, $s4, $s5, $s6, $s7, $s8, $s9];
        $sum = 0;
        foreach ($votes as $v) { $sum += ($v > 0 ? 1 : ($v < 0 ? -1 : 0)); }

        // Adjusted threshold: require only 3 out of 9 signals to agree for more responsive trading
        if ($sum > 2) return 1; // at least 3 buy signals
        if ($sum < -2) return -1; // at least 3 sell signals
        return 0;
    }
}


