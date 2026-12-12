export function accountMailer() {
  const { HMS_EMAIL_FROM: from, HMS_RESEND_API_KEY: key, HMS_EMAIL_TEST_URL: sandbox, HMS_DEMO_MODE: mode } = process.env;
  const test = sandbox && URL.canParse(sandbox) ? new URL(sandbox) : null;
  if (test?.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(test.hostname) && !test.username && !test.password) {
    return { from: 'HMS <demo@hms.example.test>', url: test.href, key: undefined };
  }
  if (mode === '1' || !from || !key) return null;
  return { from, url: 'https://api.resend.com/emails', key };
}

export async function sendAccountMail(to: string, subject: string, text: string) {
  const mailer = accountMailer();
  if (!mailer) throw new Error('Email delivery is unavailable.');
  const response = await fetch(mailer.url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...(mailer.key ? { Authorization: 'Bearer ' + mailer.key } : {}) },
    body: JSON.stringify({ from: mailer.from, to: [to], subject, text }),
  });
  if (!response.ok) throw new Error('Email provider rejected the request.');
}
