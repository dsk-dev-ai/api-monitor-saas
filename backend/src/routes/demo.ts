import { Router } from 'express';
import axios from 'axios';
import { Resend } from 'resend';
import { z } from 'zod';
import { asyncHandler, AppError } from '../middleware/error';
import { authMiddleware, optionalAuth } from '../middleware/auth';
import { buildAlertEmail } from '../services/alert-email';
import { prisma } from '../config/database';
import { DEMO_LAB_MONITOR_NAME, type AuthRequest } from '../types';
import { logger } from '../utils/logger';

const router = Router();

const DEMO_MONITOR = {
  name: 'Acme Payments — Checkout',
  url: 'https://api.acme.dev/v1/checkout',
  method: 'POST',
  interval: 30,
};

const LAB_TARGET_PATH = '/api/v1/demo/target';
const LAB_INTERVAL_SECONDS = 30;

const checkSchema = z.object({
  state: z.enum(['healthy', 'broken']).default('broken'),
  sendEmail: z.boolean().optional().default(false),
});

const labStateSchema = z.object({
  state: z.enum(['healthy', 'broken']),
});

function demoRequestId(): string {
  return `req_${Math.random().toString(36).slice(2, 10)}`;
}

function maskEmail(value: string | undefined): string | null {
  if (!value) return null;
  const [local, domain] = value.split('@');
  if (!local || !domain) return null;
  const visible = local.slice(0, 1);
  return `${visible}${'*'.repeat(Math.max(local.length - 1, 1))}@${domain}`;
}

function resolveEmailTargets(req: AuthRequest) {
  const fromEmail = process.env.ALERT_FROM_EMAIL || process.env.FROM_EMAIL;
  const accountEmail = req.user?.email;
  const toEmail = accountEmail || process.env.ALERT_TO_EMAIL || process.env.FROM_EMAIL;

  return {
    fromEmail,
    toEmail,
    recipientSource: accountEmail ? 'account' : 'configured',
  } as const;
}

function labStateFromUrl(url: string): 'healthy' | 'broken' {
  return url.includes('state=broken') ? 'broken' : 'healthy';
}

function labTargetUrl(req: AuthRequest, state: 'healthy' | 'broken'): string {
  return `${req.protocol}://${req.get('host')}${LAB_TARGET_PATH}?state=${state}`;
}

async function performLabCheck(state: 'healthy' | 'broken') {
  const port = process.env.PORT || '3001';
  const targetUrl = `http://127.0.0.1:${port}${LAB_TARGET_PATH}?state=${state}`;
  const started = Date.now();

  try {
    const response = await axios.get(targetUrl, {
      timeout: 5000,
      validateStatus: () => true,
    });
    const responseTime = Date.now() - started;
    const isUp = response.status >= 200 && response.status < 300;
    const providerError =
      response.data && typeof response.data === 'object'
        ? response.data.error || response.data.message
        : null;

    return {
      status: (isUp ? 'up' : 'down') as 'up' | 'down',
      statusCode: response.status,
      responseTime,
      error: isUp
        ? null
        : providerError
          ? String(providerError)
          : `Expected 2xx status, got ${response.status}`,
    };
  } catch (error: any) {
    return {
      status: 'down' as const,
      statusCode: null,
      responseTime: Date.now() - started,
      error: error?.message || 'Request failed',
    };
  }
}

async function loadLabPayload(req: AuthRequest) {
  const user = req.user!;
  const monitor = await prisma.monitor.findFirst({
    where: { userId: user.id, name: DEMO_LAB_MONITOR_NAME },
    include: {
      checks: {
        orderBy: { checkedAt: 'desc' },
        take: 20,
      },
      alerts: {
        orderBy: { sentAt: 'desc' },
        take: 10,
      },
    },
  });

  const fromEmail = process.env.ALERT_FROM_EMAIL || process.env.FROM_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;

  if (!monitor) {
    return {
      monitor: null,
      state: 'healthy' as const,
      latestCheck: null,
      checks: [],
      alerts: [],
      recipient: user.email,
      alertFrom: maskEmail(fromEmail),
      emailConfigured: Boolean(apiKey && fromEmail),
    };
  }

  const latestCheck = monitor.checks[0] ?? null;

  return {
    monitor: {
      id: monitor.id,
      name: monitor.name,
      url: monitor.url,
      method: monitor.method,
      interval: monitor.interval,
      timeout: monitor.timeout,
      isActive: monitor.isActive,
      isPaused: monitor.isPaused,
      createdAt: monitor.createdAt,
    },
    state: labStateFromUrl(monitor.url),
    latestCheck,
    checks: monitor.checks,
    alerts: monitor.alerts,
    recipient: user.email,
    alertFrom: maskEmail(fromEmail),
    emailConfigured: Boolean(apiKey && fromEmail),
  };
}

router.get('/meta', optionalAuth, (req, res) => {
  const apiKey = process.env.RESEND_API_KEY;
  const { fromEmail, toEmail, recipientSource } = resolveEmailTargets(req as AuthRequest);

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    monitor: DEMO_MONITOR,
    emailConfigured: Boolean(apiKey && fromEmail && toEmail),
    alertTo: maskEmail(toEmail),
    alertFrom: maskEmail(fromEmail),
    recipientSource,
    signedIn: Boolean((req as AuthRequest).user),
    target: {
      healthy: '/api/v1/demo/target?state=healthy',
      broken: '/api/v1/demo/target?state=broken',
    },
  });
});

