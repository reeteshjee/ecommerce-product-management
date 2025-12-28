<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Collection;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CollectionController extends Controller
{
    /**
     * Display a listing of collections.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Collection::with(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price')
                  ->orderBy('product_collection.sort_order');
        }])
        ->withCount('products')
            ->where('merchant_id', $request->user()->id);

        // Apply filters
        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        // Apply sorting
        $sortBy = $request->get('sort_by', 'sort_order');
        $sortDirection = $request->get('sort_direction', 'asc');

        $allowedSortFields = ['name', 'sort_order', 'created_at', 'updated_at', 'products_count'];
        if (in_array($sortBy, $allowedSortFields)) {
            $query->orderBy($sortBy, $sortDirection);
        }

        $collections = $query->paginate($request->get('per_page', 15));

        return response()->json($collections);
    }

    /**
     * Store a newly created collection.
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer|min:0',
            'metadata' => 'nullable|array',
        ]);

        $collection = Collection::create([
            'merchant_id' => $request->user()->merchant_id,
            'name' => $request->name,
            'description' => $request->description,
            'is_active' => $request->boolean('is_active', true),
            'sort_order' => $request->integer('sort_order', 0),
            'metadata' => $request->metadata,
        ]);

        return response()->json($collection->load(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price')
                  ->orderBy('product_collection.sort_order');
        }]), 201);
    }

    /**
     * Display the specified collection.
     */
    public function show(Request $request, Collection $collection): JsonResponse
    {
        // Ensure collection belongs to user's merchant
        if ($collection->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $collection->load(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price', 'stock_quantity', 'is_active')
                  ->withPivot('sort_order')
                  ->orderBy('product_collection.sort_order');
        }]);

        return response()->json($collection);
    }

    /**
     * Update the specified collection.
     */
    public function update(Request $request, Collection $collection): JsonResponse
    {
        // Ensure collection belongs to user's merchant
        if ($collection->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer|min:0',
            'metadata' => 'nullable|array',
        ]);

        $collection->update($request->only([
            'name', 'description', 'is_active', 'sort_order', 'metadata'
        ]));

        $collection->load(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price')
                  ->orderBy('product_collection.sort_order');
        }]);

        return response()->json($collection);
    }

    /**
     * Remove the specified collection.
     */
    public function destroy(Request $request, Collection $collection): JsonResponse
    {
        // Ensure collection belongs to user's merchant
        if ($collection->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $collection->delete();

        return response()->json(['message' => 'Collection deleted successfully']);
    }

    /**
     * Bulk update collections.
     */
    public function bulkUpdate(Request $request): JsonResponse
    {
        $request->validate([
            'collection_ids' => 'required|array',
            'collection_ids.*' => 'integer|exists:collections,id',
            'updates' => 'required|array',
            'updates.is_active' => 'sometimes|boolean',
            'updates.sort_order' => 'sometimes|integer|min:0',
        ]);

        $collectionIds = $request->collection_ids;
        $updates = $request->updates;

        // Ensure all collections belong to user's merchant
        $collections = Collection::where('merchant_id', $request->user()->merchant_id)
            ->whereIn('id', $collectionIds)
            ->get();

        if ($collections->count() !== count($collectionIds)) {
            return response()->json(['error' => 'Some collections not found or do not belong to your merchant'], 404);
        }

        Collection::whereIn('id', $collectionIds)->update($updates);

        return response()->json([
            'message' => 'Collections updated successfully',
            'updated_count' => count($collectionIds),
        ]);
    }

    /**
     * Bulk delete collections.
     */
    public function bulkDelete(Request $request): JsonResponse
    {
        $request->validate([
            'collection_ids' => 'required|array',
            'collection_ids.*' => 'integer|exists:collections,id',
        ]);

        $collectionIds = $request->collection_ids;

        // Ensure all collections belong to user's merchant
        $collections = Collection::where('merchant_id', $request->user()->merchant_id)
            ->whereIn('id', $collectionIds)
            ->get();

        if ($collections->count() !== count($collectionIds)) {
            return response()->json(['error' => 'Some collections not found or do not belong to your merchant'], 404);
        }

        Collection::whereIn('id', $collectionIds)->delete();

        return response()->json([
            'message' => 'Collections deleted successfully',
            'deleted_count' => count($collectionIds),
        ]);
    }

    // Per-collection add/remove methods removed — frontend uses bulk endpoints

    /**
     * Bulk add products to multiple collections efficiently.
     */
    public function bulkAddProducts(Request $request): JsonResponse
    {
        $request->validate([
            'collection_id' => 'required|integer|exists:collections,id',
            'product_ids' => 'required|array|min:1|max:10000', // Limit to 10k products per operation
            'product_ids.*' => 'integer|exists:products,id',
        ]);

        $collectionId = $request->collection_id;
        $productIds = $request->product_ids;

        // Verify collection belongs to merchant
        $collection = Collection::where('merchant_id', $request->user()->merchant_id)
            ->find($collectionId);

        if (!$collection) {
            return $this->errorResponse('Collection not found', 404);
        }

        // If async flag provided or large payload, dispatch job
        $shouldQueue = $request->boolean('async') || count($productIds) > 1000;

        if ($shouldQueue) {
            // Dispatch queued job with merchant context for validation
            \App\Jobs\BulkAddProductsToCollection::dispatch($collection->id, $productIds, $request->user()->id);

            return $this->successResponse(['queued' => true, 'job' => 'BulkAddProductsToCollection'], 'Bulk add dispatched to queue', 202);
        }

        // Synchronous path for small payloads
        $validProductCount = Product::where('merchant_id', $request->user()->merchant_id)
            ->whereIn('id', $productIds)
            ->count();

        if ($validProductCount !== count($productIds)) {
            return $this->errorResponse('Some products not found or do not belong to your merchant', 404);
        }

        DB::transaction(function () use ($collection, $productIds) {
            $existingProductIds = $collection->products()->pluck('products.id')->toArray();
            $newProductIds = array_diff($productIds, $existingProductIds);

            if (!empty($newProductIds)) {
                $maxSortOrder = $collection->products()->max('product_collection.sort_order') ?? 0;
                $pivotData = [];
                $currentTime = now();

                foreach ($newProductIds as $index => $productId) {
                    $pivotData[] = [
                        'collection_id' => $collection->id,
                        'product_id' => $productId,
                        'sort_order' => $maxSortOrder + $index + 1,
                        'created_at' => $currentTime,
                        'updated_at' => $currentTime,
                    ];
                }

                DB::table('product_collection')->insert($pivotData);
            }
        });

        $updatedCollection = Collection::with(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price')
                  ->orderBy('product_collection.sort_order');
        }])->withCount('products')->find($collection->id);

        return $this->successResponse(['collection' => $updatedCollection, 'added_count' => count(array_diff($productIds, $collection->products()->pluck('products.id')->toArray()))], 'Products added to collection successfully');
    }

    /**
     * Bulk remove products from multiple collections efficiently.
     */
    public function bulkRemoveProducts(Request $request): JsonResponse
    {
        $request->validate([
            'collection_id' => 'required|integer|exists:collections,id',
            'product_ids' => 'required|array|min:1|max:10000',
            'product_ids.*' => 'integer',
        ]);

        $collectionId = $request->collection_id;
        $productIds = $request->product_ids;

        // Verify collection belongs to merchant
        $collection = Collection::where('merchant_id', $request->user()->merchant_id)
            ->find($collectionId);

        if (!$collection) {
            return $this->errorResponse('Collection not found', 404);
        }

        $shouldQueue = $request->boolean('async') || count($productIds) > 1000;

        if ($shouldQueue) {
            \App\Jobs\BulkRemoveProductsFromCollection::dispatch($collection->id, $productIds, $request->user()->id);
            return $this->successResponse(['queued' => true, 'job' => 'BulkRemoveProductsFromCollection'], 'Bulk remove dispatched to queue', 202);
        }

        $deletedCount = DB::table('product_collection')
            ->where('collection_id', $collectionId)
            ->whereIn('product_id', $productIds)
            ->delete();

        $updatedCollection = Collection::with(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price')
                  ->orderBy('product_collection.sort_order');
        }])->withCount('products')->find($collection->id);

        return $this->successResponse(['collection' => $updatedCollection, 'removed_count' => $deletedCount], 'Products removed from collection successfully');
    }

    // Standardized response helpers
    private function errorResponse(string $message, int $status = 400, array $errors = []): JsonResponse
    {
        return response()->json([
            'status' => 'error',
            'message' => $message,
            'errors' => $errors,
        ], $status);
    }

    private function successResponse(array $data = [], string $message = 'OK', int $status = 200): JsonResponse
    {
        $payload = array_merge(['status' => 'ok', 'message' => $message], $data);
        return response()->json($payload, $status);
    }

    /**
     * Update product sort orders in bulk for large collections.
     */
    public function bulkUpdateSortOrders(Request $request, Collection $collection): JsonResponse
    {
        // Ensure collection belongs to user's merchant
        if ($collection->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $request->validate([
            'sort_orders' => 'required|array',
            'sort_orders.*.product_id' => 'required|integer',
            'sort_orders.*.sort_order' => 'required|integer|min:0',
        ]);

        $sortOrders = $request->sort_orders;

        DB::transaction(function () use ($collection, $sortOrders) {
            foreach ($sortOrders as $sortData) {
                DB::table('product_collection')
                    ->where('collection_id', $collection->id)
                    ->where('product_id', $sortData['product_id'])
                    ->update([
                        'sort_order' => $sortData['sort_order'],
                        'updated_at' => now(),
                    ]);
            }
        });

        $collection->load(['products' => function ($query) {
            $query->select('products.id', 'name', 'sku', 'price')
                  ->orderBy('product_collection.sort_order');
        }]);

        return response()->json([
            'message' => 'Sort orders updated successfully',
            'collection' => $collection,
        ]);
    }

    /**
     * Get collection statistics for performance monitoring.
     */
    public function statistics(Request $request): JsonResponse
    {
        $merchantId = $request->user()->merchant_id;

        $stats = [
            'total_collections' => Collection::where('merchant_id', $merchantId)->count(),
            'active_collections' => Collection::where('merchant_id', $merchantId)->where('is_active', true)->count(),
            'total_products_in_collections' => DB::table('product_collection')
                ->join('collections', 'product_collection.collection_id', '=', 'collections.id')
                ->where('collections.merchant_id', $merchantId)
                ->count(),
            'average_products_per_collection' => round(DB::table('product_collection')
                ->join('collections', 'product_collection.collection_id', '=', 'collections.id')
                ->where('collections.merchant_id', $merchantId)
                ->selectRaw('COUNT(*) / COUNT(DISTINCT collection_id) as avg')
                ->value('avg') ?? 0, 2),
            'largest_collection' => [
                'name' => null,
                'product_count' => 0,
            ],
        ];

        // Get largest collection details
        $largestCollection = Collection::withCount('products')
            ->where('merchant_id', $merchantId)
            ->orderBy('products_count', 'desc')
            ->first();

        if ($largestCollection) {
            $stats['largest_collection'] = [
                'name' => $largestCollection->name,
                'product_count' => $largestCollection->products_count,
            ];
        }

        return response()->json($stats);
    }
}
