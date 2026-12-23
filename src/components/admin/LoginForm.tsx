"use client";

import { useActionState } from "react";
import type { LoginState } from "@/lib/validation/auth";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export function LoginForm({
  action,
}: {
  action: (previous: LoginState, form: FormData) => Promise<LoginState>;
}) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <form action={submit} className="grid gap-6">
      <Input
        id="admin-login"
        name="login"
        label="Логин"
        autoComplete="username"
        maxLength={128}
        required
      />
      <Input
        id="admin-password"
        name="password"
        label="Пароль"
        type="password"
        autoComplete="current-password"
        maxLength={72}
        required
      />
      {state?.error ? (
        <p role="alert" className="text-xs text-danger">
          {state.error.message}
        </p>
      ) : null}
      <Button type="submit" loading={pending} loadingLabel="Входим…">
        Войти
      </Button>
    </form>
  );
}
