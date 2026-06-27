// Redireciona /admin para dashboard ou login
import { useEffect } from "react";
import { useRouter } from "expo-router";
import { getAdminToken } from "@/src/admin-api";

export default function AdminIndex() {
  const router = useRouter();
  useEffect(() => {
    if (getAdminToken()) router.replace("/admin/dashboard");
    else router.replace("/admin/login");
  }, [router]);
  return null;
}
