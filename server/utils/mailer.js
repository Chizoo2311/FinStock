const nodemailer = require('nodemailer');
const dns = require('node:dns');
const dnsPromises = require('node:dns').promises;
const { OTP_EXPIRATION_SECONDS, formatOtpExpiryPhrase } = require('../config/otp');

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Older Node versions may not support changing DNS result order.
}

let transporter = null;
let transportLabel = '';

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());

const extractEmail = (value) => {
  if (!value) return '';
  const match = String(value).match(/<([^>]+)>/);
  return match ? match[1] : String(value);
};

const getSmtpTimeoutOptions = () => {
  const timeoutMs = Math.max(5000, Number(process.env.SMTP_TIMEOUT_MS) || 10000);
  return {
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
    family: 4
  };
};

const resolveSmtpHost = async (host) => {
  if (process.env.SMTP_FORCE_IPV4 === 'false') {
    return { host, servername: host };
  }

  try {
    const addresses = await dnsPromises.resolve4(host);
    if (addresses.length) {
      return { host: addresses[0], servername: host };
    }
  } catch (error) {
    console.warn(`[mailer] IPv4 lookup failed for ${host}: ${error.message}`);
  }

  return { host, servername: host };
};

const hasResendConfig = () => Boolean(process.env.RESEND_API_KEY);

const normalizeRecipients = (value) => (
  Array.isArray(value)
    ? value
    : String(value || '').split(',').map((item) => item.trim()).filter(Boolean)
);

const getResendFrom = () => (
  process.env.RESEND_FROM
  || process.env.EMAIL_FROM
  || 'FinStock <onboarding@resend.dev>'
);

const normalizeFrom = () => {
  const raw = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@localhost';
  const email = extractEmail(raw);
  if (isValidEmail(email)) {
    return raw;
  }
  const fallback = isValidEmail(process.env.SMTP_USER) ? process.env.SMTP_USER : 'no-reply@localhost';
  return `FinStock Support <${fallback}>`;
};

async function buildTransport() {
  try {
    const {
      SMTP_SERVICE,
      SMTP_HOST,
      SMTP_PORT,
      SMTP_USER,
      SMTP_PASS
    } = process.env;

    if (SMTP_SERVICE === 'gmail' && SMTP_USER && SMTP_PASS) {
      const port = Number(SMTP_PORT) || 587;
      const smtpHost = SMTP_HOST || 'smtp.gmail.com';
      const resolved = await resolveSmtpHost(smtpHost);
      transporter = nodemailer.createTransport({
        host: resolved.host,
        port,
        secure: port === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        tls: { servername: resolved.servername },
        ...getSmtpTimeoutOptions()
      });
      transportLabel = `gmail:${port}`;
      await transporter.verify();
      console.log('[mailer] Gmail SMTP OK');
      return;
    }

    if (SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS) {
      const resolved = await resolveSmtpHost(SMTP_HOST);
      transporter = nodemailer.createTransport({
        host: resolved.host,
        port: Number(SMTP_PORT),
        secure: Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        tls: { servername: resolved.servername },
        ...getSmtpTimeoutOptions()
      });
      transportLabel = `${SMTP_HOST}:${SMTP_PORT}`;
      await transporter.verify();
      console.log(`[mailer] SMTP ${transportLabel} OK`);
      return;
    }

    throw new Error('No SMTP env provided');
  } catch (e) {
    console.error('[mailer] SMTP config failed or missing:', e.message);
    throw e;
  }
}

if (process.env.NODE_ENV !== 'test') {
  if (hasResendConfig()) {
    console.log('[mailer] Resend API configured');
  } else {
    buildTransport().catch((err) => {
      console.error('[mailer] Failed to initialize transport:', err.message);
    });
  }
}

async function sendWithResend({ to, subject, html, text }) {
  const timeoutMs = Math.max(5000, Number(process.env.RESEND_TIMEOUT_MS) || 10000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: getResendFrom(),
        to: normalizeRecipients(to),
        subject,
        html,
        ...(text ? { text } : {})
      }),
      signal: controller.signal
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload?.message || payload?.error?.message || `Resend API failed with ${response.status}`;
      throw new Error(message);
    }

    return payload?.id || payload?.data?.id || null;
  } finally {
    clearTimeout(timeout);
  }
}

async function sendWithSmtp({ to, subject, html, text }) {
  if (!transporter) {
    await buildTransport();
  }
  const info = await transporter.sendMail({
    from: normalizeFrom(),
    to,
    subject,
    html,
    text
  });
  return info?.messageId || null;
}

async function sendWithConfiguredProvider(payload) {
  if (hasResendConfig()) {
    return sendWithResend(payload);
  }
  return sendWithSmtp(payload);
}

async function sendOtpEmail(email, code, { expiresInSeconds = OTP_EXPIRATION_SECONDS } = {}) {
  const subject = 'Your FinStock OTP Code';
  const expiryPhrase = formatOtpExpiryPhrase(expiresInSeconds);
  const html = `
    <div style="font-family:system-ui,Segoe UI,Roboto,Arial">
      <h2>OTP Verification</h2>
      <p>Your One-Time Password (OTP) is:</p>
      <p style="font-size:24px;font-weight:700;letter-spacing:4px">${code}</p>
      <p>This code will expire in ${expiryPhrase}.</p>
    </div>
  `;
  const text = `Your FinStock One-Time Password (OTP) is ${code}. This code will expire in ${expiryPhrase}.`;

  return sendWithConfiguredProvider({
    to: email,
    subject,
    html,
    text
  });
}

async function verifyMailer() {
  try {
    if (hasResendConfig()) {
      return true;
    }
    if (!transporter) {
      await buildTransport();
    }
    await transporter.verify();
    return true;
  } catch (e) {
    console.error('[mailer] verify failed:', e.message);
    return false;
  }
}

async function sendUserCredentialsEmail(email, password, subject, html) {
  return sendWithConfiguredProvider({
    to: email,
    subject,
    html
  });
}

async function sendEmail({ to, subject, html, text }) {
  return sendWithConfiguredProvider({
    to,
    subject,
    html,
    text
  });
}

module.exports = {
  sendOtpEmail,
  sendUserCredentialsEmail,
  sendEmail,
  isValidEmail,
  verifyMailer
};
