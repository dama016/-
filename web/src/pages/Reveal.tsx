import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, type PublicUser } from "../api";
import { Layout } from "../components/Layout";
import { Avatar, BackLink, Button, ErrorBox, Spinner } from "../components/ui";
import { haptic } from "../lib";
import { useGroup } from "./Group";

type Pair = { receiver: PublicUser; giver: PublicUser | null; received: boolean };

function Confetti() {
  const pieces = Array.from({ length: 60 }, (_, i) => i);
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {pieces.map((i) => (
        <span
          key={i}
          className="absolute top-[-20px] block h-3 w-2 rounded-sm"
          style={{
            left: `${(i * 37) % 100}%`,
            background: ["#ff5a66", "#ffd166", "#34c48b", "#eef3ff", "#7aa2ff"][i % 5],
            animation: `confetti ${2.5 + (i % 5) * 0.4}s ${(i % 10) * 0.12}s ease-in forwards`,
            transform: `rotate(${i * 23}deg)`,
          }}
        />
      ))}
      <style>{`@keyframes confetti { to { transform: translateY(110vh) rotate(720deg); opacity: .8 } }`}</style>
    </div>
  );
}

/** Раскрытие «кто кому дарил»: карточки переворачиваются по одной. */
export function Reveal() {
  const { id = "" } = useParams();
  const { data: g } = useGroup(id);
  const { data, isLoading, error } = useQuery({ queryKey: ["reveal", id], queryFn: () => api<{ pairs: Pair[] }>(`/groups/${id}/reveal`) });
  const [shown, setShown] = useState(0);
  const pairs = data?.pairs ?? [];
  const done = pairs.length > 0 && shown >= pairs.length;

  useEffect(() => {
    if (shown > 0) haptic();
  }, [shown]);

  return (
    <Layout>
      <BackLink to={`/groups/${id}`}>{g?.name ?? "Группа"}</BackLink>
      {done && <Confetti />}
      <h1 className="text-center font-display text-3xl font-bold">Кто кому дарил? 🎉</h1>
      <p className="mt-1 text-center text-mist">Переворачивайте карточки по одной</p>
      {isLoading && <Spinner />}
      <div className="mt-4"><ErrorBox error={error} /></div>

      <div className="mt-6 space-y-3">
        {pairs.map((p, i) => (
          <div key={i} className={`flip ${i < shown ? "open" : ""}`}>
            <div className="flip-inner h-24">
              <button
                className="flip-face glass flex w-full cursor-pointer items-center gap-4 rounded-3xl px-5"
                onClick={() => i === shown && setShown(shown + 1)}
                disabled={i !== shown}
              >
                <Avatar user={p.receiver} size={48} />
                <div className="flex-1 text-left">
                  <div className="text-sm text-mist">Подарок для</div>
                  <div className="font-bold">{p.receiver.name}</div>
                </div>
                <span className={`text-3xl ${i === shown ? "wiggle" : "opacity-40"}`}>🎁</span>
              </button>
              <div className="flip-face flip-back flex items-center gap-3 rounded-3xl bg-gradient-to-r from-night-3 to-[#2d3f7d] px-5 ring-1 ring-gold/40">
                {p.giver ? <Avatar user={p.giver} size={48} /> : <span className="grid size-12 place-items-center rounded-full bg-white/10 text-2xl">🎭</span>}
                <div className="flex-1">
                  <div className="font-bold">{p.giver ? p.giver.name : "Санта пожелал остаться тайным"}</div>
                  <div className="text-sm text-mist">→ дарил(а) {p.receiver.name} {p.received ? "· подарок получен ✅" : ""}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {pairs.length > 0 && !done && (
        <Button className="mt-6 w-full" variant="ghost" onClick={() => setShown(pairs.length)}>
          Открыть все сразу
        </Button>
      )}
      {done && <p className="mt-8 text-center text-lg font-bold text-gold">С Новым годом! 🎄</p>}
    </Layout>
  );
}
