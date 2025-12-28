<?php

namespace App\Notifications;

use App\Models\ImportJob;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ImportCompleted extends Notification implements ShouldQueue
{
    use Queueable;

    protected ImportJob $importJob;

    /**
     * Create a new notification instance.
     */
    public function __construct(ImportJob $importJob)
    {
        $this->importJob = $importJob;
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Product Import Completed')
            ->greeting('Hello ' . $notifiable->name . '!')
            ->line('Your product import has been completed successfully.')
            ->line('**Import Details:**')
            ->line('File: ' . $this->importJob->file_name)
            ->line('Total Products: ' . $this->importJob->total_rows)
            ->line('Successfully Imported: ' . $this->importJob->successful_rows)
            ->line('Failed: ' . $this->importJob->failed_rows)
            ->when($this->importJob->failed_rows > 0, function ($mail) {
                return $mail->action('View Errors', route('import-jobs.show', $this->importJob));
            })
            ->line('Completed at: ' . $this->importJob->completed_at->format('Y-m-d H:i:s'))
            ->salutation('Best regards, E-commerce Platform Team');
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'import_job_id' => $this->importJob->id,
            'status' => 'completed',
            'file_name' => $this->importJob->file_name,
            'total_rows' => $this->importJob->total_rows,
            'successful_rows' => $this->importJob->successful_rows,
            'failed_rows' => $this->importJob->failed_rows,
        ];
    }
}
