<?php

echo "Testing bot components...\n";

// Check available extensions
echo "Available extensions:\n";
$extensions = get_loaded_extensions();
foreach ($extensions as $ext) {
    echo "- " . $ext . "\n";
}

echo "\n1. Testing basic functionality...\n";
try {
    // Test basic PHP functionality
    $testArray = [95000, 95100, 95200, 95300, 95400];
    $lastPrice = end($testArray);
    $prevPrice = $testArray[count($testArray) - 2];

    echo "Test price series: " . implode(', ', $testArray) . "\n";
    echo "Last price: $" . $lastPrice . "\n";
    echo "Previous price: $" . $prevPrice . "\n";

    $signal = $lastPrice > $prevPrice ? 1 : ($lastPrice < $prevPrice ? -1 : 0);
    echo "Signal: " . $signal . " (" . ($signal > 0 ? 'BUY' : ($signal < 0 ? 'SELL' : 'HOLD')) . ")\n";

    // Test signal strength calculation
    $signalStrength = abs($signal) * 0.8; // Simulate some strength
    echo "Signal strength: " . $signalStrength . "\n";

    // Test position calculation
    $currentPositions = 0;
    $maxPositions = 4;
    $positionsToOpen = $currentPositions === 0 ? 1 : min(2, $maxPositions - $currentPositions);
    echo "Positions to open: " . $positionsToOpen . "\n";

    echo "✓ Basic functionality test passed\n";

} catch (Exception $e) {
    echo "✗ Error in basic functionality: " . $e->getMessage() . "\n";
}

echo "\n2. Testing HTTP requests with file_get_contents...\n";
try {
    // Test if we can make HTTP requests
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
            echo "Price fetched: $" . $price . "\n";
            if ($price > 50000 && $price < 150000) {
                echo "✓ Price is reasonable\n";
            } else {
                echo "✗ Price is not reasonable: " . $price . "\n";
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

echo "\nTest completed.\n";
