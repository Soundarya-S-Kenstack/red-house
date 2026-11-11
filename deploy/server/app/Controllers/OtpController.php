<?php

namespace App\Controllers;

use App\Core\Request;
use App\Core\Response;
use App\Services\OtpService;
use App\Validators\Validator;

class OtpController
{
    private OtpService $otp;

    public function __construct(?OtpService $otp = null)
    {
        $this->otp = $otp ?? new OtpService();
    }

    /** POST /api/otp/send */
    public function send(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'mobile'  => 'required|phone',
            'purpose' => 'max:40',
        ]);

        $result = $this->otp->request(
            (string) $data['mobile'],
            (string) ($data['purpose'] ?? 'login'),
            'sms'
        );

        Response::success($result, 'OTP sent successfully', 200);
    }

    /** POST /api/otp/verify */
    public function verify(Request $request): void
    {
        $data = (new Validator())->validate($request->all(), [
            'mobile'  => 'required|phone',
            'otp'     => 'required|min:6|max:6',
            'purpose' => 'max:40',
        ]);

        $this->otp->verify(
            (string) $data['mobile'],
            (string) $data['otp'],
            (string) ($data['purpose'] ?? 'login')
        );

        Response::success(
            ['verified' => true, 'mobile' => $data['mobile']],
            'OTP verified successfully',
            200
        );
    }
}
