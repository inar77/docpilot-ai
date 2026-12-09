import { LoginForm } from "@/components/login-form";
import { configured } from "@/lib/server/supabase";
export const dynamic = "force-dynamic";
export default function Login() { return <LoginForm configured={configured()} />; }
