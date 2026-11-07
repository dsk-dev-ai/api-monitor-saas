import { Resend } from 'resend';
import { logger } from '../utils/logger';
import { buildAlertEmail } from './alert-email';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const fromEmail = process.env.ALERT_FROM_EMAIL || process.env.FROM_EMAIL || 'alerts@api-monitor.local';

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

    const result = await resend.emails.send({ from: fromEmail, to, subject, html });

    if (result.error) {
      logger.error('Failed to send email alert', { error: result.error, to, monitorName });
      return false;
    }

    logger.info(`Email alert sent to ${to}`, { monitorName, status, emailId: result.data?.id });
    return true;

  } catch (error) {
    logger.error('Failed to send email alert', { error, to, monitorName });
    return false;
  }
}
