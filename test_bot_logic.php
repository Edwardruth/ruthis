<?php

echo "Testing bot logic components...\n";

// Simulate the bot's price validation
function validatePrice($price) {
    if ($price < 50000 || $price > 150000) {
        echo "✗ Invalid BTC price detected: $" . $price . "\n";
        return false;
    }
    echo "✓ Price is valid: $" . $price . "\n";
    return true;
}

// Simulate signal calculation
function calculateSignal($prices) {
    if (count($prices) < 5) return 0;

    $recentPrices = array_slice($prices, -5);
    $lastPrice = end($recentPrices);
    $prevPrice = $recentPrices[count($recentPrices) - 2];

    $signal = $lastPrice > $prevPrice ? 1 : ($lastPrice < $prevPrice ? -1 : 0);
    echo "Signal based on price movement: " . $signal . " (" . ($signal > 0 ? 'BUY' : ($signal < 0 ? 'SELL' : 'HOLD')) . ")\n";

    return $signal;
}

// Simulate position calculation
function calculatePositionsToOpen($currentCount, $maxPositions, $signal) {
    if ($currentCount === 0) {
        return 1;
    }

    $remainingSlots = $maxPositions - $currentCount;
    if ($remainingSlots <= 0) {
        return 0;
    }

    $signalStrength = abs($signal);
    echo "Signal strength: " . $signalStrength . "\n";

    if ($signalStrength >= 1) {
        $positions = min(2, $remainingSlots);
        echo "Strong signal detected, opening: " . $positions . " positions\n";
        return $positions;
    }

    $positions = min(1, $remainingSlots);
    echo "Weak signal detected, opening: " . $positions . " positions\n";
    return $positions;
}

// Test the logic
echo "=== Testing Bot Logic ===\n";

// Test 1: Valid price scenario
echo "\nTest 1: Valid price scenario\n";
$testPrice = 112836.65;
if (validatePrice($testPrice)) {
    $prices = [112000, 112100, 112200, 112500, 112836.65];
    $signal = calculateSignal($prices);
    $positions = calculatePositionsToOpen(0, 4, $signal);
    echo "Final result: Open " . $positions . " " . ($signal > 0 ? 'BUY' : 'SELL') . " positions\n";
}

// Test 2: Invalid price scenario
echo "\nTest 2: Invalid price scenario\n";
$invalidPrice = 45000;
validatePrice($invalidPrice);

// Test 3: Multiple positions scenario
echo "\nTest 3: Multiple positions scenario\n";
$prices = [110000, 111000, 112000, 113000, 114000]; // Strong upward trend
$signal = calculateSignal($prices);
$positions = calculatePositionsToOpen(1, 4, $signal); // Already have 1 position
echo "Final result: Open " . $positions . " additional " . ($signal > 0 ? 'BUY' : 'SELL') . " positions\n";

echo "\n=== Bot Logic Test Completed ===\n";
