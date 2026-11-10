import nodemailer from 'nodemailer';
import config from '../config';
import { transporter as shopTransporter } from '../services/gmailService';

/**
 * Admin sign-in codes go out from a Gmail account (ADMIN_MAIL_USER + a Google app password),
 * so they keep working even if the shop's own mail server has problems.
 * Without those settings the shop's normal mail server is used.
 */
const gmail = process.env.ADMIN_MAIL_USER && process.env.ADMIN_MAIL_APP_PASSWORD
  ? nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: process.env.ADMIN_MAIL_USER, pass: process.env.ADMIN_MAIL_APP_PASSWORD.replace(/\s+/g, '') },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    })
  : null;

export const adminMailSender = () => (gmail ? `"GFTD Admin" <${process.env.ADMIN_MAIL_USER}>` : `"GFTD Admin" <${config.emailUser}>`);
export const adminMailTransport = () => gmail || shopTransporter;
export const adminMailConfigured = () => !!gmail;

/** Checks the login without sending any email */
export const verifyAdminMail = () => (gmail || shopTransporter).verify();
