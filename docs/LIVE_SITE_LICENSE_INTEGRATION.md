# VSmart AI — Live Website Licensing & Windows `.exe` Distribution Guide

## 1. End-to-End Customer Flow
1. Customer logs in or signs up on your live website and purchases **VSmart AI**.
2. Your payment webhook (Razorpay / Stripe) generates a unique license key (`VSMART-XXXX-XXXX-XXXX`) and stores it in your database (`bound_machine_id = NULL`).
3. Customer downloads `VSmart-AI-Setup-1.0.0.exe` from their website dashboard and copies their license key.
4. On first launch on their Windows laptop, VSmart opens the **1-Laptop License Activation Screen** and computes a privacy-preserving SHA-256 hardware fingerprint (`machineId`, e.g., `VSM-8A4F12C9-...`).
5. VSmart sends `{ licenseKey, machineId, deviceName }` to your live website backend (`POST /api/license/activate`):
   - **First laptop:** `bound_machine_id` is empty -> bind to this laptop & return signed token.
   - **Same laptop later:** `bound_machine_id === machineId` -> allowed!
   - **Different laptop:** `bound_machine_id !== machineId` -> return HTTP `409` with `code: "DEVICE_LIMIT_REACHED"`.

---

## 2. Database Schema (Live Website)
```sql
CREATE TABLE licenses (
  id SERIAL PRIMARY KEY,
  license_key VARCHAR(32) UNIQUE NOT NULL,
  customer_email VARCHAR(160) NOT NULL,
  customer_name VARCHAR(120),
  plan VARCHAR(20) NOT NULL DEFAULT 'pro',
  status VARCHAR(20) NOT NULL DEFAULT 'active', -- 'active' | 'revoked'
  bound_machine_id VARCHAR(64),
  bound_device_name VARCHAR(120),
  activated_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  reset_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## 3. REST API Contract Expected by VSmart Desktop `.exe`
Set `VSMART_LICENSE_SERVER_URL="https://your-live-site.com"` and `VSMART_BUY_URL="https://your-live-site.com/vsmart"` in your build environment.

### `POST /api/license/activate`
Request:
```json
{
  "licenseKey": "VSMART-7K4M-9P2Q-X8R3",
  "machineId": "VSM-8A4F12C9-01BC92A4-55D01E22",
  "deviceName": "LAPTOP-SHUBHAM (win32/x64)"
}
```
Success (`200`):
```json
{
  "ok": true,
  "token": "<hmac-or-jwt-signed-token>",
  "customerEmail": "buyer@example.com",
  "customerName": "Buyer Name",
  "plan": "pro",
  "activatedAt": "2026-12-12T00:00:00.000Z",
  "expiresAt": null
}
```
Already bound to another laptop (`409`):
```json
{
  "ok": false,
  "code": "DEVICE_LIMIT_REACHED",
  "error": "This license key is already activated on another laptop."
}
```

### `POST /api/license/verify`
Request: `{ "licenseKey": "...", "machineId": "...", "token": "..." }`  
Response: `{ "ok": true }` or `{ "ok": false, "error": "License revoked or expired" }`

### `POST /api/license/deactivate`
Request: `{ "licenseKey": "...", "machineId": "..." }`  
Action: Clear `bound_machine_id = NULL` (only if `bound_machine_id === machineId`) so the buyer can move VSmart to a new laptop.

---

## 4. Building the Windows `.exe` Installer
### Option A — Automated on GitHub Actions (Recommended)
1. Push this repo to GitHub.
2. Open **Actions -> Build VSmart AI Windows Installer (.exe) -> Run workflow**.
3. Download the ready `VSmart-AI-Setup-1.0.0.exe` artifact and upload it to your live website's protected downloads storage.

### Option B — On Your Own Windows Laptop
```bash
npm install
npm install -D electron electron-builder
npm run dist:win
```
Your installer will be created at `release/VSmart-AI-Setup-1.0.0.exe`.
