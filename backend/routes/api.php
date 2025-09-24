<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\TradesController;
use App\Http\Controllers\BinanceController;
use Illuminate\Http\Request;

Route::post('/register', [AuthController::class, 'register']);
Route::post('/register/mojo', [AuthController::class, 'registerMojo']);
Route::middleware('throttle:6,1')->group(function () {
    Route::post('/otp/start', [AuthController::class, 'otpStart']);
    Route::post('/otp/verify', [AuthController::class, 'otpVerify']);
});
Route::middleware('throttle:5,1')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/set-password', [AuthController::class, 'setPassword']);

    // admin endpoints (sudo only)
    Route::get('/admin/credentials', [AdminController::class, 'index']);
    Route::post('/admin/credentials', [AdminController::class, 'store']);
    Route::put('/admin/credentials/{id}', [AdminController::class, 'update']);
    Route::delete('/admin/credentials/{id}', [AdminController::class, 'destroy']);
    Route::get('/admin/users', [AdminController::class, 'users']);
    Route::get('/admin/trades', [AdminController::class, 'trades']);
    Route::post('/admin/users/{id}/revoke', [AdminController::class, 'revoke']);
    Route::post('/admin/clear-cache', [AdminController::class, 'clearCache']);

    // toggle bot for current user
    Route::post('/bot/toggle', function (Request $request) {
        $user = $request->user();
        $user->bot_enabled = (bool) ($request->boolean('enabled'));
        $user->save();
        return response()->json(['bot_enabled' => $user->bot_enabled]);
    });

    // force start bot (run immediately)
    Route::post('/bot/force-start', function (Request $request) {
        $user = $request->user();
        $user->bot_enabled = true;
        $user->save();
        
        // Dispatch bot job immediately
        \App\Jobs\RunBots::dispatchSync();
        
        return response()->json([
            'bot_enabled' => $user->bot_enabled,
            'message' => 'Bot force started successfully'
        ]);
    });

    // get bot status
    Route::get('/bot/status', function (Request $request) {
        $user = $request->user();
        $openPositions = \App\Models\Trade::where('user_id', $user->id)->whereNull('closed_at')->count();
        $totalTrades = \App\Models\Trade::where('user_id', $user->id)->count();
        
        return response()->json([
            'bot_enabled' => $user->bot_enabled,
            'open_positions' => $openPositions,
            'total_trades' => $totalTrades,
            'max_positions' => 4
        ]);
    });

    // trades
    Route::get('/trades', [TradesController::class, 'index']);
    Route::post('/trades/open', [TradesController::class, 'open']);
    Route::post('/trades/close', [TradesController::class, 'close']);
    Route::post('/trades/close-all', [TradesController::class, 'closeAll']);

    // binance proxy endpoints (signed)
    Route::get('/binance/time', [BinanceController::class, 'serverTime']);
    Route::get('/binance/account', [BinanceController::class, 'account']);
    Route::post('/binance/order', [BinanceController::class, 'newOrder']);
    Route::delete('/binance/order', [BinanceController::class, 'cancelOrder']);
});


