<?php

namespace App\Jobs;

use App\Models\Collection;
use App\Models\Product;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class BulkAddProductsToCollection implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 1800;

    protected int $collectionId;
    protected array $productIds;
    protected ?int $merchantId;

    /**
     * Create a new job instance.
     */
    public function __construct(int $collectionId, array $productIds, ?int $merchantId = null)
    {
        $this->collectionId = $collectionId;
        $this->productIds = $productIds;
        $this->merchantId = $merchantId;
    }

    /**
     * Execute the job.
     */
    public function handle(): void
    {
        $attempts = 0;
        $maxAttempts = 3;

        // Validate collection and merchant ownership
        $collectionQuery = Collection::where('id', $this->collectionId);
        if ($this->merchantId) {
            $collectionQuery->where('merchant_id', $this->merchantId);
        }

        $collection = $collectionQuery->first();
        if (!$collection) {
            Log::warning('BulkAddProductsToCollection: collection not found or merchant mismatch', ['collection_id' => $this->collectionId]);
            return;
        }

        // Ensure products belong to merchant when merchant_id available
        if ($this->merchantId) {
            $validProductCount = Product::where('merchant_id', $this->merchantId)
                ->whereIn('id', $this->productIds)
                ->count();

            if ($validProductCount !== count($this->productIds)) {
                Log::warning('BulkAddProductsToCollection: some products not found or not owned by merchant', ['collection_id' => $this->collectionId]);
                // proceed only with intersection
                $this->productIds = Product::where('merchant_id', $this->merchantId)
                    ->whereIn('id', $this->productIds)
                    ->pluck('id')
                    ->toArray();
                if (empty($this->productIds)) {
                    return;
                }
            }
        }

        while ($attempts < $maxAttempts) {
            try {
                DB::transaction(function () use ($collection) {
                    $existingProductIds = $collection->products()->pluck('products.id')->toArray();
                    $newProductIds = array_diff($this->productIds, $existingProductIds);

                    if (empty($newProductIds)) {
                        return;
                    }

                    $maxSortOrder = $collection->products()->max('product_collection.sort_order') ?? 0;
                    $pivotData = [];
                    $currentTime = now();

                    foreach (array_values($newProductIds) as $index => $productId) {
                        $pivotData[] = [
                            'collection_id' => $collection->id,
                            'product_id' => $productId,
                            'sort_order' => $maxSortOrder + $index + 1,
                            'created_at' => $currentTime,
                            'updated_at' => $currentTime,
                        ];
                    }

                    DB::table('product_collection')->insert($pivotData);
                });

                // success
                return;

            } catch (\Exception $e) {
                $attempts++;
                $isRetryable = str_contains(strtolower($e->getMessage()), 'deadlock') || str_contains(strtolower($e->getMessage()), 'lock wait');
                Log::warning('BulkAddProductsToCollection failed (attempt ' . $attempts . ')', ['error' => $e->getMessage(), 'collection_id' => $this->collectionId]);
                if ($attempts >= $maxAttempts || !$isRetryable) {
                    Log::error('BulkAddProductsToCollection giving up', ['error' => $e->getMessage(), 'collection_id' => $this->collectionId]);
                    return;
                }

                // exponential backoff
                sleep((int) pow(2, $attempts));
            }
        }
    }
}
