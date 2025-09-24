<?php

require_once 'backend/vendor/autoload.php';

use App\Jobs\RunBots;

echo "Testing bot execution...\n";

try {
    $job = new RunBots();
    $job->handle();
    echo "Bot execution completed successfully!\n";
} catch (Exception $e) {
    echo "Error running bot: " . $e->getMessage() . "\n";
    echo "Stack trace:\n" . $e->getTraceAsString() . "\n";
}
