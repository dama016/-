import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";
import { Layout } from "../components/Layout";
import { Scene } from "../components/Scene";

const steps = [
  { emoji: "📦", title: "Создайте группу", text: "Название, бюджет и даты. Пригласите друзей ссылкой или кодом." },
  { emoji: "📝", title: "Расскажите о себе", text: "Интересы, вишлист и «что точно не дарить» — чтобы Санта угадал." },
  { emoji: "🎲", title: "Жеребьёвка", text: "Сервер честно распределит пары с учётом исключений. Каждый видит только своего получателя." },
  { emoji: "💬", title: "Анонимный чат", text: "Санта может уточнить размер или цвет — получатель не узнает, кто спрашивает." },
  { emoji: "🎁", title: "Вручение и раскрытие", text: "Отметьте «куплен» и «получен», а в день вручения узнайте, кто кому дарил." },
];

export function Landing() {
  const { me } = useAuth();
  if (me) return <Navigate to="/groups" replace />;
  return (
    <Layout wide>
      <section className="pt-6 text-center fade-in">
        <h1 className="font-display text-4xl font-extrabold leading-tight sm:text-6xl">
          тайный санта<span className="text-berry">.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-mist">
          Приложение помогает <b className="text-snow">угадать</b>, а не заказать. Жеребьёвка, вишлисты и анонимный чат —
          без бумажек и путаницы в чатах.
        </p>
        <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/register"
            className="w-full rounded-2xl bg-berry px-7 py-4 text-lg font-bold shadow-[0_10px_30px_-10px_rgba(255,90,102,0.9)] hover:bg-berry-dark sm:w-auto"
          >
            Создать игру
          </Link>
          <Link to="/login" className="w-full rounded-2xl bg-white/10 px-7 py-4 text-lg font-bold hover:bg-white/15 sm:w-auto">
            У меня есть код
          </Link>
        </div>
      </section>

      <div className="mx-auto mt-6 max-w-3xl">
        <Scene />
      </div>

      <section className="mx-auto mt-10 max-w-3xl">
        <h2 className="mb-6 text-center font-display text-2xl font-bold">Как это работает</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {steps.map((s, i) => (
            <div key={s.title} className={`glass rounded-3xl p-5 ${i === steps.length - 1 ? "sm:col-span-2" : ""}`}>
              <div className="flex items-start gap-4">
                <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-2xl">{s.emoji}</div>
                <div>
                  <div className="font-display text-sm text-gold">Шаг {i + 1}</div>
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="mt-1 text-mist">{s.text}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-mist">
          🔒 Результат жеребьёвки видит только даритель — даже организатор не знает пар.
        </p>
      </section>
    </Layout>
  );
}
