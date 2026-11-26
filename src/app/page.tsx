import { redirect } from "next/navigation";
import { configuredProviders, currentUser } from "@/server/auth";
import { SignIn } from "@/components/signin/SignIn";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await currentUser()) redirect("/room");
  const sp = await searchParams;
  return <SignIn providers={configuredProviders()} error={sp.error ?? null} />;
}
