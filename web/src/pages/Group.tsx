import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type GroupDetail } from "../api";
import { Layout } from "../components/Layout";
import { Avatar, BackLink, Button, Card, ErrorBox, Progress, Spinner, Toggle, useToast } from "../components/ui";
import { daysUntil, formatDate, formatMoney, haptic, MODES, plural, tg } from "../lib";

export function useGroup(id: string) {
  return useQuery({ queryKey: ["group", id], queryFn: () => api<GroupDetail>(`/groups/${id}`) });
}

export function GroupPage() {
  const { id = "" } = useParams();
  const { data: g, isLoading, error } = useGroup(id);
  if (isLoading) return <Layout><Spinner /></Layout>;
  if (!g) return <Layout><BackLink to="/groups">Мои группы</BackLink><ErrorBox error={error} /></Layout>;
  const mode = MODES.find((m) => m.id === g.mode)!;

  return (
    <Layout>
      <BackLink to="/groups">Мои группы</BackLink>
      <div className="space-y-4 fade-in">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-2xl font-bold">{g.name}</h1>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${g.status === "OPEN" ? "bg-gold/15 text-gold" : "bg-pine/15 text-pine"}`}>
              {g.status === "OPEN" ? "набор участников" : "обмен идёт"}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <Stat label="Бюджет" value={formatMoney(g.budget, g.currency)} />
            <Stat label="Жеребьёвка" value={formatDate(g.drawDate)} />
            <Stat label="Вручение" value={formatDate(g.deliveryDate)} />
          </div>
          <div className="mt-3 text-sm text-mist">
            {mode.emoji} Режим «{mode.title}»: {mode.text}
          </div>
        </Card>

        {g.status === "OPEN" ? <OpenPhase g={g} /> : <DrawnPhase g={g} />}
        <Members g={g} />
        {g.isOrganizer && g.status === "OPEN" && <OrganizerPanel g={g} />}
        <DangerZone g={g} />
      </div>
    </Layout>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/6 p-3">
      <div className="text-xs text-mist">{label}</div>
      <div className="font-bold">{value}</div>
    </div>
  );
}

function OpenPhase({ g }: { g: GroupDetail }) {
  const [params] = useSearchParams();
  const toast = useToast();
  const link = `${location.origin}/join/${g.inviteCode}`;
  const me = g.members.find((m) => m.isMe)!;
  const days = daysUntil(g.drawDate);
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    haptic();
    toast("Скопировано ✨");
  };
  const share = () => {
    const text = `Присоединяйся к Тайному Санте «${g.name}»!`;
    if (tg?.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
    else if (navigator.share) navigator.share({ title: g.name, text, url: link }).catch(() => {});
    else copy(link);
  };

  return (
    <>
      <Card className={params.get("created") ? "ring-2 ring-gold" : ""}>
        {params.get("created") && <div className="mb-2 font-bold text-gold">🎉 Группа создана! Теперь позовите друзей</div>}
        <h2 className="font-bold">Приглашение</h2>
        <p className="mt-1 text-sm text-mist">Отправьте ссылку или код — по ним можно вступить до жеребьёвки.</p>
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-night/60 p-2 pl-4">
          <span className="flex-1 truncate font-mono text-sm">{link}</span>
          <Button size="sm" variant="ghost" onClick={() => copy(link)}>Копировать</Button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <button onClick={() => copy(g.inviteCode)} className="cursor-pointer text-left">
            <div className="text-xs text-mist">Код</div>
            <div className="font-mono text-2xl font-bold tracking-[0.3em] text-gold">{g.inviteCode}</div>
          </button>
          <Button variant="gold" onClick={share}>Поделиться</Button>
        </div>
      </Card>

      <Link to={`/groups/${g.id}/wishlist`} className="block">
        <Card className="transition hover:bg-white/10">
          <div className="flex items-center gap-4">
            <div className="text-3xl">📝</div>
            <div className="flex-1">
              <div className="font-bold">Мой вишлист</div>
              <div className="text-sm text-mist">
                {me.wishlistCount
                  ? `${me.wishlistCount} ${plural(me.wishlistCount, "позиция", "позиции", "позиций")} · можно дополнять`
                  : "Пока пусто — расскажите Санте, что вы хотите"}
              </div>
            </div>
            <span className="text-mist">→</span>
          </div>
        </Card>
      </Link>

      {!g.isOrganizer && (
        <p className="text-center text-sm text-mist">
          🎲 Жеребьёвка {days > 0 ? `через ${days} ${plural(days, "день", "дня", "дней")}` : "скоро"} — {formatDate(g.drawDate)}. Мы пришлём уведомление.
        </p>
      )}
    </>
  );
}

