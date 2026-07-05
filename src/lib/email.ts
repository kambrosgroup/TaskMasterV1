import { Resend } from "resend";
import { env, IS_TEST } from "./env";

const resend = new Resend(env.RESEND_API_KEY);

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}) {
  if (IS_TEST) {
    console.warn("[test] Email mocked:", { to, subject });
    return { id: "mock-email-id", mocked: true };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { id: data?.id, mocked: false };
  } catch (error) {
    console.error("Failed to send email:", error);
    throw error;
  }
}

export function renderTemplate(template: string, variables: Record<string, string | number | undefined>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = variables[key];
    return value !== undefined ? String(value) : "";
  });
}
