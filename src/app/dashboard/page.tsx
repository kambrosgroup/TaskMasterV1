import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { UserRole } from "@/generated/prisma";

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  // Redirect based on role
  switch (session.user.role) {
    case UserRole.CLIENT:
      redirect("/portal");
    case UserRole.OPERATOR:
      redirect("/operator");
    case UserRole.QA_REVIEWER:
      redirect("/qa");
    case UserRole.ADMIN:
    case UserRole.OUTCOME_DESIGNER:
      redirect("/admin");
    default:
      redirect("/login");
  }
}
