<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;

class AppServiceProvider extends ServiceProvider
{
	/**
	 * Register any application services.
	 */
	public function register(): void
	{
		//
	}

	/**
	 * Bootstrap any application services.
	 */
	public function boot(): void
	{
		// Prefer Argon2id for password hashing when available
		try {
			if (function_exists('password_algos') && in_array(PASSWORD_ARGON2ID, password_algos(), true)) {
				config(['hashing.driver' => 'argon2id']);
				// Optional: tune memory/cpu/time cost if needed
				config(['hashing.argon' => [
					'memory' => 65536,
					'threads' => 2,
					'time' => 4,
				]]);
			}
		} catch (\Throwable $e) {
			// leave default
		}

		// Force file-based sessions to avoid database write errors when SESSION_DRIVER is misconfigured
		try {
			config(['session.driver' => 'file']);
		} catch (\Throwable $e) {
			// ignore if config not accessible yet
		}

		// Ensure personal_access_tokens table exists (for Sanctum tokens) to prevent runtime errors
		try {
			if (!Schema::hasTable('personal_access_tokens')) {
				Schema::create('personal_access_tokens', function (Blueprint $table) {
					$table->id();
					$table->morphs('tokenable');
					$table->string('name');
					$table->string('token', 64)->unique();
					$table->text('abilities')->nullable();
					$table->timestamp('last_used_at')->nullable();
					$table->timestamp('expires_at')->nullable();
					$table->timestamps();
				});
			}
		} catch (\Throwable $e) {
			// If the DB is not ready or read-only, fail silently to avoid crashing boot
		}
	}
}
