<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Trade;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class TradesController extends Controller
{
    public function index(Request $request)
    {
        try {
            $user = $request->user();
            $hours = (int) $request->query('hours', 24);
            $limit = min(max((int) $request->query('limit', 100), 1), 5000); // Cap increased to 5000
            
            // Use cache for frequently accessed data
            $cacheKey = "trades_user_{$user->id}_hours_{$hours}_limit_{$limit}";
            
            $trades = Cache::remember($cacheKey, 5, function () use ($user, $hours, $limit) {
                $query = Trade::where('user_id', $user->id)
                    ->select(['id', 'asset', 'side', 'qty', 'entry_price', 'exit_price', 'profit_loss', 'opened_at', 'closed_at'])
                    ->orderByDesc('opened_at');
                    
                if ($hours > 0) {
                    $query->where('opened_at', '>=', now()->subHours($hours));
                }
                
                return $query->limit($limit)->get();
            });
            
            return response()->json($trades);
        } catch (\Exception $e) {
            Log::error('Error fetching trades', [
                'user_id' => $request->user()?->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            
            return response()->json(['error' => 'Failed to fetch trades'], 500);
        }
    }

    public function open(Request $request)
    {
        try {
            $user = $request->user();
            $data = $request->validate([
                'asset' => 'required|string|max:32',
                'side' => 'required|in:BUY,SELL',
                'qty' => 'required|numeric|min:0.00000001',
                'entry_price' => 'required|numeric|min:0',
                'opened_at' => 'nullable|date',
            ]);
            
            // Use database transaction for data consistency
            $trade = DB::transaction(function () use ($user, $data) {
                return Trade::create([
                    'user_id' => $user->id,
                    'asset' => $data['asset'],
                    'side' => $data['side'],
                    'qty' => $data['qty'],
                    'entry_price' => $data['entry_price'],
                    'opened_at' => $data['opened_at'] ?? now(),
                ]);
            });
            
            // Clear related cache
            $this->clearUserTradesCache($user->id);
            
            return response()->json(['id' => $trade->id]);
        } catch (\Exception $e) {
            Log::error('Error opening trade', [
                'user_id' => $request->user()?->id,
                'data' => $request->all(),
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            
            return response()->json(['error' => 'Failed to open trade'], 500);
        }
    }

    public function close(Request $request)
    {
        try {
            $user = $request->user();
            $data = $request->validate([
                'trade_id' => 'required|integer',
                'exit_price' => 'required|numeric|min:0',
            ]);
            
            $trade = DB::transaction(function () use ($user, $data) {
                $trade = Trade::where('id', $data['trade_id'])
                    ->where('user_id', $user->id)
                    ->lockForUpdate() // Prevent race conditions
                    ->firstOrFail();
                    
                if ($trade->closed_at) {
                    return ['trade' => $trade, 'already_closed' => true];
                }
                
                $pnl = ($data['exit_price'] - (float)$trade->entry_price) * (float)$trade->qty;
                if ($trade->side === 'SELL') $pnl = -$pnl;
                
                $trade->exit_price = $data['exit_price'];
                $trade->profit_loss = $pnl;
                $trade->closed_at = now();
                $trade->save();
                
                return ['trade' => $trade, 'already_closed' => false];
            });
            
            // Clear related cache
            $this->clearUserTradesCache($user->id);
            
            return response()->json([
                'ok' => true, 
                'already_closed' => $trade['already_closed']
            ]);
        } catch (\Exception $e) {
            Log::error('Error closing trade', [
                'user_id' => $request->user()?->id,
                'trade_id' => $request->input('trade_id'),
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            
            return response()->json(['error' => 'Failed to close trade'], 500);
        }
    }
    
    public function closeAll(Request $request)
    {
        try {
            $user = $request->user();
            $exitPrice = (float) $request->input('exit_price');

            // Fetch open trades for the user and close them in a single transaction
            $result = DB::transaction(function () use ($user, $exitPrice) {
                $openTrades = Trade::where('user_id', $user->id)
                    ->whereNull('closed_at')
                    ->lockForUpdate()
                    ->get();

                if ($openTrades->isEmpty()) {
                    return ['closed' => 0, 'total_pnl' => 0.0];
                }

                $now = now();
                $totalPnl = 0.0;
                $closed = 0;

                foreach ($openTrades as $trade) {
                    $price = $exitPrice > 0 ? $exitPrice : (float) $trade->entry_price; // fallback if not provided
                    $pnl = ($price - (float)$trade->entry_price) * (float)$trade->qty;
                    if ($trade->side === 'SELL') $pnl = -$pnl;

                    $trade->exit_price = $price;
                    $trade->profit_loss = $pnl;
                    $trade->closed_at = $now;
                    $trade->save();

                    $totalPnl += $pnl;
                    $closed++;
                }

                return ['closed' => $closed, 'total_pnl' => $totalPnl];
            });

            // Clear related cache
            $this->clearUserTradesCache($user->id);

            return response()->json(['ok' => true] + $result);
        } catch (\Throwable $e) {
            Log::error('Error closing all trades', [
                'user_id' => $request->user()?->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            return response()->json(['error' => 'Failed to close all trades'], 500);
        }
    }
    
    private function clearUserTradesCache($userId)
    {
        // Clear all trade-related cache for this user
        $patterns = [
            "trades_user_{$userId}_*",
        ];
        
        foreach ($patterns as $pattern) {
            Cache::forget($pattern);
        }
    }
}


