import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listDocuments } from "@/lib/documents";
import ChatApp from "@/components/ChatApp";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const documents = await listDocuments(session.user.id);
  return (
    <ChatApp
      name={session.user.name ?? ""}
      email={session.user.email ?? ""}
      initialDocuments={documents}
      apiKeyMissing={!process.env.GEMINI_API_KEY}
    />
  );
}
