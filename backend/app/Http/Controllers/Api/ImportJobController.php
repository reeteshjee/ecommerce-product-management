<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ImportJob;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ImportJobController extends Controller
{
    /**
     * Display a listing of import jobs.
     */
    public function index(Request $request): JsonResponse
    {
        $query = ImportJob::where('merchant_id', $request->user()->id);

        // Filter by status if provided
        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        $importJobs = $query->orderBy('created_at', 'desc')
            ->paginate($request->get('per_page', 15));

        return response()->json($importJobs);
    }

    /**
     * Display the specified import job.
     */
    public function show(Request $request, ImportJob $importJob): JsonResponse
    {
        // Ensure import job belongs to merchant
        if ($importJob->merchant_id !== $request->user()->id) {
            abort(404);
        }

        return response()->json($importJob);
    }

    /**
     * Cancel an import job.
     */
    public function cancel(Request $request, ImportJob $importJob): JsonResponse
    {
        // Ensure import job belongs to merchant
        if ($importJob->merchant_id !== $request->user()->id) {
            abort(404);
        }

        // Only allow canceling if job is pending or processing
        if (!in_array($importJob->status, ['pending', 'processing'])) {
            return response()->json([
                'error' => 'Cannot cancel a job that is already completed or failed.'
            ], 422);
        }

        $importJob->update([
            'status' => 'failed',
            'errors' => array_merge($importJob->errors ?? [], [
                [
                    'type' => 'user_cancelled',
                    'error' => 'Import cancelled by user',
                    'timestamp' => now()->toISOString(),
                ]
            ]),
            'completed_at' => now(),
        ]);

        return response()->json([
            'message' => 'Import job cancelled successfully',
            'import_job' => $importJob,
        ]);
    }

    /**
     * Retry a failed import job.
     */
    public function retry(Request $request, ImportJob $importJob): JsonResponse
    {
        // Ensure import job belongs to merchant
        if ($importJob->merchant_id !== $request->user()->id) {
            abort(404);
        }

        // Only allow retrying failed jobs
        if ($importJob->status !== 'failed') {
            return response()->json([
                'error' => 'Can only retry failed import jobs.'
            ], 422);
        }

        // Reset job status and counters
        $importJob->update([
            'status' => 'pending',
            'processed_rows' => 0,
            'successful_rows' => 0,
            'failed_rows' => 0,
            'started_at' => null,
            'completed_at' => null,
            'errors' => array_filter($importJob->errors ?? [], function ($error) {
                return !isset($error['type']) || $error['type'] !== 'user_cancelled';
            }),
        ]);

        // Dispatch the job again
        \App\Jobs\ProcessProductImport::dispatch($importJob);

        return response()->json([
            'message' => 'Import job queued for retry',
            'import_job' => $importJob,
        ]);
    }

    /**
     * Get import statistics for the merchant.
     */
    public function statistics(Request $request): JsonResponse
    {
        $merchantId = $request->user()->id;

        // Get basic statistics using database-agnostic queries
        $stats = ImportJob::where('merchant_id', $merchantId)
            ->selectRaw('
                COUNT(*) as total_imports,
                SUM(CASE WHEN status = "completed" THEN 1 ELSE 0 END) as completed_imports,
                SUM(CASE WHEN status = "failed" THEN 1 ELSE 0 END) as failed_imports,
                SUM(CASE WHEN status = "processing" THEN 1 ELSE 0 END) as processing_imports,
                SUM(successful_rows) as total_successful_rows,
                SUM(failed_rows) as total_failed_rows
            ')
            ->first();

        // Calculate average processing time in PHP (database-agnostic)
        $completedJobs = ImportJob::where('merchant_id', $merchantId)
            ->where('status', 'completed')
            ->whereNotNull('started_at')
            ->whereNotNull('completed_at')
            ->get(['started_at', 'completed_at']);

        $processingTimes = [];
        foreach ($completedJobs as $job) {
            if ($job->started_at && $job->completed_at) {
                $processingTimes[] = $job->started_at->diffInSeconds($job->completed_at);
            }
        }

        $stats->avg_processing_time = count($processingTimes) > 0 
            ? round(array_sum($processingTimes) / count($processingTimes), 2) 
            : null;

        return response()->json($stats);
    }

    /**
     * Stream import job updates for the merchant as Server-Sent Events (SSE)-style stream.
     */
    public function stream(Request $request)
    {
        $merchantId = $request->user()->id;

        $response = new StreamedResponse(function () use ($merchantId) {
            // Set unlimited execution time for streaming
            set_time_limit(0);
            ignore_user_abort(false);
            
            // Disable output buffering
            if (ob_get_level() > 0) {
                ob_end_clean();
            }

            // Send initial connection message
            echo ": connected\n\n";
            @ob_flush();
            @flush();

            $iteration = 0;
            $maxIterations = 3600; // Max 2 hours (3600 iterations * 2 seconds)
            
            while ($iteration < $maxIterations) {
                // Check if client disconnected
                if (connection_aborted()) {
                    break;
                }

                try {
                    $jobs = ImportJob::where('merchant_id', $merchantId)
                        ->whereIn('status', ['pending', 'processing'])
                        ->orderBy('created_at', 'desc')
                        ->get()
                        ->map(function ($job) {
                            return [
                                'id' => $job->id,
                                'file_name' => $job->file_name,
                                'status' => $job->status,
                                'total_rows' => $job->total_rows,
                                'processed_rows' => $job->processed_rows,
                                'successful_rows' => $job->successful_rows,
                                'failed_rows' => $job->failed_rows,
                                'progress_percentage' => $job->total_rows > 0 
                                    ? round(($job->processed_rows / $job->total_rows) * 100, 2) 
                                    : 0,
                                'created_at' => $job->created_at?->toISOString(),
                                'started_at' => $job->started_at?->toISOString(),
                                'completed_at' => $job->completed_at?->toISOString(),
                            ];
                        })
                        ->toArray();

                    echo "data: " . json_encode($jobs) . "\n\n";
                    @ob_flush();
                    @flush();

                    // If no processing jobs, check less frequently
                    if (empty($jobs)) {
                        sleep(5);
                    } else {
                        sleep(2);
                    }
                } catch (\Exception $e) {
                    // Log error but continue streaming
                    error_log('Stream error: ' . $e->getMessage());
                    echo ": error\n\n";
                    @ob_flush();
                    @flush();
                    sleep(2);
                }

                $iteration++;
            }
        });

        $response->headers->set('Content-Type', 'text/event-stream');
        $response->headers->set('Cache-Control', 'no-cache, no-store, must-revalidate');
        $response->headers->set('Connection', 'keep-alive');
        $response->headers->set('X-Accel-Buffering', 'no'); // Disable nginx buffering
        
        // CORS headers if needed
        $response->headers->set('Access-Control-Allow-Origin', '*');
        $response->headers->set('Access-Control-Allow-Credentials', 'true');

        return $response;
    }
}
