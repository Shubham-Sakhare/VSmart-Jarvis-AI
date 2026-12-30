import { timingSafeEqual } from 'node:crypto';
import type express from 'express';
import { z } from 'zod';
import { createRateLimiter } from '../middleware/security.ts';
import {
  activateCurrentDevice,
  activateLicenseLocally,
  deactivateCurrentDevice,
  deactivateLicenseLocally,
  getCurrentDeviceLicenseStatus,
  issueLicenseRecord,
  listIssuedLicenses,
  maskLicenseKey,
  revokeLicenseRecord,
} from '../services/licenseService.ts';

const activateLicenseSchema = z.object({
  licenseKey: z.string().trim().min(10).max(40),
  email: z.string().trim().email().max(160).optional(),
  machineId: z.string().trim().min(6).max(80).optional(),
  deviceName: z.string().trim().max(120).optional(),
});

const issueLicenseSchema = z.object({
  customerEmail: z.string().trim().email().max(160),
  customerName: z.string().trim().max(120).optional(),
  plan: z.enum(['standard', 'pro', 'lifetime']).default('pro'),
  validDays: z.number().int().min(1).max(3650).nullable().optional(),
});

function isLicenseAdminAuthorized(req: express.Request): boolean {
  const configuredKey = process.env.VSMART_LICENSE_ADMIN_KEY?.trim();
  if (configuredKey) {
    const provided = String(req.headers['x-vsmart-admin-key'] ?? '');
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(configuredKey, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
  // Fail closed in production; allow local testing in dev mode when no remote server is attached
  return process.env.NODE_ENV !== 'production';
}

export function registerLicenseRoutes(app: express.Express): void {
  const activateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
    keyPrefix: 'license_activate',
  });

  app.get('/api/license/status', async (req, res) => {
    const forceVerify = req.query.verify === '1' || req.query.verify === 'true';
    const status = await getCurrentDeviceLicenseStatus({ forceVerify });
    res.json(status);
  });

  app.post('/api/license/activate', activateLimiter, async (req, res) => {
    const parsed = activateLicenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: 'कृपया सही Email और License Key दर्ज करें (जैसे D94D-E66D-99D8-C74C)।',
      });
      return;
    }

    // If a remote client sends its own machineId directly to this server acting as a live license backend
    if (
      parsed.data.machineId &&
      parsed.data.deviceName &&
      process.env.VSMART_LICENSE_SERVER_MODE === 'authority'
    ) {
      const result = activateLicenseLocally({
        licenseKey: parsed.data.licenseKey,
        machineId: parsed.data.machineId,
        deviceName: parsed.data.deviceName,
      });
      if (!result.ok) {
        const httpStatus =
          result.code === 'DEVICE_LIMIT_REACHED' ? 409 : result.code === 'NOT_FOUND' ? 404 : 400;
        res.status(httpStatus).json(result);
        return;
      }
      res.json({
        ok: true,
        token: result.token,
        customerEmail: result.record.customerEmail,
        customerName: result.record.customerName,
        plan: result.record.plan,
        activatedAt: result.record.activatedAt,
        expiresAt: result.record.expiresAt,
      });
      return;
    }

    const activated = await activateCurrentDevice(parsed.data.licenseKey, {
      email: parsed.data.email,
    });
    if (!activated.ok) {
      res.status(activated.httpStatus).json({
        ok: false,
        code: activated.code,
        error: activated.error,
      });
      return;
    }
    res.json({ ok: true, status: activated.status });
  });

  app.post('/api/license/verify', async (_req, res) => {
    const status = await getCurrentDeviceLicenseStatus({ forceVerify: true });
    res.json({ ok: status.activated, status });
  });

  app.post('/api/license/deactivate', async (_req, res) => {
    const result = await deactivateCurrentDevice();
    const status = await getCurrentDeviceLicenseStatus();
    res.json({ ...result, status });
  });

  // Payment Webhook / Admin License Key Issuance
  app.post('/api/license/issue', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized license issuance request.' });
      return;
    }
    const parsed = issueLicenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid customerEmail is required.' });
      return;
    }
    const record = issueLicenseRecord({
      customerEmail: parsed.data.customerEmail,
      customerName: parsed.data.customerName,
      plan: parsed.data.plan,
      validDays: parsed.data.validDays ?? (parsed.data.plan === 'lifetime' ? null : 365),
    });
    res.status(201).json({ ok: true, license: record });
  });

  app.get('/api/license/admin/list', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const list = listIssuedLicenses().map((r) => ({
      ...r,
      maskedKey: maskLicenseKey(r.licenseKey),
    }));
    res.json({ licenses: list });
  });

  app.post('/api/license/admin/reset-device', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const licenseKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    const result = deactivateLicenseLocally({
      licenseKey,
      machineId: '',
      forceAdminReset: true,
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/license/admin/revoke', (req, res) => {
    if (!isLicenseAdminAuthorized(req)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const licenseKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    const ok = revokeLicenseRecord(licenseKey);
    res.status(ok ? 200 : 404).json({ ok });
  });
}
