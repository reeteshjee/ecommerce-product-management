<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use App\Jobs\ProcessProductImport;
use App\Models\ImportJob;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class ProductController extends Controller
{
    /**
     * Display a listing of the products.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Product::with(['collections'])
            ->where('merchant_id', $request->user()->id);

        // Apply filters
        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('sku', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        if ($request->has('collection_id')) {
            $query->whereHas('collections', function ($q) use ($request) {
                $q->where('collections.id', $request->collection_id);
            });
        }

        // Apply sorting
        $sortBy = $request->get('sort_by', 'created_at');
        $sortDirection = $request->get('sort_direction', 'desc');

        $allowedSortFields = ['name', 'price', 'stock_quantity', 'created_at', 'updated_at'];
        if (in_array($sortBy, $allowedSortFields)) {
            $query->orderBy($sortBy, $sortDirection);
        }

        $products = $query->paginate($request->get('per_page', 15));

        return response()->json($products);
    }

    /**
     * Store a newly created product.
     */
    public function store(StoreProductRequest $request): JsonResponse
    {
        $product = Product::create([
            'merchant_id' => $request->user()->merchant_id,
            ...$request->validated(),
        ]);

        $product->load(['collections']);

        return response()->json($product, 201);
    }

    /**
     * Display the specified product.
     */
    public function show(Request $request, Product $product): JsonResponse
    {
        // Ensure product belongs to user's merchant
        if ($product->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $product->load(['collections']);

        return response()->json($product);
    }

    /**
     * Update the specified product.
     */
    public function update(UpdateProductRequest $request, Product $product): JsonResponse
    {
        // Ensure product belongs to user's merchant
        if ($product->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $product->update($request->validated());
        $product->load(['collections']);

        return response()->json($product);
    }

    /**
     * Remove the specified product.
     */
    public function destroy(Request $request, Product $product): JsonResponse
    {
        // Ensure product belongs to user's merchant
        if ($product->merchant_id !== $request->user()->id) {
            abort(404);
        }

        $product->delete();

        return response()->json(['message' => 'Product deleted successfully']);
    }

    /**
     * Import products from CSV file.
     */
    public function import(Request $request): JsonResponse
    {
        $maxSizeKB = 512000; // 500MB in KB
        $maxSizeMB = 500;
        
        // Check if file was uploaded
        if (!$request->hasFile('file')) {
            // Check if it's a size limit issue before validation
            $contentLength = $request->header('Content-Length');
            if ($contentLength && $contentLength > ($maxSizeKB * 1024)) {
                $fileSizeMB = round($contentLength / (1024 * 1024), 2);
                return response()->json([
                    'message' => "File is too large. Maximum allowed size is {$maxSizeMB}MB, but your file is {$fileSizeMB}MB.",
                    'file_size' => $fileSizeMB,
                    'max_size' => $maxSizeMB,
                    'file_size_bytes' => $contentLength,
                    'max_size_bytes' => $maxSizeKB * 1024,
                ], 413);
            }
            
            return response()->json([
                'message' => 'No file was uploaded. Please select a CSV file.',
            ], 422);
        }

        $file = $request->file('file');
        $fileSizeKB = round($file->getSize() / 1024, 2);
        $fileSizeMB = round($file->getSize() / (1024 * 1024), 2);
        
        // Check file size before validation
        if ($file->getSize() > ($maxSizeKB * 1024)) {
            return response()->json([
                'message' => "File is too large. Maximum allowed size is {$maxSizeMB}MB, but your file '{$file->getClientOriginalName()}' is {$fileSizeMB}MB.",
                'file_name' => $file->getClientOriginalName(),
                'file_size' => $fileSizeMB,
                'file_size_kb' => $fileSizeKB,
                'max_size' => $maxSizeMB,
                'max_size_kb' => $maxSizeKB,
                'file_size_bytes' => $file->getSize(),
                'max_size_bytes' => $maxSizeKB * 1024,
            ], 413);
        }

        try {
            $request->validate([
                'file' => 'required|file|mimes:csv,txt|max:' . $maxSizeKB,
                'import_mode' => 'required|in:ignore_duplicates,update_existing',
            ], [
                'file.required' => 'Please select a CSV file to import.',
                'file.file' => 'The uploaded file is not valid.',
                'file.mimes' => 'The file must be a CSV file (.csv or .txt).',
                'file.max' => "The file size must not exceed {$maxSizeMB}MB. Your file is {$fileSizeMB}MB.",
                'import_mode.required' => 'Please select an import mode.',
                'import_mode.in' => 'Invalid import mode selected.',
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            // Enhance validation errors with file size information
            $errors = $e->errors();
            $mainMessage = 'Validation failed';
            
            if (isset($errors['file'])) {
                foreach ($errors['file'] as &$error) {
                    if (str_contains($error, 'max') || str_contains($error, 'too large')) {
                        $error = "File '{$file->getClientOriginalName()}' is too large. Maximum allowed size is {$maxSizeMB}MB, but your file is {$fileSizeMB}MB.";
                        $mainMessage = $error; // Use the enhanced error as main message
                    }
                }
            }
            
            return response()->json([
                'message' => $mainMessage,
                'errors' => $errors,
                'file_name' => $file->getClientOriginalName(),
                'file_size' => $fileSizeMB,
                'file_size_kb' => $fileSizeKB,
                'max_size' => $maxSizeMB,
                'max_size_kb' => $maxSizeKB,
            ], 422);
        }

        $fileName = time() . '_' . Str::slug($file->getClientOriginalName()) . '.csv';
        $filePath = $file->storeAs('imports', $fileName);

        // Create import job record
        $importJob = ImportJob::create([
            'merchant_id' => $request->user()->id,
            'file_name' => $file->getClientOriginalName(),
            'file_path' => $filePath,
            'status' => 'pending',
            'import_mode' => $request->input('import_mode'),
        ]);

        // Dispatch the import job
        ProcessProductImport::dispatch($importJob);

        return response()->json([
            'message' => 'Import started successfully',
            'import_job' => $importJob,
        ], 202);
    }

    /**
     * Bulk update products.
     */
    public function bulkUpdate(Request $request): JsonResponse
    {
        $request->validate([
            'product_ids' => 'required|array',
            'product_ids.*' => 'integer|exists:products,id',
            'updates' => 'required|array',
            'updates.is_active' => 'sometimes|boolean',
            'updates.price' => 'sometimes|numeric|min:0',
            'updates.stock_quantity' => 'sometimes|integer|min:0',
        ]);

        $productIds = $request->product_ids;
        $updates = $request->updates;

        // Ensure all products belong to user's merchant
        $products = Product::where('merchant_id', $request->user()->merchant_id)
            ->whereIn('id', $productIds)
            ->get();

        if ($products->count() !== count($productIds)) {
            return response()->json(['error' => 'Some products not found or do not belong to your merchant'], 404);
        }

        Product::whereIn('id', $productIds)->update($updates);

        return response()->json([
            'message' => 'Products updated successfully',
            'updated_count' => count($productIds),
        ]);
    }

    /**
     * Bulk delete products.
     */
    public function bulkDelete(Request $request): JsonResponse
    {
        $request->validate([
            'product_ids' => 'required|array',
            'product_ids.*' => 'integer|exists:products,id',
        ]);

        $productIds = $request->product_ids;

        // Ensure all products belong to user's merchant
        $products = Product::where('merchant_id', $request->user()->merchant_id)
            ->whereIn('id', $productIds)
            ->get();

        if ($products->count() !== count($productIds)) {
            return response()->json(['error' => 'Some products not found or do not belong to your merchant'], 404);
        }

        Product::whereIn('id', $productIds)->delete();

        return response()->json([
            'message' => 'Products deleted successfully',
            'deleted_count' => count($productIds),
        ]);
    }

   
}
