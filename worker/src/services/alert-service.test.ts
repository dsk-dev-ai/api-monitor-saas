/**
 * Worker alert email delivery.
 *
 * Resend reports API-level failures in the resolved value instead of throwing.
 * These tests pin that distinction so a rejected message (for example, a
 * `onboarding@resend.dev` sender trying to reach someone who is not the Resend
 * account owner) is returned as a failure rather than counted as sent.
 */
describe('sendEmailAlert', () => {
  async function loadService(send: jest.Mock) {
    process.env.RESEND_API_KEY = 're_test';
    delete process.env.FROM_EMAIL;
    delete process.env.ALERT_FROM_EMAIL;
    jest.doMock('resend', () => ({
      Resend: jest.fn(() => ({ emails: { send } })),
    }));
    return (await import('./alert-service')) as typeof import('./alert-service');
  }

  afterEach(() => {
    jest.resetModules();
    jest.dontMock('resend');
    delete process.env.RESEND_API_KEY;
    delete process.env.FROM_EMAIL;
    delete process.env.ALERT_FROM_EMAIL;
  });

  it('returns false when Resend resolves with an error', async () => {
    const send = jest.fn().mockResolvedValue({
      data: null,
      error: {
        message: 'You can only send testing emails to your own email address',
        name: 'validation_error',
        statusCode: 403,
      },
    });
    const { sendEmailAlert } = await loadService(send);

    await expect(
      sendEmailAlert('user@example.com', 'Monitor', 'https://example.com', 'down')
    ).resolves.toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('returns true and logs the email id when Resend accepts the message', async () => {
    const send = jest.fn().mockResolvedValue({ data: { id: 'email_123' }, error: null });
    const { sendEmailAlert } = await loadService(send);

    await expect(
      sendEmailAlert('owner@example.com', 'Monitor', 'https://example.com', 'up')
    ).resolves.toBe(true);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'owner@example.com', from: 'alerts@api-monitor.local' })
    );
  });

  it('returns false when the request throws', async () => {
    const send = jest.fn().mockRejectedValue(new Error('network down'));
    const { sendEmailAlert } = await loadService(send);

    await expect(
      sendEmailAlert('user@example.com', 'Monitor', 'https://example.com', 'down')
    ).resolves.toBe(false);
  });
});
