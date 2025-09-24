<?php

/**
 * Bot Management Script
 * 
 * This script provides utilities for managing the trading bot system.
 * Run with: php scripts/bot_manager.php [command]
 */

require_once __DIR__ . '/../vendor/autoload.php';

use App\Jobs\RunBots;
use App\Models\User;
use App\Models\Trade;
use Illuminate\Support\Facades\DB;

$command = $argv[1] ?? 'help';

switch ($command) {
    case 'start':
        echo "Starting bot scheduler...\n";
        echo "Press Ctrl+C to stop\n\n";
        
        while (true) {
            try {
                RunBots::dispatchSync();
                echo "[" . now() . "] Bots executed successfully\n";
            } catch (Exception $e) {
                echo "[" . now() . "] Bot execution failed: " . $e->getMessage() . "\n";
            }
            
            sleep(30); // Run every 30 seconds
        }
        break;
        
    case 'run':
        echo "Running bots once...\n";
        try {
            RunBots::dispatchSync();
            echo "Bots executed successfully\n";
        } catch (Exception $e) {
            echo "Bot execution failed: " . $e->getMessage() . "\n";
            exit(1);
        }
        break;
        
    case 'status':
        echo "Bot System Status:\n";
        echo "==================\n";
        
        $enabledUsers = User::where('bot_enabled', true)->count();
        $totalUsers = User::count();
        $openPositions = Trade::whereNull('closed_at')->count();
        $totalTrades = Trade::count();
        
        echo "Enabled Users: {$enabledUsers}/{$totalUsers}\n";
        echo "Open Positions: {$openPositions}\n";
        echo "Total Trades: {$totalTrades}\n";
        
        if ($enabledUsers > 0) {
            echo "\nUser Details:\n";
            $users = User::where('bot_enabled', true)->withCount(['trades' => function($query) {
                $query->whereNull('closed_at');
            }])->get();
            
            foreach ($users as $user) {
                echo "- User {$user->id} ({$user->email}): {$user->trades_count} open positions\n";
            }
        }
        break;
        
    case 'reset':
        echo "Resetting all bot data...\n";
        $confirm = readline("Are you sure? This will close all positions and reset trades. (yes/no): ");
        
        if (strtolower($confirm) === 'yes') {
            DB::transaction(function() {
                // Close all open positions
                $openTrades = Trade::whereNull('closed_at')->get();
                foreach ($openTrades as $trade) {
                    $trade->closed_at = now();
                    $trade->save();
                }
                
                echo "Closed " . $openTrades->count() . " open positions\n";
            });
            
            echo "Bot data reset complete\n";
        } else {
            echo "Reset cancelled\n";
        }
        break;
        
    case 'enable':
        $email = $argv[2] ?? null;
        if (!$email) {
            echo "Usage: php scripts/bot_manager.php enable <email>\n";
            exit(1);
        }
        
        $user = User::where('email', $email)->first();
        if (!$user) {
            echo "User not found: {$email}\n";
            exit(1);
        }
        
        $user->bot_enabled = true;
        $user->save();
        echo "Bot enabled for user: {$email}\n";
        break;
        
    case 'disable':
        $email = $argv[2] ?? null;
        if (!$email) {
            echo "Usage: php scripts/bot_manager.php disable <email>\n";
            exit(1);
        }
        
        $user = User::where('email', $email)->first();
        if (!$user) {
            echo "User not found: {$email}\n";
            exit(1);
        }
        
        $user->bot_enabled = false;
        $user->save();
        echo "Bot disabled for user: {$email}\n";
        break;
        
    case 'help':
    default:
        echo "Bot Management Script\n";
        echo "====================\n\n";
        echo "Available commands:\n";
        echo "  start              - Start bot scheduler (runs every 30 seconds)\n";
        echo "  run                - Run bots once\n";
        echo "  status             - Show bot system status\n";
        echo "  reset              - Reset all bot data (close all positions)\n";
        echo "  enable <email>     - Enable bot for specific user\n";
        echo "  disable <email>    - Disable bot for specific user\n";
        echo "  help               - Show this help message\n\n";
        echo "Examples:\n";
        echo "  php scripts/bot_manager.php start\n";
        echo "  php scripts/bot_manager.php status\n";
        echo "  php scripts/bot_manager.php enable user@example.com\n";
        break;
}
