import { prisma } from "./prisma";
import { sendEmail, renderTemplate } from "./email";
import { NotificationType, UserRole } from "@/generated/prisma";
import type { Prisma } from "@/generated/prisma";

export async function createNotification({
  userId,
  type,
  title,
  message,
  metadata,
}: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Prisma.InputJsonValue;
}) {
  return prisma.notification.create({
    data: {
      userId,
      type,
      title,
      message,
      metadata: metadata ?? {},
    },
  });
}

export async function notifyUserByEmail({
  userId,
  eventTrigger,
  variables,
}: {
  userId: string;
  eventTrigger: string;
  variables: Record<string, string | number | undefined>;
}) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user?.email) {
    console.warn(`User ${userId} has no email address`);
    return null;
  }

  const template = await prisma.notificationTemplate.findUnique({
    where: { eventTrigger },
  });

  if (!template) {
    console.warn(`Notification template not found: ${eventTrigger}`);
    return null;
  }

  const subject = renderTemplate(template.subject, variables);
  const html = renderTemplate(template.body, variables).replace(/\n/g, "<br>");
  const text = renderTemplate(template.body, variables);

  return sendEmail({
    to: user.email,
    subject,
    html,
    text,
  });
}

export async function notifyRole({
  role,
  type,
  title,
  message,
  metadata,
  eventTrigger,
  variables,
}: {
  role: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Prisma.InputJsonValue;
  eventTrigger?: string;
  variables?: Record<string, string | number | undefined>;
}) {
  const users = await prisma.user.findMany({
    where: { role },
  });

  const notifications = [];
  for (const user of users) {
    const notification = await createNotification({
      userId: user.id,
      type,
      title,
      message,
      metadata,
    });
    notifications.push(notification);

    if (eventTrigger && variables) {
      await notifyUserByEmail({
        userId: user.id,
        eventTrigger,
        variables,
      });
    }
  }

  return notifications;
}

export async function markNotificationAsRead(notificationId: string) {
  return prisma.notification.update({
    where: { id: notificationId },
    data: { read: true },
  });
}

export async function getUnreadNotifications(userId: string) {
  return prisma.notification.findMany({
    where: { userId, read: false },
    orderBy: { createdAt: "desc" },
  });
}