router.get('/target', (req, res) => {
  const state = req.query.state === 'broken' ? 'broken' : 'healthy';
  res.setHeader('Cache-Control', 'no-store');

  if (state === 'broken') {
    return res.status(503).json({
      error: 'PAYMENT_PROVIDER_UNAVAILABLE',
      message: 'Checkout is temporarily unavailable. Please try again in a moment.',
      requestId: demoRequestId(),
      timestamp: new Date().toISOString(),
    });
  }

  return res.status(200).json({
    status: 'ok',
    orderId: `ord_${Math.random().toString(36).slice(2, 10)}`,
    amount: 4200,
    currency: 'usd',
    provider: 'acme-payments',
    timestamp: new Date().toISOString(),
  });
});

router.post('/check', optionalAuth, asyncHandler(async (req, res) => {
  const { state, sendEmail } = checkSchema.parse(req.body ?? {});
  const port = process.env.PORT || '3001';
  const targetUrl = `http://127.0.0.1:${port}/api/v1/demo/target?state=${state}`;

  const started = Date.now();
  let statusCode: number | null = null;
  let error: string | null = null;
  let body: any = null;

  try {
    const response = await axios.get(targetUrl, {
      timeout: 5000,
      validateStatus: () => true,
    });
    statusCode = response.status;
    body = response.data;
  } catch (requestError: any) {
    error = requestError?.message || 'Request failed';
  }

  const responseTime = Date.now() - started;
  const isUp = statusCode !== null && statusCode >= 200 && statusCode < 300;
  const status: 'up' | 'down' = isUp ? 'up' : 'down';

  if (!isUp && !error) {
    const providerError = body && typeof body === 'object'
      ? body.error || body.message
      : null;
    error = providerError
      ? String(providerError)
      : `Expected 2xx status, got ${statusCode ?? 'no response'}`;
  }

  const email = buildAlertEmail({
    monitorName: DEMO_MONITOR.name,
    monitorUrl: DEMO_MONITOR.url,
    status,
    error,
    responseTime,
    statusCode,
  });

  const { fromEmail, toEmail } = resolveEmailTargets(req as AuthRequest);
  const apiKey = process.env.RESEND_API_KEY;

  let delivery: { status: 'sent' | 'skipped' | 'failed'; reason?: string; to?: string };

  if (!sendEmail) {
    delivery = { status: 'skipped', reason: 'Real delivery was not requested for this run.' };
  } else if (!apiKey) {
    delivery = { status: 'skipped', reason: 'RESEND_API_KEY is not configured on this deployment.' };
  } else if (!fromEmail || !toEmail) {
    delivery = { status: 'skipped', reason: 'Email delivery is not configured on this deployment.' };
  } else {
    try {
      const resend = new Resend(apiKey);
      const result: any = await resend.emails.send({
        from: fromEmail,
        to: toEmail,
        subject: email.subject,
        html: email.html,
      });
      if (result?.error) {
        throw new Error(result.error.message || 'Resend rejected the message');
      }
      delivery = { status: 'sent', to: maskEmail(toEmail) || undefined };
      logger.info('Demo alert email sent', { status, to: maskEmail(toEmail) });
    } catch (sendError: any) {
      delivery = { status: 'failed', reason: sendError?.message || 'Resend request failed' };
      logger.warn('Demo alert email failed', { error: sendError?.message });
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    monitor: DEMO_MONITOR,
    check: {
      status,
      statusCode,
      responseTime,
      error,
      checkedAt: new Date().toISOString(),
    },
    email,
    delivery,
    incident: status === 'down'
      ? { state: 'opened', message: `${DEMO_MONITOR.name} is DOWN: ${error}` }
      : { state: 'resolved', message: `${DEMO_MONITOR.name} is back UP` },
  });
}));

router.get('/lab', authMiddleware, asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await loadLabPayload(req as AuthRequest));
}));

router.post('/lab/setup', authMiddleware, asyncHandler(async (req, res) => {
  const user = (req as AuthRequest).user!;
  const existing = await prisma.monitor.findFirst({
    where: { userId: user.id, name: DEMO_LAB_MONITOR_NAME },
  });

  if (!existing) {
    const monitor = await prisma.monitor.create({
      data: {
        name: DEMO_LAB_MONITOR_NAME,
        url: labTargetUrl(req as AuthRequest, 'healthy'),
        method: 'GET',
        headers: {},
        interval: LAB_INTERVAL_SECONDS,
        timeout: 10,
        expectedStatus: 200,
        region: 'global',
        userId: user.id,
      },
    });

    const firstCheck = await performLabCheck('healthy');
    await prisma.check.create({
      data: {
        monitorId: monitor.id,
        status: firstCheck.status,
        statusCode: firstCheck.statusCode,
        responseTime: firstCheck.responseTime,
        error: firstCheck.error,
        region: monitor.region,
      },
    });
  } else {
    await prisma.monitor.update({
      where: { id: existing.id },
      data: {
        url: labTargetUrl(req as AuthRequest, labStateFromUrl(existing.url)),
        isActive: true,
        isPaused: false,
      },
    });
  }

  res.setHeader('Cache-Control', 'no-store');
  res.json(await loadLabPayload(req as AuthRequest));
}));

router.post('/lab/toggle', authMiddleware, asyncHandler(async (req, res) => {
  const user = (req as AuthRequest).user!;
  const { state } = labStateSchema.parse(req.body ?? {});
  const monitor = await prisma.monitor.findFirst({
    where: { userId: user.id, name: DEMO_LAB_MONITOR_NAME },
  });

  if (!monitor) {
    throw new AppError('Live demo is not set up yet. Reload the page to create it.', 404);
  }

  await prisma.monitor.update({
    where: { id: monitor.id },
    data: {
      url: labTargetUrl(req as AuthRequest, state),
      isActive: true,
      isPaused: false,
    },
  });

  res.setHeader('Cache-Control', 'no-store');
  res.json(await loadLabPayload(req as AuthRequest));
}));

export default router;
