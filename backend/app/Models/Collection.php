<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Collection extends Model
{
    protected $fillable = [
        'merchant_id',
        'name',
        'description',
        'slug',
        'is_active',
        'sort_order',
        'metadata',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'sort_order' => 'integer',
        'metadata' => 'array',
    ];

    public function merchant(): BelongsTo
    {
        return $this->belongsTo(Merchant::class);
    }

    public function products(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'product_collection')
            ->withPivot('sort_order')
            ->withTimestamps()
            ->orderByPivot('sort_order');
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($collection) {
            if (empty($collection->slug)) {
                $collection->slug = \Str::slug($collection->name);
            }
        });

        static::updating(function ($collection) {
            if ($collection->isDirty('name') && empty($collection->slug)) {
                $collection->slug = \Str::slug($collection->name);
            }
        });
    }

    /**
     * Add multiple products to collection efficiently
     */
    public function addProductsBulk(array $productIds, array $sortOrders = []): int
    {
        $existingProductIds = $this->products()->pluck('products.id')->toArray();
        $newProductIds = array_diff($productIds, $existingProductIds);

        if (empty($newProductIds)) {
            return 0; // All products already in collection
        }

        $maxSortOrder = $this->products()->max('product_collection.sort_order') ?? 0;
        $pivotData = [];
        $currentTime = now();

        foreach ($newProductIds as $index => $productId) {
            $sortOrder = $sortOrders[$index] ?? $maxSortOrder + $index + 1;
            $pivotData[$productId] = [
                'sort_order' => $sortOrder,
                'created_at' => $currentTime,
                'updated_at' => $currentTime,
            ];
        }

        $this->products()->attach($pivotData);
        return count($newProductIds);
    }

    /**
     * Remove multiple products from collection efficiently
     */
    public function removeProductsBulk(array $productIds): int
    {
        return $this->products()->detach($productIds);
    }

    /**
     * Update sort orders for multiple products efficiently
     */
    public function updateSortOrdersBulk(array $sortOrders): void
    {
        foreach ($sortOrders as $productId => $sortOrder) {
            $this->products()->updateExistingPivot($productId, [
                'sort_order' => $sortOrder,
                'updated_at' => now(),
            ]);
        }
    }
}
