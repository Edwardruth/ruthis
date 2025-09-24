<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use App\Jobs\RunBots;
use Illuminate\Support\Facades\Hash;
use App\Models\User;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Run bots immediately
Artisan::command('bots:run', function () {
    RunBots::dispatchSync();
    $this->info('Bots run complete');
})->purpose('Run trading bots once');

// Schedule bots to run every 30 seconds
Artisan::command('bots:schedule', function () {
    $this->info('Starting bot scheduler...');
    
    while (true) {
        try {
            RunBots::dispatchSync();
            $this->info('Bots executed at ' . now());
        } catch (\Exception $e) {
            $this->error('Bot execution failed: ' . $e->getMessage());
        }
        
        sleep(30); // Run every 30 seconds
    }
})->purpose('Schedule trading bots to run every 30 seconds');

Artisan::command('user:create {email} {password} {name=User}', function (string $email, string $password, string $name) {
    $user = User::where('email', $email)->first();
    if ($user) {
        $this->info("User already exists: {$email}");
        return 0;
    }
    $user = User::create([
        'name' => $name,
        'email' => $email,
        'password' => Hash::make($password),
    ]);
    $this->info("Created user: {$user->email}");
    return 0;
})->purpose('Create a user with email and password');
