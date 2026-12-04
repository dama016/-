import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { useAuth } from "../auth";
import { Layout } from "../components/Layout";
import { Button, Card, ErrorBox, Spinner } from "../components/ui";
import { formatDate, formatMoney, plural } from "../lib";

type Invite = {
  name: string;
  budget: number;
  currency: string;
  drawDate: string;
  deliveryDate: string;
  status: "OPEN" | "DRAWN";
  organizer: string;
  memberCount: number;
};

export function Join() {
  const { code = "" } = useParams();
  const { me } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<unknown>(null);
  const { data, error, isLoading } = useQuery({
    queryKey: ["invite", code],
    queryFn: () => api<Invite>(`/invite/${code}`),
    retry: false,
  });

  const join = async () => {
    setBusy(true);
    try {
      const r = await api<{ id: string }>("/groups/join", { body: { code } });
      qc.invalidateQueries({ queryKey: ["groups"] });
      nav(`/groups/${r.id}/wishlist?welcome=1`, { replace: true });
    } catch (e) {
      setJoinError(e);
      setBusy(false);
    }
  };

  const next = encodeURIComponent(`/join/${code}`);
  return (
    <Layout>
      {isLoading && <Spinner />}
      <ErrorBox error={error} />
      {data && (
        <Card className="mt-6 text-center fade-in">
          <div className="text-5xl">💌</div>
          <p className="mt-3 text-mist">{data.organizer} приглашает вас в игру</p>
          <h1 className="mt-1 font-display text-3xl font-bold">{data.name}</h1>
          <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-2xl bg-white/6 p-3">
              <div className="text-mist">Бюджет</div>
              <div className="font-bold">{formatMoney(data.budget, data.currency)}</div>
            </div>
            <div className="rounded-2xl bg-white/6 p-3">
              <div className="text-mist">Жеребьёвка</div>
              <div className="font-bold">{formatDate(data.drawDate)}</div>
            </div>
            <div className="rounded-2xl bg-white/6 p-3">
              <div className="text-mist">Вручение</div>
              <div className="font-bold">{formatDate(data.deliveryDate)}</div>
            </div>
          </div>
          <p className="mt-4 text-sm text-mist">
            Уже {data.memberCount} {plural(data.memberCount, "участник", "участника", "участников")}
          </p>
          <div className="mt-5"><ErrorBox error={joinError} /></div>
          {data.status !== "OPEN" ? (
            <p className="mt-4 font-semibold text-berry">Жеребьёвка уже прошла — вступить нельзя.</p>
          ) : me ? (
            <Button size="lg" className="mt-4 w-full" loading={busy} onClick={join}>
              Вступить в игру
            </Button>
          ) : (
            <div className="mt-4 space-y-2">
              <Link to={`/register?next=${next}`} className="block rounded-2xl bg-berry py-4 text-lg font-bold hover:bg-berry-dark">
                Зарегистрироваться и вступить
              </Link>
              <Link to={`/login?next=${next}`} className="block rounded-2xl bg-white/10 py-3 font-bold hover:bg-white/15">
                У меня есть аккаунт
              </Link>
            </div>
          )}
        </Card>
      )}
    </Layout>
  );
}
