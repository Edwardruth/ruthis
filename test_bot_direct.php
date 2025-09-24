<?php

echo "=== Direct Bot Testing ===\n";

// Test the bot logic directly without Laravel framework
require_once 'backend/app/Jobs/RunBots.php';

echo "1. Testing price validation...\n";
$testPrices = [45000, 112836.65, 150000, 50000];
foreach ($testPrices as $price) {
    if ($price < 50000 || $price > 150000) {
        echo "✗ Invalid price: $" . $price . "\n";
    } else {
        echo "✓ Valid price: $" . $price . "\n";
    }
}

echo "\n2. Testing signal calculation...\n";
$prices = [110000, 111000, 112000, 113000, 114000]; // Strong upward trend
$lastPrice = end($prices);
$prevPrice = $prices[count($prices) - 2];
$signal = $lastPrice > $prevPrice ? 1 : ($lastPrice < $prevPrice ? -1 : 0);
echo "Price series: " . implode(', ', $prices) . "\n";
echo "Signal: " . $signal . " (" . ($signal > 0 ? 'BUY' : ($signal < 0 ? 'SELL' : 'HOLD')) . ")\n";

echo "\n3. Testing position calculation...\n";
$maxPositions = 4;
$scenarios = [
    ['current' => 0, 'signal' => 1, 'expected' => 1],
    ['current' => 1, 'signal' => 1, 'expected' => 2],
    ['current' => 3, 'signal' => 1, 'expected' => 1],
    ['current' => 4, 'signal' => 1, 'expected' => 0],
];

foreach ($scenarios as $scenario) {
    $positions = $scenario['current'] === 0 ? 1 : min(2, $maxPositions - $scenario['current']);
    $result = ($positions === $scenario['expected']) ? '✓' : '✗';
    echo $result . " Current: " . $scenario['current'] . ", Signal: " . $scenario['signal'] . ", Expected: " . $scenario['expected'] . ", Got: " . $positions . "\n";
}

echo "\n4. Testing HTTP requests...\n";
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
            $price = (float)$data['price'];
            echo "✓ Successfully fetched BTC price: $" . $price . "\n";
            if ($price > 50000 && $price < 150000) {
                echo "✓ Price is within reasonable range\n";
            } else {
                echo "✗ Price is outside reasonable range\n";
            }
        } else {
            echo "✗ Invalid response format\n";
        }
    } else {
        echo "✗ Failed to fetch price\n";
    }
} catch (Exception $e) {
    echo "✗ Error fetching price: " . $e->getMessage() . "\n";
}

echo "\n=== Direct Bot Testing Completed ===\n";
