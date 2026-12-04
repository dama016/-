import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, type Mode } from "../api";
import { Layout } from "../components/Layout";
import { BackLink, Button, Card, ErrorBox, Field } from "../components/ui";
import { MODES } from "../lib";

const pad = (n: number) => String(n).padStart(2, "0");
const toInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Дата из поля <input type=date> — начало дня по местному времени
const fromInput = (s: string) => new Date(`${s}T00:00:00`).toISOString();

const NAME_IDEAS = ["Новогодний обмен 2027", "Офисный Санта", "Семейный Новый год", "Друзья под ёлкой"];

/** Пошаговое создание группы: название → бюджет → даты → режим. */
export function NewGroup() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const today = new Date();
  const dec28 = new Date(today.getFullYear(), 11, 28);
  const defaultDelivery = dec28.getTime() - today.getTime() > 7 * 86400_000 ? dec28 : new Date(today.getTime() + 14 * 86400_000);
  const [f, setF] = useState({
    name: "",
    budget: "5000",
    currency: "₸",
    drawDate: toInput(new Date(today.getTime() + 3 * 86400_000)),
    deliveryDate: toInput(defaultDelivery),
    mode: "EXACT" as Mode,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });

  const valid = [
    f.name.trim().length > 0,
    Number(f.budget) >= 0 && f.budget !== "",
    !!f.drawDate && !!f.deliveryDate && f.deliveryDate >= f.drawDate,
    true,
  ];

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("/groups", {
        body: { ...f, budget: Number(f.budget), drawDate: fromInput(f.drawDate), deliveryDate: fromInput(f.deliveryDate) },
      });
      qc.invalidateQueries({ queryKey: ["groups"] });
      nav(`/groups/${r.id}?created=1`, { replace: true });
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  const titles = ["Как назовём игру?", "Какой бюджет подарка?", "Когда жеребьёвка и вручение?", "Насколько точно угадывать?"];

  return (
    <Layout>
      <BackLink to="/groups">Мои группы</BackLink>
      <div className="mb-5 flex gap-1.5">
        {titles.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition ${i <= step ? "bg-gold" : "bg-white/15"}`} />
        ))}
      </div>
      <Card className="fade-in" key={step}>
        <h1 className="mb-5 font-display text-2xl font-bold">{titles[step]}</h1>

        {step === 0 && (
          <div className="space-y-3">
            <input className="input text-lg" autoFocus maxLength={60} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Название игры" />
            <div className="flex flex-wrap gap-2">
              {NAME_IDEAS.map((n) => (
                <button key={n} type="button" onClick={() => set("name", n)} className="rounded-full bg-white/8 px-3 py-1.5 text-sm hover:bg-white/14 cursor-pointer">
                  {n}
                </button>
              ))}
            </div>
            <p className="text-sm text-mist">Название увидят все участники. Изменить можно позже.</p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <input className="input text-2xl font-bold" inputMode="numeric" value={f.budget} onChange={(e) => set("budget", e.target.value.replace(/\D/g, ""))} />
              <select className="input !w-24 text-xl" value={f.currency} onChange={(e) => set("currency", e.target.value)}>
                {["₸", "₽", "$", "€"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              {["3000", "5000", "10000", "20000"].map((b) => (
                <button key={b} type="button" onClick={() => set("budget", b)} className={`rounded-full px-3 py-1.5 text-sm cursor-pointer ${f.budget === b ? "bg-gold text-night font-bold" : "bg-white/8 hover:bg-white/14"}`}>
                  {Number(b).toLocaleString("ru-RU")} {f.currency}
                </button>
              ))}
            </div>
            <p className="text-sm text-mist">Бюджет видят все — чтобы подарки были примерно равными.</p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <Field label="🎲 Дата жеребьёвки" hint="В этот день жеребьёвка пройдёт автоматически. Можно провести и раньше вручную.">
              <input type="date" className="input" min={toInput(today)} value={f.drawDate} onChange={(e) => set("drawDate", e.target.value)} />
            </Field>
            <Field label="🎁 Дата вручения" hint="Накануне напомним участникам, а в этот день откроется раскрытие «кто кому дарил».">
              <input type="date" className="input" min={f.drawDate} value={f.deliveryDate} onChange={(e) => set("deliveryDate", e.target.value)} />
            </Field>
            {!valid[2] && <p className="text-sm text-berry">Вручение должно быть не раньше жеребьёвки</p>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => set("mode", m.id)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  f.mode === m.id ? "border-gold bg-gold/12" : "border-white/12 bg-white/5 hover:bg-white/10"
                }`}
              >
                <span className="text-2xl">{m.emoji}</span>
                <span>
                  <span className="font-bold">{m.title}</span>
                  {m.id === "EXACT" && <span className="ml-2 rounded-full bg-pine/20 px-2 py-0.5 text-xs text-pine">по умолчанию</span>}
                  <span className="mt-0.5 block text-sm text-mist">{m.text}</span>
                </span>
              </button>
            ))}
            <p className="text-sm text-mist">Режим можно поменять до жеребьёвки.</p>
          </div>
        )}

        <div className="mt-5"><ErrorBox error={error} /></div>
        <div className="mt-4 flex gap-3">
          {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Назад</Button>}
          <Button className="flex-1" disabled={!valid[step]} loading={busy} onClick={() => (step < 3 ? setStep(step + 1) : create())}>
            {step < 3 ? "Продолжить" : "Создать группу 🎉"}
          </Button>
        </div>
      </Card>
    </Layout>
  );
}
