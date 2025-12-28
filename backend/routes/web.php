<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'error' => 'Not Found',
        'message' => 'Please use /api/* endpoints.',
    ], 404);
});
