<?php

namespace App\Events;

use App\Models\ImportJob;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ImportProgressUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public ImportJob $importJob;

    /**
     * Create a new event instance.
     */
    public function __construct(ImportJob $importJob)
    {
        $this->importJob = $importJob;
    }

    /**
     * Get the channels the event should broadcast on.
     *
     * @return array<int, \Illuminate\Broadcasting\Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('merchant.' . $this->importJob->merchant_id),
        ];
    }

    /**
     * The event's broadcast name.
     */
    public function broadcastAs(): string
    {
        return 'import.progress.updated';
    }

    /**
     * Get the data to broadcast.
     *
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'import_job' => [
                'id' => $this->importJob->id,
                'status' => $this->importJob->status,
                'total_rows' => $this->importJob->total_rows,
                'processed_rows' => $this->importJob->processed_rows,
                'successful_rows' => $this->importJob->successful_rows,
                'failed_rows' => $this->importJob->failed_rows,
                'progress_percentage' => $this->importJob->progress_percentage,
                'started_at' => $this->importJob->started_at?->toISOString(),
                'completed_at' => $this->importJob->completed_at?->toISOString(),
            ]
        ];
    }
}
