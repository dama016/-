import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, type Recipient as R } from "../api";
import { Layout } from "../components/Layout";
import { Avatar, BackLink, Card, ErrorBox, Spinner } from "../components/ui";
import { formatMoney, haptic, MODES, VIBES } from "../lib";
import { useGroup } from "./Group";

export function Recipient() {
  const { id = "" } = useParams();
  const { data: g } = useGroup(id);
  const { data: r, isLoading, error } = useQuery({ queryKey: ["recipient", id], queryFn: () => api<R>(`/groups/${id}/recipient`) });
  const seenKey = `seen_recipient_${id}`;
  const [open, setOpen] = useState(() => localStorage.getItem(seenKey) === "1");

  const reveal = () => {
    setOpen(true);
    haptic();
    localStorage.setItem(seenKey, "1");
  };

  return (
    <Layout>
      <BackLink to={`/groups/${id}`}>{g?.name ?? "Группа"}</BackLink>
      {isLoading && <Spinner />}
      <ErrorBox error={error} />
      {r && (
        <div className="space-y-4">
          {/* Конверт: при первом открытии карточка переворачивается */}
          <div className={`flip ${open ? "open" : ""}`}>
            <div className="flip-inner h-64">
              <button onClick={reveal} className="flip-face glass flex cursor-pointer flex-col items-center justify-center rounded-3xl">
                <div className="text-6xl wiggle">✉️</div>
                <div className="mt-3 font-display text-xl font-bold">Нажмите, чтобы открыть</div>
                <div className="text-sm text-mist">Убедитесь, что никто не подглядывает 👀</div>
              </button>
              <div className="flip-face flip-back flex flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-berry to-[#c2354a] p-5 text-center">
                <div className="text-sm font-semibold text-white/80">Вы дарите подарок</div>
                <div className="my-3"><Avatar user={r.user} size={88} /></div>
                <div className="font-display text-3xl font-bold">{r.user.name}</div>
                {g && <div className="mt-1 text-sm text-white/85">бюджет {formatMoney(g.budget, g.currency)}</div>}
              </div>
            </div>
          </div>

          {open && (
            <div className="space-y-4 fade-in">
              {(r.interests.length > 0 || r.vibe.length > 0) && (
                <Card>
                  <h2 className="mb-3 font-bold">✨ Интересы</h2>
                  <div className="flex flex-wrap gap-2">
                    {r.interests.map((t) => (
                      <span key={t} className="rounded-full bg-white/8 px-3 py-1.5 text-sm">{t}</span>
                    ))}
                  </div>
                  {r.vibe.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-2 text-sm text-mist">Любит подарки:</div>
                      <div className="flex flex-wrap gap-2">
                        {r.vibe.map((v) => {
                          const x = VIBES.find((y) => y.id === v);
                          return x ? <span key={v} className="rounded-full bg-gold/15 px-3 py-1.5 text-sm text-gold">{x.emoji} {x.label}</span> : null;
                        })}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {r.dontGift && (
                <Card className="border-berry/30">
                  <h2 className="mb-1 font-bold">🚫 Точно не дарить</h2>
                  <p className="whitespace-pre-wrap text-mist">{r.dontGift}</p>
                </Card>
              )}

              <Card>
                <h2 className="mb-1 font-bold">📝 Вишлист</h2>
                {r.mode === "SURPRISE" ? (
                  <p className="text-sm text-mist">
                    {MODES.find((m) => m.id === "SURPRISE")!.emoji} В этой группе режим «Сюрприз» — список желаний скрыт. Ориентируйтесь на интересы или спросите в чате!
                  </p>
                ) : r.wishlist.length === 0 ? (
                  <p className="text-sm text-mist">Пока пусто. Можно аккуратно спросить в анонимном чате 😉</p>
                ) : (
                  <>
                    {r.mode === "EXACT" && <p className="mb-3 text-xs text-mist">Ссылки — примеры: «что-то вроде этого»</p>}
                    <ul className="space-y-2">
                      {r.wishlist.map((w) => (
                        <li key={w.id} className="rounded-2xl bg-white/6 p-3">
                          <div className="font-semibold">🎁 {w.title}</div>
                          {w.comment && <div className="text-sm text-mist">{w.comment}</div>}
                          {w.url && (
                            <a href={w.url} target="_blank" rel="noreferrer" className="block truncate text-sm text-gold hover:underline">{w.url}</a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Card>

              {r.interests.length === 0 && !r.dontGift && r.wishlist.length === 0 && (
                <p className="text-center text-sm text-mist">Получатель пока ничего не рассказал о себе.</p>
              )}

              <Link
                to={`/groups/${id}/chat/recipient`}
                className="block rounded-2xl bg-white/10 py-4 text-center font-bold hover:bg-white/15"
              >
                🎅 Анонимно написать {r.user.name}
              </Link>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
