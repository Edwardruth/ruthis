<?php

echo "=== Standalone Bot Logic Testing ===\n";

class StandaloneBot {
    private function fetchBtcPrice() {
        try {
            $context = stream_context_create([
                'http' => [
                    'timeout' => 10,
                    'user_agent' => 'PHP Test Client'
                ]
            ]);

            $response = file_get_contents('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT', false, $context);

            if ($response) {
                $data = json_decode($response, true);
                if (isset($data['price'])) {
                    return (float)$data['price'];
                }
            }
            return null;
        } catch (Exception $e) {
            return null;
        }
    }

    private function validatePrice($price) {
        return $price >= 50000 && $price <= 150000;
    }

    private function calculateSignal($prices) {
        if (count($prices) < 2) return 0;

        $lastPrice = end($prices);
        $prevPrice = $prices[count($prices) - 2];

        return $lastPrice > $prevPrice ? 1 : ($lastPrice < $prevPrice ? -1 : 0);
    }

    private function calculatePositionsToOpen($currentCount, $maxPositions, $signal) {
        if ($currentCount === 0) {
            return 1;
        }

        $remainingSlots = $maxPositions - $currentCount;
        if ($remainingSlots <= 0) {
            return 0;
        }

        $signalStrength = abs($signal);
        if ($signalStrength >= 1) {
            return min(2, $remainingSlots);
        }

        return min(1, $remainingSlots);
    }

    public function run() {
        echo "1. Testing price fetching...\n";
        $price = $this->fetchBtcPrice();
        if ($price !== null) {
            echo "✓ Fetched BTC price: $" . $price . "\n";
            if ($this->validatePrice($price)) {
                echo "✓ Price is valid\n";
            } else {
                echo "✗ Price is invalid\n";
            }
        } else {
            echo "✗ Failed to fetch price\n";
        }

        echo "\n2. Testing signal calculation...\n";
        $testPrices = [110000, 111000, 112000, 113000, 114000]; // Upward trend
        $signal = $this->calculateSignal($testPrices);
        echo "Price series: " . implode(', ', $testPrices) . "\n";
        echo "Signal: " . $signal . " (" . ($signal > 0 ? 'BUY' : ($signal < 0 ? 'SELL' : 'HOLD')) . ")\n";

        echo "\n3. Testing position calculation...\n";
        $maxPositions = 4;
        $scenarios = [
            ['current' => 0, 'signal' => 1],
            ['current' => 1, 'signal' => 1],
            ['current' => 3, 'signal' => 1],
            ['current' => 4, 'signal' => 1],
        ];

        foreach ($scenarios as $scenario) {
            $positions = $this->calculatePositionsToOpen($scenario['current'], $maxPositions, $scenario['signal']);
            echo "Current positions: " . $scenario['current'] . ", Signal: " . $scenario['signal'] . " → Open: " . $positions . " positions\n";
        }

        echo "\n4. Testing complete bot cycle...\n";
        if ($price !== null && $this->validatePrice($price)) {
            // Simulate price series with current price
            $prices = array_fill(0, 5, $price * 0.99); // Slight downward trend
            $prices[] = $price; // Add current price

            $signal = $this->calculateSignal($prices);
            $positionsToOpen = $this->calculatePositionsToOpen(0, 4, $signal);

            echo "Current BTC price: $" . $price . "\n";
            echo "Signal: " . $signal . " (" . ($signal > 0 ? 'BUY' : ($signal < 0 ? 'SELL' : 'HOLD')) . ")\n";
            echo "Positions to open: " . $positionsToOpen . "\n";

            if ($positionsToOpen > 0) {
                echo "✓ Bot would open " . $positionsToOpen . " " . ($signal > 0 ? 'BUY' : 'SELL') . " positions\n";
            } else {
                echo "✓ Bot would not open any positions (hold)\n";
            }
        } else {
            echo "✗ Cannot run bot cycle - invalid price\n";
        }
    }
}

// Run the standalone bot test
$bot = new StandaloneBot();
$bot->run();

echo "\n=== Standalone Bot Logic Testing Completed ===\n";
