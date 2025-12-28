<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CollectionController;
use App\Http\Controllers\Api\ImportJobController;
use App\Http\Controllers\Api\ProductController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// Authentication routes
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth:sanctum');
Route::get('/me', [AuthController::class, 'user'])->middleware('auth:sanctum');
Route::get('/test-email', [ProductController::class, 'testEmail']);

// Protected routes requiring authentication and merchant access
Route::middleware(['auth:sanctum', 'merchant'])->group(function () {

    // Product routes
    Route::apiResource('products', ProductController::class);
    Route::post('products/import', [ProductController::class, 'import']);
    Route::patch('products/bulk-update', [ProductController::class, 'bulkUpdate']);
    Route::delete('products/bulk-delete', [ProductController::class, 'bulkDelete']);

    // Collection routes (custom routes must come before apiResource to take precedence)
    Route::patch('collections/bulk-update', [CollectionController::class, 'bulkUpdate']);
    Route::delete('collections/bulk-delete', [CollectionController::class, 'bulkDelete']);
    Route::post('collections/bulk-add-products', [CollectionController::class, 'bulkAddProducts']);
    Route::post('collections/bulk-remove-products', [CollectionController::class, 'bulkRemoveProducts']);
    Route::get('collections/statistics', [CollectionController::class, 'statistics']);
    Route::apiResource('collections', CollectionController::class);
    // Per-collection add/remove endpoints removed — frontend uses bulk endpoints now
    Route::patch('collections/{collection}/bulk-update-sort-orders', [CollectionController::class, 'bulkUpdateSortOrders']);

    // Import job routes
    Route::get('import-jobs/statistics', [ImportJobController::class, 'statistics']);
    Route::get('import-jobs/stream', [ImportJobController::class, 'stream']);
    Route::apiResource('import-jobs', ImportJobController::class)->only(['index', 'show']);
    Route::patch('import-jobs/{importJob}/cancel', [ImportJobController::class, 'cancel']);
    Route::post('import-jobs/{importJob}/retry', [ImportJobController::class, 'retry']);

});
