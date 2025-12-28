<?php

namespace App\Jobs;

use App\Models\ImportJob;
use App\Models\Product;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class ProcessProductImport implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 1200; // 20 minutes timeout for large CSV imports

    protected ImportJob $importJob;
    protected int $chunkSize = 25; // Further reduced chunk size for stability
    protected ?string $lastValidationResult = null;

    /**
     * Create a new job instance.
     */
    public function __construct(ImportJob $importJob)
    {
        $this->importJob = $importJob;
    }

    /**
     * Execute the job.
     */
    public function handle(): void
    {
        $startTime = time();

        try {
            // Increase memory limit and execution time for large imports
            ini_set('memory_limit', '512M');
            ini_set('max_execution_time', 900); // 15 minutes for large files

            Log::info('Starting import job', [
                'job_id' => $this->importJob->id,
                'file' => $this->importJob->file_name,
                'memory_limit' => ini_get('memory_limit'),
                'time_limit' => ini_get('max_execution_time'),
                'start_time' => date('Y-m-d H:i:s', $startTime)
            ]);

            $this->importJob->update([
                'status' => 'processing',
                'started_at' => now(),
            ]);

            $this->processCsvFile($startTime);

            $this->importJob->update([
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            $totalTime = time() - $startTime;
            Log::info('Import job completed successfully', [
                'job_id' => $this->importJob->id,
                'processed_rows' => $this->importJob->processed_rows,
                'successful_rows' => $this->importJob->successful_rows,
                'skipped_count' => $this->importJob->skipped_count,
                'failed_rows' => $this->importJob->failed_rows,
                'total_time' => $totalTime,
                'avg_rows_per_second' => $totalTime > 0 ? round($this->importJob->processed_rows / $totalTime, 2) : 0
            ]);

            // Send email notification
            $this->sendCompletionNotification();

        } catch (\Exception $e) {
            $elapsedTime = time() - $startTime;
            Log::error('Import job failed', [
                'job_id' => $this->importJob->id,
                'error' => $e->getMessage(),
                'error_type' => get_class($e),
                'processed_rows' => $this->importJob->processed_rows ?? 0,
                'successful_rows' => $this->importJob->successful_rows ?? 0,
                'skipped_count' => $this->importJob->skipped_count ?? 0,
                'failed_rows' => $this->importJob->failed_rows ?? 0,
                'elapsed_time' => $elapsedTime,
                'memory_usage' => round(memory_get_usage(true) / 1024 / 1024, 2) . 'MB',
                'line' => $e->getLine(),
                'file' => $e->getFile(),
                'trace' => $e->getTraceAsString()
            ]);

            $this->handleError($e);
        }
    }

    protected function processCsvFile(int $startTime): void
    {
        $filePath = Storage::path($this->importJob->file_path);

        if (!file_exists($filePath)) {
            throw new \Exception("Import file not found: {$filePath}");
        }

        // Open CSV file
        $handle = fopen($filePath, 'r');
        if (!$handle) {
            throw new \Exception("Cannot open CSV file: {$filePath}");
        }

        // Read header row
        $headers = fgetcsv($handle);
        if (!$headers) {
            fclose($handle);
            throw new \Exception("CSV file appears to be empty or invalid");
        }

        // Count total rows efficiently by reading the entire file
        $totalRows = 0;
        $currentPos = ftell($handle);
        while (($row = fgetcsv($handle)) !== false) {
            $totalRows++;
        }

        // Reset to after header
        fseek($handle, $currentPos);

        // Ensure total_rows is never 0 or negative (prevent division by zero)
        $totalRows = max(1, $totalRows);
        $this->importJob->update(['total_rows' => $totalRows]);

        // Process in chunks
        $chunk = [];
        $chunkIndex = 0;
        $rowsProcessed = 0;

        while (($row = fgetcsv($handle)) !== false && $rowsProcessed < $totalRows) {
            // Validate that we got the expected number of columns
            if (count($row) !== count($headers)) {
                Log::warning('Row column count mismatch', [
                    'expected' => count($headers),
                    'got' => count($row),
                    'row_number' => $rowsProcessed + 1,
                    'row_data' => $row
                ]);
                // Skip malformed rows but continue processing
                continue;
            }

            $chunk[] = array_combine($headers, $row);
            $rowsProcessed++;

            if (count($chunk) >= $this->chunkSize) {
                $this->processChunk($chunk, $chunkIndex);
                $chunk = [];
                $chunkIndex++;

                // Clear memory and check for interruptions every 5 chunks (125 rows)
                if ($chunkIndex % 5 === 0) {
                    // Force garbage collection
                    gc_collect_cycles();

                    // Check execution time to prevent timeouts
                    $elapsedTime = time() - $startTime;
                    if ($elapsedTime > 600) { // 10 minutes
                        Log::warning('Import job approaching time limit', [
                            'elapsed_time' => $elapsedTime,
                            'processed_rows' => $rowsProcessed,
                            'job_id' => $this->importJob->id
                        ]);
                    }

                    // Check memory usage and database connectivity
                    $memoryUsage = memory_get_usage(true);
                    $memoryLimit = ini_get('memory_limit');

                    Log::info("Import progress", [
                        'processed' => $rowsProcessed,
                        'total' => $totalRows,
                        'progress_percent' => $totalRows > 0 ? round(($rowsProcessed / $totalRows) * 100, 2) : 0,
                        'memory_usage' => round($memoryUsage / 1024 / 1024, 2) . 'MB',
                        'memory_limit' => $memoryLimit,
                        'elapsed_time' => time() - $startTime,
                        'chunk_index' => $chunkIndex
                    ]);

                    // Check database connectivity
                    try {
                        DB::connection()->getPdo();
                    } catch (\Exception $e) {
                        Log::warning('Database connection issue detected, attempting to reconnect', [
                            'error' => $e->getMessage(),
                            'processed_rows' => $rowsProcessed
                        ]);
                        DB::reconnect();
                    }
                }
            }
        }

        // Process remaining rows
        if (!empty($chunk)) {
            $this->processChunk($chunk, $chunkIndex);
        }

        fclose($handle);
    }

    protected function processChunk(array $chunk, int $chunkIndex): void
    {
        $errors = [];
        $skipped = [];
        $updated = [];
        $successfulInserts = 0;

        // Process each row individually to prevent transaction deadlocks
        // and allow partial success within chunks
        foreach ($chunk as $rowIndex => $row) {
            try {
                $result = DB::transaction(function () use ($row, &$successfulInserts) {
                    $result = $this->validateAndCreateProduct($row);
                    if ($result === 'updated') {
                        return 'updated';
                    } elseif ($result !== 'skipped') {
                        $successfulInserts++;
                    }
                    return $result;
                });

                // Track updated products outside transaction
                if ($result === 'updated') {
                    $updated[] = [
                        'row' => ($chunkIndex * $this->chunkSize) + $rowIndex + 2,
                        'data' => $row,
                        'reason' => 'Product updated successfully',
                    ];
                }

                // Track skipped items outside transaction
                if ($this->lastValidationResult === 'skipped') {
                    $skipped[] = [
                        'row' => ($chunkIndex * $this->chunkSize) + $rowIndex + 2,
                        'data' => $row,
                        'reason' => 'SKU already exists',
                    ];
                }
            } catch (\Exception $e) {
                // Log the error for debugging
                Log::error('Import row processing failed', [
                    'row_number' => ($chunkIndex * $this->chunkSize) + $rowIndex + 2,
                    'error' => $e->getMessage(),
                    'data' => $row,
                    'chunk_index' => $chunkIndex,
                    'row_index' => $rowIndex
                ]);

                $errors[] = [
                    'row' => ($chunkIndex * $this->chunkSize) + $rowIndex + 2,
                    'data' => $row,
                    'error' => $e->getMessage(),
                ];
            }
        }

        // Update progress atomically to avoid race conditions
        DB::transaction(function () use ($chunk, $successfulInserts, $errors, $skipped, $updated) {
            $this->importJob->increment('processed_rows', count($chunk));
            $this->importJob->increment('successful_rows', $successfulInserts);
            $this->importJob->increment('failed_rows', count($errors));

            // Update metadata counts
            $metadata = $this->importJob->metadata ?? [];
            $currentSkipped = $metadata['skipped_count'] ?? 0;
            $currentUpdated = $metadata['updated_count'] ?? 0;

            $metadata['skipped_count'] = $currentSkipped + count($skipped);
            $metadata['updated_count'] = $currentUpdated + count($updated);
            $this->importJob->metadata = $metadata;

            if (!empty($errors)) {
                $existingErrors = $this->importJob->errors ?? [];
                $this->importJob->errors = array_merge($existingErrors, $errors);
            }

            if (!empty($skipped)) {
                $existingSkipped = $metadata['skipped'] ?? [];
                $metadata['skipped'] = array_merge($existingSkipped, $skipped);
                $this->importJob->metadata = $metadata;
            }

            if (!empty($updated)) {
                $existingUpdated = $metadata['updated'] ?? [];
                $metadata['updated'] = array_merge($existingUpdated, $updated);
                $this->importJob->metadata = $metadata;
            }

            $this->importJob->save();
        });

        // Broadcast progress update
        $this->broadcastProgress();
    }

    protected function validateAndCreateProduct(array $row): string|null
    {
        $this->lastValidationResult = null;
        $validatedData = $this->validateRow($row);

        // Check if SKU already exists
        if (!empty($validatedData['sku'])) {
            $existingProduct = Product::where('merchant_id', $this->importJob->merchant_id)
                ->where('sku', $validatedData['sku'])
                ->first();

            if ($existingProduct) {
                // Handle based on import mode
                if ($this->importJob->import_mode === 'ignore_duplicates') {
                    // Skip duplicates in ignore_duplicates mode
                    $this->lastValidationResult = 'skipped';
                    return 'skipped';
                } elseif ($this->importJob->import_mode === 'update_existing') {
                    // Update existing product in update_existing mode
                    $existingProduct->update([
                        'name' => $validatedData['name'],
                        'description' => $validatedData['description'] ?? null,
                        'price' => $validatedData['price'],
                        'stock_quantity' => $validatedData['stock_quantity'] ?? 0,
                        'is_active' => $validatedData['is_active'] ?? true,
                        'metadata' => $validatedData['metadata'] ?? null,
                        'updated_at' => now(),
                    ]);

                    $this->lastValidationResult = 'updated';
                    return 'updated';
                }
            }
        }

        // Create new product (no existing SKU found)
        Product::create([
            'merchant_id' => $this->importJob->merchant_id,
            'sku' => $validatedData['sku'] ?? null,
            'name' => $validatedData['name'],
            'description' => $validatedData['description'] ?? null,
            'price' => $validatedData['price'],
            'stock_quantity' => $validatedData['stock_quantity'] ?? 0,
            'is_active' => $validatedData['is_active'] ?? true,
            'metadata' => $validatedData['metadata'] ?? null,
        ]);

        return null;
    }

    protected function validateRow(array $row): array
    {
        $validated = [];

        // Required fields
        if (empty($row['name'])) {
            throw new \Exception('Product name is required');
        }
        $validated['name'] = trim($row['name']);

        if (empty($row['price'])) {
            throw new \Exception('Product price is required');
        }
        $price = trim($row['price']);
        if (!is_numeric($price) || $price < 0) {
            throw new \Exception('Product price must be a valid positive number');
        }
        $validated['price'] = $price;

        // Optional fields
        if (!empty($row['sku'])) {
            $validated['sku'] = trim($row['sku']);
        }

        if (!empty($row['description'])) {
            $validated['description'] = trim($row['description']);
        }

        if (!empty($row['stock_quantity'])) {
            $stock = trim($row['stock_quantity']);
            if (!is_numeric($stock) || $stock < 0) {
                throw new \Exception('Stock quantity must be a valid non-negative number');
            }
            $validated['stock_quantity'] = (int) $stock;
        }

        if (isset($row['is_active'])) {
            $validated['is_active'] = in_array(strtolower(trim($row['is_active'])), ['1', 'true', 'yes', 'active']);
        }

        return $validated;
    }

    protected function broadcastProgress(): void
    {
        // Only broadcast progress if we have valid total_rows to avoid division by zero
        if ($this->importJob->total_rows > 0) {
            broadcast(new \App\Events\ImportProgressUpdated($this->importJob))->toOthers();
        }
    }

    protected function sendCompletionNotification(): void
    {
        // Send email notification to merchant
        $this->importJob->merchant->notify(new \App\Notifications\ImportCompleted($this->importJob));
    }

    protected function handleError(\Exception $e): void
    {
        Log::error('Product import failed', [
            'import_job_id' => $this->importJob->id,
            'error' => $e->getMessage(),
        ]);

        $this->importJob->update([
            'status' => 'failed',
            'completed_at' => now(),
            'errors' => array_merge($this->importJob->errors ?? [], [
                [
                    'type' => 'system_error',
                    'error' => $e->getMessage(),
                    'timestamp' => now()->toISOString(),
                ]
            ]),
        ]);

        // Send failure notification
        $this->importJob->merchant->notify(new \App\Notifications\ImportFailed($this->importJob));
    }
}
