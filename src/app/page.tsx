import { redirect } from "next/navigation";
import { getMember } from "@/lib/context";
import { homePath } from "@/lib/permissions";

export default async function Home() {
  const m = await getMember();
  redirect(m ? homePath(m.role) : "/login");
}
