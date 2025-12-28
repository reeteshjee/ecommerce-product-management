<?php

namespace App\Jobs;

use App\Models\Collection;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class BulkRemoveProductsFromCollection implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 1800;

    protected int $collectionId;
    protected array $productIds;
    protected ?int $merchantId;

    public function __construct(int $collectionId, array $productIds, ?int $merchantId = null)
    {
        $this->collectionId = $collectionId;
        $this->productIds = $productIds;
        $this->merchantId = $merchantId;
    }

    public function handle(): void
    {
        $attempts = 0;
        $maxAttempts = 3;

        $collectionQuery = Collection::where('id', $this->collectionId);
        if ($this->merchantId) {
            $collectionQuery->where('merchant_id', $this->merchantId);
        }

        $collection = $collectionQuery->first();
        if (!$collection) {
            Log::warning('BulkRemoveProductsFromCollection: collection not found or merchant mismatch', ['collection_id' => $this->collectionId]);
            return;
        }

        while ($attempts < $maxAttempts) {
            try {
                DB::transaction(function () {
                    DB::table('product_collection')
                        ->where('collection_id', $this->collectionId)
                        ->whereIn('product_id', $this->productIds)
                        ->delete();
                });
                return;
            } catch (\Exception $e) {
                $attempts++;
                $isRetryable = str_contains(strtolower($e->getMessage()), 'deadlock') || str_contains(strtolower($e->getMessage()), 'lock wait');
                Log::warning('BulkRemoveProductsFromCollection failed (attempt ' . $attempts . ')', ['error' => $e->getMessage(), 'collection_id' => $this->collectionId]);
                if ($attempts >= $maxAttempts || !$isRetryable) {
                    Log::error('BulkRemoveProductsFromCollection giving up', ['error' => $e->getMessage(), 'collection_id' => $this->collectionId]);
                    return;
                }

                sleep((int) pow(2, $attempts));
            }
        }
    }
}
