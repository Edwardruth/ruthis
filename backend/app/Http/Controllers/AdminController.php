<?php

namespace App\Http\Controllers;

use App\Models\Credential;
use App\Models\User;
use App\Models\Trade;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Cache;

class AdminController extends Controller
{
    public function index(Request $request)
    {
        $this->authorizeSudo($request);
        return response()->json(Credential::orderBy('id', 'desc')->get());
    }

    public function users(Request $request)
    {
        $this->authorizeSudo($request);
        $users = User::select(['id','email','name','created_at','last_login','bot_enabled'])->orderByDesc('id')->get();
        $userIds = $users->pluck('id');
        $pnl = Trade::selectRaw('user_id, COALESCE(SUM(profit_loss),0) as pnl')
            ->whereNotNull('profit_loss')
            ->whereIn('user_id', $userIds)
            ->groupBy('user_id')
            ->pluck('pnl', 'user_id');
        $mapped = $users->map(function ($u) use ($pnl) {
            return [
                'id' => $u->id,
                'email' => $u->email,
                'name' => $u->name,
                'created_at' => $u->created_at,
                'last_login' => $u->last_login,
                'vip' => (bool) $u->bot_enabled,
                'pnl' => (float) ($pnl[$u->id] ?? 0),
            ];
        });
        return response()->json($mapped);
    }

    public function trades(Request $request)
    {
        $this->authorizeSudo($request);
        $userId = (int) $request->query('user_id');
        $hours = (int) $request->query('hours', 0);
        $q = Trade::query();
        if ($userId > 0) $q->where('user_id', $userId);
        if ($hours > 0) $q->where('opened_at', '>=', now()->subHours($hours));
        return response()->json($q->orderByDesc('opened_at')->limit(5000)->get());
    }

    public function revoke(Request $request, int $id)
    {
        $this->authorizeSudo($request);
        $user = User::findOrFail($id);
        // revoke sanctum tokens
        try { $user->tokens()->delete(); } catch (\Throwable $e) {}
        // destroy session records if using DB sessions
        try { DB::table('sessions')->where('user_id', $user->id)->delete(); } catch (\Throwable $e) {}
        return response()->json(['revoked' => true]);
    }

    public function store(Request $request)
    {
        $this->authorizeSudo($request);
        $data = $request->validate([
            'email' => ['required','email','max:255','unique:credentials,email'],
            'password' => ['required','string','max:255'],
        ]);
        $user = User::firstOrCreate(
            ['email' => $data['email']],
            ['name' => $data['email'], 'password' => Hash::make($data['password'])]
        );
        if (!$user->wasRecentlyCreated) {
            $user->password = Hash::make($data['password']);
            $user->name = $data['email'];
            $user->save();
        }
        $cred = Credential::updateOrCreate(
            ['email' => $data['email']],
            ['plain_password' => $data['password']]
        );
        return response()->json($cred, 201);
    }

    public function update(Request $request, int $id)
    {
        $this->authorizeSudo($request);
        $cred = Credential::findOrFail($id);
        $user = User::where('email', $cred->email)->first();
        $data = $request->validate([
            'email' => ['sometimes','email','max:255','unique:credentials,email,'.$cred->id],
            'password' => ['sometimes','string','max:255'],
        ]);
        if (array_key_exists('email', $data)) {
            if ($user) {
                $user->email = $data['email'];
                $user->name = $data['email'];
            }
            $cred->email = $data['email'];
        }
        if (array_key_exists('password', $data)) {
            if ($user) {
                $user->password = Hash::make($data['password']);
            }
            $cred->plain_password = $data['password'];
        }
        if ($user) $user->save();
        $cred->save();
        return response()->json($cred);
    }

    public function destroy(Request $request, int $id)
    {
        $this->authorizeSudo($request);
        $cred = Credential::findOrFail($id);
        User::where('email', $cred->email)->delete();
        $cred->delete();
        return response()->json(['deleted' => true]);
    }

    public function clearCache(Request $request)
    {
        $this->authorizeSudo($request);
        try {
            // Clear Laravel cache store
            Cache::flush();
            // Optionally prune sessions and other transient data
            try { DB::table('cache')->truncate(); } catch (\Throwable $e) {}
            try { DB::table('sessions')->truncate(); } catch (\Throwable $e) {}
            return response()->json(['ok' => true, 'message' => 'Cache cleared']);
        } catch (\Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Failed to clear cache'], 500);
        }
    }

    private function authorizeSudo(Request $request): void
    {
        $user = $request->user();
        if (!$user) {
            abort(401, 'Unauthorized');
        }
        
        $email = (string) $user->email;
        if ($email !== 'factscrying@gmail.com') {
            abort(403, 'Forbidden');
        }
    }
}


