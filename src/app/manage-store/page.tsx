import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { LoginForm } from "@/components/admin/LoginForm";
import { readAdmin } from "@/server/auth/guard";

export default async function LoginPage() {
  const { admin, hasCookie } = await readAdmin();
  if (admin) redirect("/manage-store/orders");
  if (hasCookie) redirect("/manage-store/session-expired");
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[image:var(--gradient-hero)] px-6 py-12">
      <section
        aria-labelledby="login-title"
        className="w-full max-w-sm border border-gold/30 bg-white p-8"
      >
        <h1
          id="login-title"
          className="mb-8 text-center font-display text-3xl text-noir"
        >
          TIMEZ
          <span className="mt-3 block font-sans text-xs tracking-normal">
            Вход в управление магазином
          </span>
        </h1>
        <LoginForm action={loginAction} />
      </section>
    </main>
  );
}
