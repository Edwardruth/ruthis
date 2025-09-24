<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;

Route::get('/', function () {
    return view('welcome');
});

// Add login route for Laravel's built-in authentication
Route::get('/login', function () {
    return response()->json(['message' => 'Please use API endpoints for authentication'], 404);
})->name('login');
