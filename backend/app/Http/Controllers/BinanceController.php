<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class BinanceController extends Controller
{
    private string $baseUrl;

    public function __construct()
    {
        $this->baseUrl = env('BINANCE_BASE_URL', 'https://api.binance.com');
    }

    public function serverTime()
    {
        $resp = Http::get($this->baseUrl . '/api/v3/time');
        return response()->json($resp->json(), $resp->status());
    }

    public function account(Request $request)
    {
        $apiKey = env('BINANCE_API_KEY');
        $secret = env('BINANCE_API_SECRET');
        if (!$apiKey || !$secret) {
            return response()->json(['error' => 'Binance API keys not configured'], 400);
        }

        $timestamp = $request->query('timestamp') ?? (int) (microtime(true) * 1000);
        $recvWindow = (int) ($request->query('recvWindow') ?? 5000);
        $qs = http_build_query([
            'timestamp' => $timestamp,
            'recvWindow' => $recvWindow,
        ]);
        $signature = hash_hmac('sha256', $qs, $secret);

        $resp = Http::withHeaders([
            'X-MBX-APIKEY' => $apiKey,
        ])->get($this->baseUrl . '/api/v3/account?' . $qs . '&signature=' . $signature);

        return response()->json($resp->json(), $resp->status());
    }

    public function newOrder(Request $request)
    {
        $data = $request->validate([
            'symbol' => 'required|string',
            'side' => 'required|in:BUY,SELL',
            'type' => 'required|string',
            'quantity' => 'nullable|string',
            'quoteOrderQty' => 'nullable|string',
            'price' => 'nullable|string',
            'timeInForce' => 'nullable|string',
        ]);

        $apiKey = env('BINANCE_API_KEY');
        $secret = env('BINANCE_API_SECRET');
        if (!$apiKey || !$secret) {
            return response()->json(['error' => 'Binance API keys not configured'], 400);
        }

        $timestamp = (int) (microtime(true) * 1000);
        $recvWindow = (int) ($request->input('recvWindow', 5000));

        $payload = array_filter(array_merge($data, [
            'timestamp' => $timestamp,
            'recvWindow' => $recvWindow,
        ]), fn($v) => $v !== null && $v !== '');

        $qs = http_build_query($payload);
        $signature = hash_hmac('sha256', $qs, $secret);

        $resp = Http::withHeaders([
            'X-MBX-APIKEY' => $apiKey,
        ])->asForm()->post($this->baseUrl . '/api/v3/order?' . $qs . '&signature=' . $signature);

        return response()->json($resp->json(), $resp->status());
    }

    public function cancelOrder(Request $request)
    {
        $data = $request->validate([
            'symbol' => 'required|string',
            'orderId' => 'nullable|string',
            'origClientOrderId' => 'nullable|string',
        ]);

        $apiKey = env('BINANCE_API_KEY');
        $secret = env('BINANCE_API_SECRET');
        if (!$apiKey || !$secret) {
            return response()->json(['error' => 'Binance API keys not configured'], 400);
        }

        $timestamp = (int) (microtime(true) * 1000);
        $recvWindow = (int) ($request->input('recvWindow', 5000));

        $payload = array_filter(array_merge($data, [
            'timestamp' => $timestamp,
            'recvWindow' => $recvWindow,
        ]), fn($v) => $v !== null && $v !== '');

        $qs = http_build_query($payload);
        $signature = hash_hmac('sha256', $qs, $secret);

        $resp = Http::withHeaders([
            'X-MBX-APIKEY' => $apiKey,
        ])->delete($this->baseUrl . '/api/v3/order?' . $qs . '&signature=' . $signature);

        return response()->json($resp->json(), $resp->status());
    }
}


