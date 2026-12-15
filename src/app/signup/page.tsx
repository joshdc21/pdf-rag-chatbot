import { redirect } from "next/navigation";
import { auth } from "@/auth";
import AuthForm from "@/components/AuthForm";

export default async function Page() {
  if ((await auth())?.user) redirect("/");
  return <AuthForm mode="signup" />;
}
