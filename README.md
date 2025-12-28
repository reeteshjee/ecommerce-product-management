# E-commerce Product Management Platform

## Setup Instructions

### Prerequisites
- **PHP** 8.2+ with PDO, OpenSSL, Mbstring, Tokenizer, XML, Ctype, JSON  
- **Composer**  
- **Node.js** 16+ and npm  
- **Database:** SQLite (default) or MySQL 5.7+ / MariaDB 10.3+  

---

### Backend Setup
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve  # http://localhost:8000
php artisan queue:work  # required for imports
```

### Frontend Setup
```bash
cd frontend
npm install
npm run dev  # http://localhost:5173
```

## Environment Configuration

### Database

```env
# SQLite (default)
DB_CONNECTION=sqlite

# MySQL (recommended)
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=ecommerce_platform
DB_USERNAME=root
DB_PASSWORD=your_password
```

### Email

```env
# Log only (default)
MAIL_MAILER=log

# SMTP (recommended)
MAIL_MAILER=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your-email@gmail.com
MAIL_PASSWORD=your-app-password
MAIL_ENCRYPTION=tls
```

### Queue

```env
# Database (default)
QUEUE_CONNECTION=database

# Redis (recommended for production)
QUEUE_CONNECTION=redis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
```

## Architecture Overview

### Project Structure
```
backend/        # Laravel API
  ├── app/      # Controllers, Models, Jobs, Notifications, Events
  ├── database/ # Migrations
  └── routes/   # api.php
frontend/       # React app
  ├── src/pages/
  ├── src/services/
  └── src/contexts/
generate_sample_import.php # CSV generator
```

### Design Decisions
- **Separation of Concerns:** Backend (Laravel API) and frontend (React) fully decoupled.
- **Background Jobs:** Long-running tasks (CSV import, bulk operations) handled asynchronously. Jobs are idempotent and retryable.
- **Chunked Processing:** CSV processed in small chunks (default 25 rows) to prevent memory issues.
- **Real-Time Updates:** SSE for progress updates with polling fallback.
- **Error Handling & Logging:** Structured logging, partial failure support, retry logic.

## Scaling Strategy

### 1. 100+ Concurrent Merchants
- Stateless app servers behind load balancer
- Redis cache for frequently accessed data
- Scalable queue workers for background jobs
- Database connection pooling and read replicas

### 2. 1M+ Products per Merchant
- Table partitioning or sharding by merchant_id
- Indexed columns for fast search and pagination
- Chunked processing for bulk operations

### 3. 10,000+ Collection Operations per Hour
- Dedicated queue workers
- Automatic batching of inserts/updates
- Asynchronous processing for large payloads (>1000 products)
- Synchronous processing for small payloads (<1000)

## Key Features
- Bulk CSV imports with chunked processing and background jobs
- Real-time progress updates via SSE
- Collection management with bulk operations and batching
- Robust error handling and logging

## API Reference

### Authentication
```bash
POST /api/register
POST /api/login
POST /api/logout
GET  /api/me
```

### Products
```bash
GET    /api/products
POST   /api/products
GET    /api/products/{id}
PUT    /api/products/{id}
DELETE /api/products/{id}
POST   /api/products/import
PATCH  /api/products/bulk-update
DELETE /api/products/bulk-delete
```

### Collections
```bash
GET    /api/collections
POST   /api/collections
GET    /api/collections/{id}
PUT    /api/collections/{id}
DELETE /api/collections/{id}
POST   /api/collections/bulk-add-products
POST   /api/collections/bulk-remove-products
PATCH  /api/collections/{id}/bulk-update-sort-orders
GET    /api/collections/statistics
```

### Import Jobs
```bash
GET    /api/import-jobs
GET    /api/import-jobs/{id}
GET    /api/import-jobs/stream
PATCH  /api/import-jobs/{id}/cancel
POST   /api/import-jobs/{id}/retry
```

## Sample Data Generation
```bash
php generate_sample_import.php                    # 500K rows
php generate_sample_import.php my_products.csv    # custom filename
php generate_sample_import.php large.csv 1000000  # 1M rows
```

## Troubleshooting

- **Queue not processing:** Run `php artisan queue:work`, ensure jobs table exists, check `.env`
- **Import jobs stuck:** Queue worker must be running, check logs and file storage
- **Email issues:** Configure SMTP in `.env`, check `backend/storage/logs`
- **Memory issues:** Increase PHP memory, reduce chunk size, use MySQL for large datasets