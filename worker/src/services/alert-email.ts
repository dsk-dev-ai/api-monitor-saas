export type AlertStatus = 'down' | 'up' | 'degraded';

export interface AlertEmailInput {
  monitorName: string;
  monitorUrl: string;
  status: AlertStatus;
  error?: string | null;
  responseTime?: number | null;
  statusCode?: number | null;
}

export interface AlertEmail {
  subject: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildAlertEmail({
  monitorName,
  monitorUrl,
  status,
  error,
  responseTime,
  statusCode,
}: AlertEmailInput): AlertEmail {
  const subject = status === 'down'
    ? `🔴 ALERT: ${monitorName} is DOWN`
    : status === 'degraded'
      ? `🟠 DEGRADED: ${monitorName} is performing slowly`
      : `🟢 RESOLVED: ${monitorName} is back UP`;

  const heading = status === 'down'
    ? { color: '#ef4444', label: '🔴 Service Alert', text: 'DOWN' }
    : status === 'degraded'
      ? { color: '#f59e0b', label: '🟠 Service Degraded', text: 'DEGRADED' }
      : { color: '#22c55e', label: '🟢 Service Recovered', text: 'UP' };

  const html = `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:${heading.color};">${heading.label}</h2>
          <p><strong>${escapeHtml(monitorName)}</strong> is currently <strong style="color:${heading.color};">${heading.text}</strong>.</p>
          <table style="width:100%;border-collapse:collapse;margin:20px 0;">
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>URL</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${escapeHtml(monitorUrl)}</td></tr>
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>Status</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${statusCode ?? 'N/A'}</td></tr>
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>Response Time</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${responseTime ?? 'N/A'}ms</td></tr>
            <tr><td style="padding:8px;border:1px solid #e5e7eb;"><strong>Error</strong></td><td style="padding:8px;border:1px solid #e5e7eb;">${escapeHtml(error || 'Unknown')}</td></tr>
          </table>
          <p style="color:#6b7280;font-size:12px;">Sent by API Monitor SaaS</p>
        </div>`;

  return { subject, html };
}
