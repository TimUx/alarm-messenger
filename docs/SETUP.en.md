# Server Setup Guide

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
  - [Step 1: Install Dependencies](#step-1-install-dependencies)
  - [Step 2: Configure Environment Variables](#step-2-configure-environment-variables)
  - [Step 3: Build Application](#step-3-build-application)
  - [Step 4: Start Server](#step-4-start-server)
  - [Step 5: Create Admin User](#step-5-create-admin-user)
  - [Step 6: Verify Installation](#step-6-verify-installation)
- [Production Deployment](#production-deployment)
  - [Systemd Service](#systemd-service)
  - [PM2 Process Manager](#pm2-process-manager)
- [Security](#security)
- [Maintenance](#maintenance)

## Prerequisites

- Node.js 22 or higher
- npm or yarn
- SQLite3 (included in dependencies)

## Step 1: Install Dependencies

```bash
cd server
npm install
```

## Step 2: Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` file with your configuration:

```env
# Server Configuration
PORT=3000
NODE_ENV=production

# Database
DATABASE_PATH=./data/alarm-messenger.db

# Security
API_SECRET_KEY=your-secret-key-here
JWT_SECRET=your-jwt-secret-here

# Server URL for QR codes
SERVER_URL=http://localhost:3000

# CORS Configuration
CORS_ORIGINS=*
```

**Important:** 
- Keep your API keys secure
- Never commit `.env` file to version control
- Use strong, random values for API_SECRET_KEY and JWT_SECRET

## Step 3: Build the Application

```bash
npm run build
```

This will compile TypeScript to JavaScript in the `dist` directory.

## Step 4: Start the Server

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server will start on the port specified in `.env` (default: 3000).

**Note:** The system uses WebSocket for push notifications. FCM (Firebase) and APNs are optionally configurable but not required.

## Step 5: Create Admin User

On first start there are no admin users yet. Create the first administrator using the init endpoint:

```bash
curl -X POST http://localhost:3000/api/admin/init \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "your-secure-password"
  }'
```

This endpoint can only be called when **no** admin users exist yet. Afterwards, the admin can create additional users via `POST /api/admin/users`.

## Step 6: Verify Installation

Test the health endpoint:

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2024-12-07T19:00:00.000Z"
}
```

## Database

The SQLite database is automatically created at first run in the `data` directory.

### Database Schema

**emergencies**
- `id` (TEXT, PRIMARY KEY)
- `emergency_number` (TEXT)
- `emergency_date` (TEXT)
- `emergency_keyword` (TEXT)
- `emergency_description` (TEXT)
- `emergency_location` (TEXT)
- `created_at` (TEXT)
- `active` (INTEGER)
- `groups` (TEXT, optional – comma-separated group codes)

**devices**
- `id` (TEXT, PRIMARY KEY)
- `device_token` (TEXT, UNIQUE)
- `registration_token` (TEXT)
- `platform` (TEXT)
- `registered_at` (TEXT)
- `active` (INTEGER)
- `first_name` (TEXT)
- `last_name` (TEXT)
- `qual_machinist` (INTEGER)
- `qual_agt` (INTEGER)
- `qual_paramedic` (INTEGER)
- `leadership_role` (TEXT)
- `fcm_token` (TEXT)
- `apns_token` (TEXT)
- `qr_code_data` (TEXT)
- `registration_expires_at` (TEXT)

**responses**
- `id` (TEXT, PRIMARY KEY)
- `emergency_id` (TEXT, FOREIGN KEY)
- `device_id` (TEXT, FOREIGN KEY)
- `participating` (INTEGER)
- `responded_at` (TEXT)

**admin_users**
- `id` (TEXT, PRIMARY KEY)
- `username` (TEXT, UNIQUE)
- `password_hash` (TEXT)
- `full_name` (TEXT)
- `role` (TEXT – `"admin"` or `"operator"`)
- `created_at` (TEXT)

**groups**
- `code` (TEXT, PRIMARY KEY)
- `name` (TEXT)
- `description` (TEXT)
- `created_at` (TEXT)

**device_groups**
- `device_id` (TEXT, FOREIGN KEY)
- `group_code` (TEXT, FOREIGN KEY)
- `assigned_at` (TEXT)

**notification_outbox** (per-device notification delivery tracking)
- `id` (TEXT, PRIMARY KEY)
- `emergency_id` (TEXT, FOREIGN KEY)
- `device_id` (TEXT, FOREIGN KEY)
- `channel` (TEXT – `"fcm"`, `"apns"` or `"websocket"`)
- `status` (TEXT – `"pending"`, `"delivered"` or `"failed"`)
- `retry_count` (INTEGER)
- `last_error` (TEXT)
- `created_at` (TEXT)
- `updated_at` (TEXT)

**revoked_tokens** (JWT blacklist)
- `token_hash` (TEXT, PRIMARY KEY)
- `expires_at` (TEXT)

### Backup Database

```bash
cp data/alarm-messenger.db data/alarm-messenger.db.backup
```

## Production Deployment

### Using PM2

```bash
# Install PM2 globally
npm install -g pm2

# Start server with PM2
pm2 start dist/index.js --name alarm-messenger

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup
```

### Using Docker

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3000

CMD ["node", "dist/index.js"]
```

Build and run:

```bash
docker build -t alarm-messenger-server .
docker run -p 3000:3000 --env-file .env -v $(pwd)/data:/app/data alarm-messenger-server
```

### Using systemd

Create `/etc/systemd/system/alarm-messenger.service`:

```ini
[Unit]
Description=Alarm Messenger Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/alarm-messenger/server
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl enable alarm-messenger
sudo systemctl start alarm-messenger
sudo systemctl status alarm-messenger
```

## HTTPS/SSL Setup

### Tell the server about the reverse proxy

When the server runs behind a reverse proxy, set this in `.env`:

```env
TRUST_PROXY=1
```

The value is the number of proxies in front of the server, or a comma-separated list of their addresses or subnets (e.g. `172.18.0.0/16`). Without it all devices share a single request limit, and admin logins over HTTPS fail in production.

Port 3000 must then not be reachable from outside, otherwise clients can fake their address and bypass the limit. In `docker-compose.yml`, bind it to the local machine: `"127.0.0.1:3000:3000"`. Without a reverse proxy leave `TRUST_PROXY` empty.

### Using Nginx as Reverse Proxy

Install Nginx:
```bash
sudo apt-get install nginx
```

Create `/etc/nginx/sites-available/alarm-messenger`:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable site:
```bash
sudo ln -s /etc/nginx/sites-available/alarm-messenger /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

Setup SSL with Let's Encrypt:
```bash
sudo apt-get install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

### Using Caddy

Create `Caddyfile`:

```
your-domain.com {
    reverse_proxy localhost:3000
}
```

Run Caddy:
```bash
caddy run
```

## Monitoring

### Logs

View logs:
```bash
# PM2
pm2 logs alarm-messenger

# systemd
sudo journalctl -u alarm-messenger -f

# Docker
docker logs -f container-name
```

### Health Checks

Setup a cron job to check server health:

```bash
# Add to crontab
*/5 * * * * curl -f http://localhost:3000/health || echo "Server down" | mail -s "Alert" admin@example.com
```

## Performance Tuning

### Node.js Options

```bash
# Increase memory limit
NODE_OPTIONS="--max-old-space-size=4096" npm start
```

### Database Optimization

```bash
# Vacuum database periodically
sqlite3 data/alarm-messenger.db "VACUUM;"
```

## Security Checklist

- [ ] Use HTTPS in production
- [ ] Keep API keys secure
- [ ] Enable firewall rules
- [ ] Implement API authentication
- [ ] Regular security updates
- [ ] Monitor access logs
- [ ] Backup database regularly
- [ ] Use strong API_SECRET_KEY and JWT_SECRET
- [ ] Limit CORS origins in production
- [ ] Enable rate limiting

## Troubleshooting

### Server won't start

1. Check Node.js version: `node --version`
2. Check if port is available: `lsof -i :3000`
3. Check environment variables: `cat .env`
4. Check logs for errors

### Database errors

1. Ensure `data` directory exists and is writable
2. Check database file permissions
3. Verify SQLite3 is installed

### Push notifications not working

1. Verify WebSocket connection
2. Check that devices are connected to the WebSocket server
3. Check server logs for WebSocket errors
4. Ensure devices are properly registered

## Updating

```bash
# Pull latest changes
git pull

# Install dependencies
npm install

# Rebuild
npm run build

# Restart server
pm2 restart alarm-messenger
```

## Support

For issues, check:
1. Server logs
2. Database integrity
3. Network connectivity
4. WebSocket connection
5. GitHub issues

## Next Steps

After setup:
1. Test API endpoints
2. Generate QR codes for device registration
3. Setup monitoring
4. Configure backups
5. Setup mobile apps
