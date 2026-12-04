import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, type GroupSummary } from "../api";
import { Layout } from "../components/Layout";
import { Button, Card, Spinner } from "../components/ui";
import { daysUntil, formatDate, formatMoney, plural } from "../lib";
import { useAuth } from "../auth";

export function Groups() {
  const { me } = useAuth();
  const nav = useNavigate();
  const [code, setCode] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["groups"], queryFn: () => api<GroupSummary[]>("/groups") });

  return (
    <Layout>
      <div className="fade-in">
        <h1 className="font-display text-3xl font-bold">Привет, {me?.name}! 👋</h1>
        <p className="mt-1 text-mist">Ваши обмены подарками</p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link to="/groups/new" className="glass group rounded-3xl p-5 transition hover:bg-white/10">
            <div className="text-3xl wiggle">🎄</div>
            <div className="mt-2 font-bold">Создать группу</div>
            <div className="text-sm text-mist">Вы станете организатором</div>
          </Link>
          <form
            className="glass rounded-3xl p-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) nav(`/join/${code.trim().toUpperCase()}`);
            }}
          >
            <div className="font-bold">Есть код приглашения?</div>
            <div className="mt-2 flex gap-2">
              <input
                className="input font-mono uppercase tracking-widest"
                placeholder="ABC123"
                maxLength={10}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Button variant="gold" size="sm" className="px-4">→</Button>
            </div>
          </form>
        </div>

        <div className="mt-8 space-y-3">
          {isLoading && <Spinner />}
          {data?.length === 0 && (
            <p className="py-8 text-center text-mist">Пока нет групп. Создайте свою или вступите по коду ❄️</p>
          )}
          {data?.map((g) => {
            const days = daysUntil(g.status === "OPEN" ? g.drawDate : g.deliveryDate);
            return (
              <Link key={g.id} to={`/groups/${g.id}`} className="block">
                <Card className="transition hover:bg-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-lg font-bold">{g.name}</div>
                      <div className="mt-1 text-sm text-mist">
                        {formatMoney(g.budget, g.currency)} · {g.memberCount}{" "}
                        {plural(g.memberCount, "участник", "участника", "участников")}
                        {g.isOrganizer && " · вы организатор"}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        g.status === "OPEN" ? "bg-gold/15 text-gold" : "bg-pine/15 text-pine"
                      }`}
                    >
                      {g.status === "OPEN" ? "набор" : "обмен идёт"}
                    </span>
                  </div>
                  <div className="mt-3 text-sm">
                    {g.status === "OPEN" ? "🎲 Жеребьёвка" : "🎁 Вручение"} {formatDate(g.status === "OPEN" ? g.drawDate : g.deliveryDate)}
                    {days > 0 && <span className="text-mist"> · через {days} {plural(days, "день", "дня", "дней")}</span>}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </Layout>
  );
}
