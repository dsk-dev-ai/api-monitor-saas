export type DemoState = 'healthy' | 'broken';

export interface DemoMonitor {
  name: string;
  url: string;
  method: string;
  interval: number;
}

export interface DemoCheck {
  status: 'up' | 'down';
  statusCode: number | null;
  responseTime: number;
  error: string | null;
  checkedAt: string;
}

export interface DemoEmail {
  subject: string;
  html: string;
}

export interface DemoDelivery {
  status: 'sent' | 'skipped' | 'failed';
  reason?: string;
  to?: string;
}

export interface DemoIncident {
  state: 'opened' | 'resolved';
  message: string;
}

export interface DemoRunResult {
  monitor: DemoMonitor;
  check: DemoCheck;
  email: DemoEmail;
  delivery: DemoDelivery;
  incident: DemoIncident;
}

export interface DemoMeta {
  monitor: DemoMonitor;
  emailConfigured: boolean;
  alertTo: string | null;
  alertFrom: string | null;
  recipientSource?: 'account' | 'configured';
  signedIn?: boolean;
  target: {
    healthy: string;
    broken: string;
  };
}

export function demoAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem('access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const DEMO_MONITOR: DemoMonitor = {
  name: 'Acme Payments — Checkout',
  url: 'https://api.acme.dev/v1/checkout',
  method: 'POST',
  interval: 30,
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildDemoEmail(
  state: DemoState,
  check: Pick<DemoCheck, 'statusCode' | 'responseTime' | 'error'>
): DemoEmail {
  const status = state === 'broken' ? 'down' : 'up';

  const subject = status === 'down'
    ? `🔴 ALERT: ${DEMO_MONITOR.name} is DOWN`
    : `🟢 RESOLVED: ${DEMO_MONITOR.name} is back UP`;

  const heading = status === 'down'
    ? { color: '#ef4444', label: '🔴 Service Alert', text: 'DOWN' }
    : { color: '#22c55e', label: '🟢 Service Recovered', text: 'UP' };

  const html = `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:${heading.color};">${heading.label}</h2>
          <p><strong>${escapeHtml(DEMO_MONITOR.name)}</strong> is currently <strong style="color:${heading.color};">${heading.text}</strong>.</p>
          <table style="width:100%;border-collapse:collapse;margin:20px 0;">
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>URL</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${escapeHtml(DEMO_MONITOR.url)}</td></tr>
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>Status</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${check.statusCode ?? 'N/A'}</td></tr>
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>Response Time</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${check.responseTime ?? 'N/A'}ms</td></tr>
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>Error</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${escapeHtml(check.error || 'Unknown')}</td></tr>
          </table>
          <p style="color:#6b7280;font-size:12px;">Sent by API Monitor SaaS</p>
        </div>`;

  return { subject, html };
}

function jitter(base: number, spread: number): number {
  return base + Math.floor(Math.random() * spread);
}

export function simulateDemoRun(state: DemoState): DemoRunResult {
  const broken = state === 'broken';

  const check: DemoCheck = {
    status: broken ? 'down' : 'up',
    statusCode: broken ? 503 : 200,
    responseTime: broken ? jitter(165, 90) : jitter(84, 60),
    error: broken ? 'PAYMENT_PROVIDER_UNAVAILABLE' : null,
    checkedAt: new Date().toISOString(),
  };

  return {
    monitor: DEMO_MONITOR,
    check,
    email: buildDemoEmail(state, check),
    delivery: {
      status: 'skipped',
      reason: 'Preview only — this page cannot reach the demo API, so nothing was delivered.',
    },
    incident: broken
      ? { state: 'opened', message: `${DEMO_MONITOR.name} is DOWN: ${check.error}` }
      : { state: 'resolved', message: `${DEMO_MONITOR.name} is back UP` },
  };
}
