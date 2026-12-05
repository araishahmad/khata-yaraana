const nodemailer = require('nodemailer');
const { mail } = require('../config/env');

const isConfigured = () => Boolean(mail.host && mail.user && mail.pass);

let transporter;
const getTransporter = () => {
  transporter ??= nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.secure,
    auth: { user: mail.user, pass: mail.pass },
  });
  return transporter;
};

// The user's name goes into an HTML email, so escape it.
const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Emails a password-reset code. Rejects if the SMTP server refuses it. */
async function sendPasswordResetOtp({ to, name, otp, minutes }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || 'there';
  const text = [
    `Hi ${firstName},`,
    '',
    `Your KhataYaarana password reset code is ${otp}.`,
    `It expires in ${minutes} minutes and can only be used once.`,
    '',
    "If you didn't ask to reset your password, you can ignore this email. Your password stays the same.",
  ].join('\n');

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f4efe6;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#16352f;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="440" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e3d9c6;">
      <tr><td style="background:#16352f;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.2px;">KhataYaarana</td></tr>
      <tr><td style="padding:28px;">
        <p style="margin:0 0 12px;font-size:16px;">Hi ${escapeHtml(firstName)},</p>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Use this code to reset your password:</p>
        <p style="margin:0 0 20px;text-align:center;">
          <span style="display:inline-block;padding:14px 26px;background:#f4efe6;border:1px solid #c3975a;border-radius:12px;font-size:32px;font-weight:700;letter-spacing:8px;font-family:Consolas,Menlo,monospace;">${otp}</span>
        </p>
        <p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:#4b625c;">It expires in ${minutes} minutes and can only be used once.</p>
        <p style="margin:0;font-size:14px;line-height:1.5;color:#4b625c;">If you didn't ask to reset your password, you can ignore this email. Your password stays the same.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  await getTransporter().sendMail({
    from: mail.from,
    to,
    subject: `${otp} is your KhataYaarana password reset code`,
    text,
    html,
  });
}

module.exports = { isConfigured, sendPasswordResetOtp };
