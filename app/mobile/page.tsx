import { redirect } from "next/navigation";
import { MobileAppSessionBridge } from "@/components/MobileAppSessionBridge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MobileAppBridgePage() {
  const supabase = await createSupabaseServerClient();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!supabase || !supabaseUrl) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    redirect("/login");
  }

  return <MobileAppSessionBridge session={session} supabaseUrl={supabaseUrl} />;
}
