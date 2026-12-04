import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, type Me } from "../api";
import { useAuth } from "../auth";
import { Layout } from "../components/Layout";
import { Button, Card, Chip, ErrorBox } from "../components/ui";
import { INTERESTS, VIBES } from "../lib";

/** Анкета интересов (3 шага, всё кликами). Общая для всех групп — хранится в профиле. */
export function QuestionnaireEditor({
  initial,
  onDone,
  submitLabel = "Готово",
  onSkip,
}: {
  initial: Pick<Me, "interests" | "vibe" | "dontGift">;
  onDone: (v: Pick<Me, "interests" | "vibe" | "dontGift">) => Promise<void>;
  submitLabel?: string;
  onSkip?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<string[]>(initial.interests);
  const [vibe, setVibe] = useState<string[]>(initial.vibe);
  const [dontGift, setDontGift] = useState(initial.dontGift);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const toggle = (arr: string[], set: (v: string[]) => void, v: string) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const finish = async () => {
    setBusy(true);
    try {
      await onDone({ interests, vibe, dontGift });
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  const titles = ["Что вам интересно?", "Какой подарок вам ближе?", "Что точно не дарить?"];
  return (
    <div className="fade-in" key={step}>
      <div className="mb-5 flex gap-1.5">
        {titles.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-gold" : "bg-white/15"}`} />
        ))}
      </div>
      <h2 className="mb-1 font-display text-2xl font-bold">{titles[step]}</h2>
      <p className="mb-5 text-mist">
        {step === 0 && "Выберите несколько — это подсказка для вашего Санты."}
        {step === 1 && "Можно выбрать несколько вариантов."}
        {step === 2 && "Аллергии, то, что уже есть, или просто не ваше."}
      </p>

      {step === 0 && (
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((t) => (
            <Chip key={t} active={interests.includes(t)} onClick={() => toggle(interests, setInterests, t)}>
              {t}
            </Chip>
          ))}
        </div>
      )}
      {step === 1 && (
        <div className="grid grid-cols-2 gap-3">
          {VIBES.map((v) => {
            const on = vibe.includes(v.id);
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => toggle(vibe, setVibe, v.id)}
                className={`rounded-3xl border p-4 text-left transition cursor-pointer ${
                  on ? "border-gold bg-gold/15" : "border-white/12 bg-white/5 hover:bg-white/10"
                }`}
              >
                <div className="text-3xl">{v.emoji}</div>
                <div className="mt-2 font-bold">{v.label}</div>
                <div className="text-sm text-mist">{v.hint}</div>
              </button>
            );
          })}
        </div>
      )}
      {step === 2 && (
        <textarea
          className="input min-h-32"
          maxLength={1000}
          value={dontGift}
          onChange={(e) => setDontGift(e.target.value)}
          placeholder="Например: сладкое (аллергия), кружки — их уже 20 штук 🙂"
        />
      )}

      <div className="mt-6"><ErrorBox error={error} /></div>
      <div className="mt-4 flex gap-3">
        {step > 0 ? (
          <Button variant="ghost" onClick={() => setStep(step - 1)}>Назад</Button>
        ) : (
          onSkip && <Button variant="ghost" onClick={onSkip}>Заполню позже</Button>
        )}
        <Button className="flex-1" loading={busy} onClick={() => (step < 2 ? setStep(step + 1) : finish())}>
          {step < 2 ? "Дальше" : submitLabel}
        </Button>
      </div>
    </div>
  );
}

export function Onboarding() {
  const { me, setMe } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next") || "/groups";
  if (!me) return null;
  const done = async (v?: Pick<Me, "interests" | "vibe" | "dontGift">) => {
    const updated = await api<Me>("/me", { method: "PATCH", body: { ...v, onboarded: true } });
    setMe(updated);
    nav(next, { replace: true });
  };
  return (
    <Layout>
      <Card className="mt-4">
        <QuestionnaireEditor initial={me} onDone={done} onSkip={() => done()} />
      </Card>
    </Layout>
  );
}