function DrawnPhase({ g }: { g: GroupDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const setStatus = useMutation({
    mutationFn: (body: { bought?: boolean; received?: boolean }) => api(`/groups/${g.id}/status`, { body }),
    onSuccess: (_d, v) => {
      haptic();
      if (v.bought) toast("Отлично! Получатель узнает, что подарок готов 🎁");
      if (v.received) toast("Ура! Санта получит ваше «спасибо» 🎉");
      qc.invalidateQueries({ queryKey: ["group", g.id] });
    },
  });
  const consent = useMutation({
    mutationFn: (revealConsent: boolean) => api(`/groups/${g.id}/membership`, { method: "PATCH", body: { revealConsent } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["group", g.id] }),
  });
  const p = g.progress!;
  const days = daysUntil(g.deliveryDate);

  return (
    <>
      {g.revealOpen && (
        <Link to={`/groups/${g.id}/reveal`} className="block">
          <div className="rounded-3xl bg-gradient-to-r from-berry to-[#ff8a5c] p-5 text-center shadow-[0_10px_40px_-10px_rgba(255,90,102,0.8)] transition hover:brightness-105">
            <div className="text-4xl">🎉</div>
            <div className="mt-1 font-display text-xl font-bold">Кто кому дарил?</div>
            <div className="text-sm text-white/85">Сегодня день вручения — откройте раскрытие</div>
          </div>
        </Link>
      )}

      <Link to={`/groups/${g.id}/recipient`} className="block">
        <div className="glass relative overflow-hidden rounded-3xl p-5 transition hover:bg-white/10">
          <div className="absolute -right-6 -top-6 text-8xl opacity-15">🎁</div>
          <div className="text-sm font-semibold text-gold">Вы — Тайный Санта для…</div>
          <div className="mt-1 font-display text-2xl font-bold">Узнать получателя →</div>
          <div className="mt-1 text-sm text-mist">Его анкета и вишлист. Видите только вы.</div>
        </div>
      </Link>

      <div className="grid grid-cols-2 gap-3">
        <ChatTile to={`/groups/${g.id}/chat/recipient`} emoji="🎅" title="Написать получателю" sub="Он не узнает, кто вы" unread={g.me.unreadFromRecipient} />
        <ChatTile to={`/groups/${g.id}/chat/santa`} emoji="🤫" title="Чат с моим Сантой" sub="Ответьте на его вопросы" unread={g.me.unreadFromSanta} />
      </div>

      <Card className="space-y-4">
        <h2 className="font-bold">Мои статусы</h2>
        <Toggle
          checked={g.me.giftBought}
          onChange={(v) => setStatus.mutate({ bought: v })}
          label={<span><b>🛍️ Подарок куплен</b><span className="block text-sm text-mist">Отмечаю как даритель</span></span>}
        />
        <Toggle
          checked={g.me.giftReceived}
          onChange={(v) => setStatus.mutate({ received: v })}
          label={<span><b>📦 Подарок получен</b><span className="block text-sm text-mist">Отмечаю как получатель</span></span>}
        />
        <Toggle
          checked={g.me.revealConsent}
          onChange={(v) => consent.mutate(v)}
          label={<span><b>🎭 Раскрыть меня в день вручения</b><span className="block text-sm text-mist">Если выключить, получатель так и не узнает, кто его Санта</span></span>}
        />
      </Card>

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">Прогресс группы</h2>
          <span className="text-sm text-mist">
            {days > 0 ? `до вручения ${days} ${plural(days, "день", "дня", "дней")}` : "день вручения!"}
          </span>
        </div>
        <div className="mt-4 space-y-3 text-sm">
          <div>
            <div className="mb-1 flex justify-between"><span>🛍️ Купили подарок</span><b>{p.bought} из {p.total}</b></div>
            <Progress value={p.bought} total={p.total} color="bg-gold" />
          </div>
          <div>
            <div className="mb-1 flex justify-between"><span>📦 Получили подарок</span><b>{p.received} из {p.total}</b></div>
            <Progress value={p.received} total={p.total} />
          </div>
        </div>
        <p className="mt-3 text-xs text-mist">Только общие числа — без имён пар. Пары не видит даже организатор.</p>
      </Card>

      <Link to={`/groups/${g.id}/wishlist`} className="block text-center text-sm font-semibold text-mist hover:text-snow">
        📝 Мой вишлист — можно дополнять и после жеребьёвки
      </Link>
    </>
  );
}

function ChatTile({ to, emoji, title, sub, unread }: { to: string; emoji: string; title: string; sub: string; unread: number }) {
  return (
    <Link to={to} className="glass relative rounded-3xl p-4 transition hover:bg-white/10">
      {unread > 0 && (
        <span className="absolute right-3 top-3 grid min-w-6 place-items-center rounded-full bg-berry px-1.5 text-xs font-bold">{unread}</span>
      )}
      <div className="text-3xl">{emoji}</div>
      <div className="mt-2 font-bold leading-tight">{title}</div>
      <div className="text-xs text-mist">{sub}</div>
    </Link>
  );
}

function Members({ g }: { g: GroupDetail }) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (userId: string) => api(`/groups/${g.id}/members/${userId}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["group", g.id] }),
  });
  return (
    <Card>
      <h2 className="mb-3 font-bold">
        Участники · {g.members.length}
      </h2>
      {g.status === "OPEN" && g.members.length < 3 && (
        <p className="mb-3 rounded-2xl bg-gold/10 px-3 py-2 text-sm text-gold">Для жеребьёвки нужно минимум 3 участника</p>
      )}
      {g.status === "OPEN" && g.members.length === 3 && (
        <p className="mb-3 rounded-2xl bg-white/6 px-3 py-2 text-xs text-mist">
          💡 Втроём каждый сможет вычислить всю цепочку дарителей. Для настоящей тайны лучше от 4 человек.
        </p>
      )}
      <ul className="space-y-2">
        {g.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar user={m} size={40} />
            <div className="flex-1">
              <div className="font-semibold">
                {m.name} {m.isMe && <span className="text-mist">(вы)</span>}
              </div>
              <div className="text-xs text-mist">
                {m.isOrganizer && "👑 организатор · "}
                {m.wishlistCount ? `✅ вишлист: ${m.wishlistCount}` : "вишлист пока пуст"}
              </div>
            </div>
            {g.isOrganizer && g.status === "OPEN" && !m.isMe && (
              <button
                aria-label={`Удалить ${m.name}`}
                onClick={() => confirm(`Удалить ${m.name} из группы?`) && remove.mutate(m.id)}
                className="grid size-8 place-items-center rounded-full text-mist hover:bg-white/10 hover:text-berry cursor-pointer"
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function OrganizerPanel({ g }: { g: GroupDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["group", g.id] });
  const addEx = useMutation({
    mutationFn: () => api(`/groups/${g.id}/exclusions`, { body: { aUserId: a, bUserId: b } }),
    onSuccess: () => { setA(""); setB(""); refresh(); },
  });
  const delEx = useMutation({
    mutationFn: (exId: string) => api(`/groups/${g.id}/exclusions/${exId}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const drawM = useMutation({
    mutationFn: () => api(`/groups/${g.id}/draw`, { body: {} }),
    onSuccess: () => { haptic(); toast("Жеребьёвка проведена! 🎲"); refresh(); },
    onError: () => haptic("error"),
  });
  const setMode = useMutation({
    mutationFn: (mode: string) => api(`/groups/${g.id}`, { method: "PATCH", body: { mode } }),
    onSuccess: refresh,
  });
  const drawErr = drawM.error as ApiError | null;
  const problemNames = (drawErr?.data?.problemNames as string[] | undefined) ?? [];

  return (
    <Card className="space-y-5 ring-1 ring-gold/30">
      <h2 className="font-display text-lg font-bold">👑 Панель организатора</h2>

      <div>
        <h3 className="font-bold">Исключения</h3>
        <p className="text-sm text-mist">Пары или семьи, которые не должны дарить друг другу.</p>
        {g.exclusions.length > 0 && (
          <ul className="mt-3 space-y-2">
            {g.exclusions.map((e) => (
              <li key={e.id} className="flex items-center gap-2 rounded-2xl bg-white/6 px-3 py-2 text-sm">
                <span className="flex-1">{e.a.name} <span className="text-berry">⇎</span> {e.b.name}</span>
                <button onClick={() => delEx.mutate(e.id)} className="text-mist hover:text-berry cursor-pointer" aria-label="Удалить исключение">✕</button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select className="input" value={a} onChange={(e) => setA(e.target.value)}>
            <option value="">Участник…</option>
            {g.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className="input" value={b} onChange={(e) => setB(e.target.value)}>
            <option value="">…не дарит и не получает от</option>
            {g.members.filter((m) => m.id !== a).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <Button variant="ghost" disabled={!a || !b} loading={addEx.isPending} onClick={() => addEx.mutate()}>Добавить</Button>
        </div>
        <div className="mt-2"><ErrorBox error={addEx.error} /></div>
      </div>

      <div>
        <h3 className="font-bold">Режим подсказок</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode.mutate(m.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold cursor-pointer ${g.mode === m.id ? "bg-gold text-night" : "bg-white/8 hover:bg-white/14"}`}
            >
              {m.emoji} {m.title}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-bold">Жеребьёвка</h3>
        <p className="text-sm text-mist">
          Пройдёт автоматически {formatDate(g.drawDate)}. Если все в сборе — можно провести сейчас. После жеребьёвки нельзя вступить в группу и изменить исключения.
        </p>
        {drawErr && (
          <div className="mt-3 rounded-2xl border border-berry/40 bg-berry/10 px-4 py-3 text-sm text-[#ffc2c7]">
            {drawErr.message}
            {problemNames.length > 0 && <div className="mt-1 font-bold">Участники: {problemNames.join(", ")}</div>}
          </div>
        )}
        <Button
          size="lg"
          className="mt-3 w-full"
          disabled={g.members.length < 3}
          loading={drawM.isPending}
          onClick={() => confirm(`Провести жеребьёвку для ${g.members.length} участников?`) && drawM.mutate()}
        >
          🎲 Провести жеребьёвку
        </Button>
      </div>
    </Card>
  );
}

function DangerZone({ g }: { g: GroupDetail }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const me = g.members.find((m) => m.isMe)!;
  const del = useMutation({
    mutationFn: () => api(`/groups/${g.id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["groups"] }); nav("/groups"); },
  });
  const leave = useMutation({
    mutationFn: () => api(`/groups/${g.id}/members/${me.id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["groups"] }); nav("/groups"); },
  });
  if (g.isOrganizer) {
    return (
      <div className="pt-2 text-center">
        <Button variant="danger" size="sm" onClick={() => confirm("Удалить группу для всех участников? Это нельзя отменить.") && del.mutate()}>
          Удалить группу
        </Button>
      </div>
    );
  }
  if (g.status !== "OPEN") return null;
  return (
    <div className="pt-2 text-center">
      <Button variant="danger" size="sm" onClick={() => confirm("Выйти из группы?") && leave.mutate()}>Выйти из группы</Button>
    </div>
  );
}
