import { Resend } from 'resend';
import { logger } from '../utils/logger';
import { buildAlertEmail } from './alert-email';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const fromEmail = process.env.FROM_EMAIL || 'alerts@api-monitor.local';

export async function sendEmailAlert(
  to: string,
  monitorName: string,
  monitorUrl: string,
  status: 'down' | 'up' | 'degraded',
  error?: string,
  responseTime?: number,
  statusCode?: number
): Promise<boolean> {
  if (!resend) {
    logger.warn('Resend not configured, skipping email', { to, monitorName });
    return false;
  }

  try {
    const { subject, html } = buildAlertEmail({
      monitorName,
      monitorUrl,
      status,
      error,
      responseTime,
      statusCode,
    });

    await resend.emails.send({ from: fromEmail, to, subject, html });
    logger.info(`Email alert sent to ${to}`, { monitorName, status });
    return true;

  } catch (error) {
    logger.error('Failed to send email alert', { error, to, monitorName });
    return false;
  }
}
