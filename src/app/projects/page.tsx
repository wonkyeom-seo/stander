import { redirect } from "next/navigation";
import { ProjectDashboard } from "@/components/project-dashboard";
import { getSessionUser } from "@/server/auth";
import { getRepository } from "@/server";

export default async function ProjectsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const projects = await getRepository().listProjects(user.id);
  return <ProjectDashboard user={user} initialProjects={projects} />;
}
