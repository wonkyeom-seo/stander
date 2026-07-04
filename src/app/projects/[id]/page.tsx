import { notFound, redirect } from "next/navigation";
import { Editor } from "@/components/editor/editor";
import { getSessionUser } from "@/server/auth";
import { getRepository } from "@/server";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function EditorPage({ params }: Props) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/");
  const project = await getRepository().getProject(user.id, id);
  if (!project) notFound();
  return <Editor initialProject={project} />;
}
