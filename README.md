# Expense Logger API

Node.js + Express + PostgreSQL backend for the Expense Logger app. This repo is **standalone**; the mobile app is in a separate repository.

## Requirements

- Node.js 18+
- PostgreSQL 14+ (local or hosted)

## Setup

### 1. Install dependencies

```bash
cd backend
npm install
```

### 2. Create PostgreSQL database

```bash
# Using psql (replace with your user and DB name)
createdb expence_logger
```

Or with Docker:

```bash
docker run --name expence-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=expence_logger -p 5432:5432 -d postgres:16-alpine
```

### 3. Environment variables

Copy the example env and set your database URL:

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/expence_logger
```

Or use separate variables:

```env
PG_HOST=localhost
PG_PORT=5432
PG_USER=postgres
PG_PASSWORD=postgres
PG_DATABASE=expence_logger
```

### 4. Initialize the database

Creates the `expenses` table and indexes:

```bash
npm run db:init
```

### 5. Start the server

```bash
# Development (restarts on file changes)
npm run dev

# Production
npm start
```

API base URL: `http://localhost:3000`

### 6. AWS S3 (optional – receipt image uploads)

For presigned direct upload to S3, set in `.env`:

```env
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=eu-west-3
S3_BUCKET=amzn-s3-expence-logger-bucket
```

**S3 bucket CORS** (required for direct upload from the app): in the bucket → Permissions → CORS, add:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedOrigins": ["*"],
    "ExposeHeaders": []
  }
]
```

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/api/expenses` | List expenses (optional: `?category=&startDate=&endDate=`) |
| GET | `/api/expenses/:id` | Get one expense |
| POST | `/api/expenses/presign-photo` | Get presigned PUT URL for S3 upload (body: `{ contentType }`) |
| POST | `/api/expenses` | Create expense (body: expense without id, or with id) |
| PUT | `/api/expenses/:id` | Update expense |
| DELETE | `/api/expenses/:id` | Delete expense |

### Expense body (POST / PUT)

- `amount` (string, required for POST)
- `currency`: `"AMD"` \| `"USD"` \| `"EUR"`
- `category`: string or null
- `merchant`: string
- `note`: string
- `date`: ISO date string
- `paymentMethod`: `"Cash"` \| `"Card"`
- `photos`: array of strings (S3 keys from presigned upload, or legacy URLs)
- `id`: optional for POST (server generates if omitted)

Responses include `photos` (display URLs, presigned when S3 is used) and `photoKeys` (keys to send back on update). Response dates are ISO 8601 strings.
