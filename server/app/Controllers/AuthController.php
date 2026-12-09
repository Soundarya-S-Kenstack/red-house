<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Env;
use App\Core\Request;
use App\Core\Response;
use App\Services\AuthService;
use App\Services\OtpService;
use App\Validators\Validator;

class AuthController
{
    private AuthService $auth;
    private OtpService $otp;

    public function __construct()
    {
        $this->auth = new AuthService();
        $this->otp = new OtpService();
    }

    public function register(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'name' => 'required|max:120',
            'email' => 'email',
            'phone' => 'phone',
            'password' => 'required|min:6',
        ]);

        $result = $this->auth->register(
            $data['name'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['password'],
            $request->ip(),
            $request->userAgent()
        );

        $this->respondWithTokens($result, 201);
    }

    public function login(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'identifier' => 'required',
            'password' => 'required',
        ]);

        $result = $this->auth->loginWithPassword($data['identifier'], $data['password'], $request->ip(), $request->userAgent());
        $this->respondWithTokens($result, 200);
    }

    public function requestOtp(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'phone' => 'required|phone',
        ]);

        $result = $this->otp->request($data['phone'], 'login', 'sms');
        Response::success($result, 'OTP sent');
    }

    /**
     * POST /api/auth/partner-status — is this mobile already a Channel Partner?
     *
     * Lets the partner sign-in sheet send a new number straight to the
     * registration form instead of an OTP that ends in "not a partner".
     * Partner numbers are already public on their profile pages, so a
     * yes/no here exposes nothing new; it says nothing about buyer accounts.
     */
    public function partnerStatus(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'phone' => 'required|phone',
        ]);
        $user = (new \App\Repositories\UserRepository())->findByPhone($data['phone']);
        $registered = false;
        if ($user) {
            $isAdmin = (int) $user['role_id'] === 1;
            $profile = (new \App\Repositories\AgentRepository())->findByUserId((int) $user['id']);
            $registered = $isAdmin || ($profile && empty($profile['suspended']));
        }
        Response::success(['registered' => (bool) $registered]);
    }

    public function verifyOtp(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'phone' => 'required|phone',
            'code' => 'required',
        ]);

        $this->otp->verify($data['phone'], $data['code'], 'login');
        $result = $this->auth->loginOrRegisterWithPhone($data['phone'], $request->ip(), $request->userAgent());
        $this->respondWithTokens($result, 200);
    }

    public function refresh(Request $request): void
    {
        $token = $request->cookie('refresh_token') ?? $request->input('refresh_token');
        if (!$token) {
            throw new ApiException('Refresh token missing', 401);
        }

        $result = $this->auth->refresh($token, $request->ip(), $request->userAgent());
        $this->respondWithTokens($result, 200);
    }

    public function logout(Request $request): void
    {
        $token = $request->cookie('refresh_token') ?? $request->input('refresh_token');
        if ($token) {
            $this->auth->logout($token);
        }
        $this->clearRefreshCookie();
        Response::success(null, 'Logged out');
    }

    public function logoutAll(Request $request): void
    {
        $this->auth->logoutAllDevices((int) $request->userId);
        $this->clearRefreshCookie();
        Response::success(null, 'Logged out from all devices');
    }

    public function me(Request $request): void
    {
        Response::success($this->auth->me((int) $request->userId));
    }

    /** PUT /api/auth/me — update the authenticated user's profile (name/email/phone). */
    public function updateProfile(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'name' => 'max:150',
            'email' => 'max:150',
            'phone' => 'max:15',
        ]);
        $data = Validator::assertPhones($data, ['phone' => 'Mobile number']);
        $updated = $this->auth->updateProfile((int) $request->userId, $data);
        Response::success($updated, 'Profile updated');
    }

    /** POST /api/auth/change-password — set new password (no current-password check). */
    public function changePassword(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'newPassword' => 'required|min:6',
        ]);
        $this->auth->changePassword((int) $request->userId, $data['newPassword']);
        Response::success(null, 'Password changed');
    }

    public function forgotPassword(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'identifier' => 'required',
        ]);
        $result = $this->auth->requestPasswordReset($data['identifier']);
        Response::success($result, 'If that account exists, a reset link has been sent.');
    }

    public function resetPassword(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'token' => 'required',
            'password' => 'required|min:6',
        ]);
        $this->auth->resetPassword($data['token'], $data['password']);
        Response::success(null, 'Password reset. Please log in with your new password.');
    }

    /** Mobile Number Verification — request an OTP for the authenticated user's phone. */
    public function requestMobileOtp(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'phone' => 'required|phone',
        ]);
        $result = $this->otp->request($data['phone'], 'mobile_verify', 'sms');
        Response::success($result, 'OTP sent');
    }

    public function verifyMobileOtp(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'phone' => 'required|phone',
            'code' => 'required',
        ]);
        $this->otp->verify($data['phone'], $data['code'], 'mobile_verify');
        $user = $this->auth->markPhoneVerified((int) $request->userId, $data['phone']);
        Response::success($user, 'Phone number verified');
    }

    private function respondWithTokens(array $result, int $status): void
    {
        $this->setRefreshCookie($result['refresh_token'], $result['refresh_token_ttl']);
        Response::success([
            'user' => $result['user'],
            'access_token' => $result['access_token'],
            'expires_in' => $result['access_token_expires_in'],
        ], 'OK', $status);
    }

    private function setRefreshCookie(string $token, int $ttl): void
    {
        $secure = str_starts_with((string) Env::get('APP_URL', ''), 'https');
        setcookie('refresh_token', $token, [
            'expires' => time() + $ttl,
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax',
            'secure' => $secure,
        ]);
    }

    private function clearRefreshCookie(): void
    {
        setcookie('refresh_token', '', [
            'expires' => time() - 3600,
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
}
