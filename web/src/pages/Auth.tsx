import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { api, type Me } from "../api";
import { useAuth } from "../auth";
import { Layout } from "../components/Layout";
import { Button, Card, ErrorBox, Field } from "../components/ui";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { me, login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next") || "/groups";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (me) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ token: string; user: Me }>(`/auth/${mode}`, {
        body: mode === "login" ? { email: form.email, password: form.password } : form,
      });
      login(r.token, r.user);
      nav(r.user.onboarded ? next : `/onboarding?next=${encodeURIComponent(next)}`, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });
  const other = mode === "login" ? "/register" : "/login";
  const qs = params.toString() ? `?${params}` : "";

  return (
    <Layout>
      <div className="pt-6 fade-in">
        <h1 className="mb-2 text-center font-display text-3xl font-bold">
          {mode === "login" ? "С возвращением!" : "Привет, Санта!"}
        </h1>
        <p className="mb-6 text-center text-mist">
          {mode === "login" ? "Войдите, чтобы продолжить игру" : "Регистрация займёт полминуты"}
        </p>
        <Card>
          <form onSubmit={submit} className="space-y-4">
            {mode === "register" && (
              <Field label="Как вас зовут">
                <input className="input" required maxLength={60} value={form.name} onChange={set("name")} placeholder="Имя" autoComplete="given-name" />
              </Field>
            )}
            <Field label="Почта">
              <input className="input" type="email" required value={form.email} onChange={set("email")} placeholder="you@example.com" autoComplete="email" />
            </Field>
            <Field label="Пароль" hint={mode === "register" ? "Минимум 6 символов" : undefined}>
              <input
                className="input"
                type="password"
                required
                minLength={mode === "register" ? 6 : undefined}
                value={form.password}
                onChange={set("password")}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            </Field>
            <ErrorBox error={error} />
            <Button className="w-full" size="lg" loading={busy}>
              {mode === "login" ? "Войти" : "Зарегистрироваться"}
            </Button>
          </form>
        </Card>
        <p className="mt-5 text-center text-mist">
          {mode === "login" ? "Ещё нет аккаунта? " : "Уже есть аккаунт? "}
          <Link to={`${other}${qs}`} className="font-bold text-gold hover:underline">
            {mode === "login" ? "Зарегистрироваться" : "Войти"}
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-mist/80">
          Можно войти и через Telegram — откройте приложение в нашем боте.
        </p>
      </div>
    </Layout>
  );
}
