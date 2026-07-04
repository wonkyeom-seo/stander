import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth-screen";
import { getSessionUser } from "@/server/auth";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) redirect("/projects");
  return <AuthScreen />;
}
