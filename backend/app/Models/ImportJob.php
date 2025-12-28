<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ImportJob extends Model
{
    protected $fillable = [
        'merchant_id',
        'file_name',
        'file_path',
        'status',
        'import_mode',
        'total_rows',
        'processed_rows',
        'successful_rows',
        'failed_rows',
        'errors',
        'metadata',
        'started_at',
        'completed_at',
    ];

    protected $casts = [
        'total_rows' => 'integer',
        'processed_rows' => 'integer',
        'successful_rows' => 'integer',
        'failed_rows' => 'integer',
        'errors' => 'array',
        'metadata' => 'array',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    protected $appends = [
        'progress_percentage',
        'skipped_count',
        'updated_count',
        'skipped_products',
        'updated_products',
    ];

    public function merchant(): BelongsTo
    {
        return $this->belongsTo(Merchant::class);
    }

    public function getProgressPercentageAttribute(): float
    {
        if (empty($this->total_rows) || $this->total_rows <= 0) {
            return 0.0;
        }

        // Ensure processed_rows doesn't exceed total_rows
        $processed = min($this->processed_rows, $this->total_rows);

        return round(($processed / $this->total_rows) * 100, 2);
    }

    public function getSkippedCountAttribute(): int
    {
        return $this->metadata['skipped_count'] ?? 0;
    }

    public function getUpdatedCountAttribute(): int
    {
        return $this->metadata['updated_count'] ?? 0;
    }

    public function getSkippedProductsAttribute(): array
    {
        return $this->metadata['skipped'] ?? [];
    }

    public function getUpdatedProductsAttribute(): array
    {
        return $this->metadata['updated'] ?? [];
    }

    public function isCompleted(): bool
    {
        return in_array($this->status, ['completed', 'failed']);
    }

    public function isRunning(): bool
    {
        return $this->status === 'processing';
    }
}
