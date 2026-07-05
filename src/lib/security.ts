import { NextResponse } from "next/server";

/**
 * Security headers applied to every response.
 *
 * These headers are a baseline for SOC 2 Type II security controls and
 * protect against common web vulnerabilities (XSS, clickjacking,
 * MIME sniffing, insecure referrer leakage, etc.).
 */

export const securityHeaders = {
  // Prevent MIME type sniffing
  "X-Content-Type-Options": "nosniff",
  // Prevent clickjacking
  "X-Frame-Options": "DENY",
  // XSS protection for legacy browsers
  "X-XSS-Protection": "1; mode=block",
  // Referrer policy
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Permissions policy to limit browser features
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  // HSTS (only in production; Vercel can also add this)
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  // Content Security Policy
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    "connect-src 'self' https://api.stripe.com https://api.resend.com https://api.openai.com",
    "frame-src https://js.stripe.com https://hooks.stripe.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; "),
};

export function applySecurityHeaders(response: NextResponse): NextResponse {
  Object.entries(securityHeaders).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}
