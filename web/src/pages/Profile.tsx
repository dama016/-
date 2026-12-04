import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, type Me } from "../api";
import { useAuth } from "../auth";
import { Layout } from "../components/Layout";
import { Avatar, Button, Card, ErrorBox, Field, useToast } from "../components/ui";
import { AVATARS, INTERESTS, resizeImage, tg, VIBES } from "../lib";
import { QuestionnaireEditor } from "./Onboarding";

export function Profile() {
  const { me, setMe, logout } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [name, setName] = useState(me?.name ?? "");
  const [editQ, setEditQ] = useState(false);
  const { data: cfg } = useQuery({ queryKey: ["config"], queryFn: () => api<{ telegramBot: string | null }>("/config") });

  const patch = useMutation({
    mutationFn: (body: Partial<Me>) => api<Me>("/me", { method: "PATCH", body }),
    onSuccess: (u) => {
      setMe(u);
      toast("Сохранено ✨");
    },
  });
  const linkTg = useMutation({
    mutationFn: () => api<{ url?: string; linked?: boolean }>("/me/telegram", { body: tg ? { initData: tg.initData } : {} }),
    onSuccess: async (r) => {
      if (r.url) window.open(r.url, "_blank");
      if (r.linked) setMe(await api<Me>("/me"));
    },
  });
  const unlinkTg = useMutation({
    mutationFn: () => api("/me/telegram", { method: "DELETE" }),
    onSuccess: async () => setMe(await api<Me>("/me")),
  });
  const del = useMutation({
    mutationFn: () => api("/me", { method: "DELETE" }),
    onSuccess: () => {
      logout();
      nav("/");
    },
  });

  if (!me) return null;

  return (
    <Layout>
      <div className="space-y-4 fade-in">
        <h1 className="font-display text-3xl font-bold">Профиль</h1>

        <Card>
          <div className="flex items-center gap-4">
            <Avatar user={me} size={72} />
            <div className="flex-1">
              <div className="text-lg font-bold">{me.name}</div>
              <div className="text-sm text-mist">{me.email ?? "вход через Telegram"}</div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {AVATARS.map((a) => (
              <button
                key={a}
                onClick={() => patch.mutate({ avatar: a })}
                className={`grid size-11 place-items-center rounded-full text-2xl transition cursor-pointer ${me.avatar === a ? "bg-gold/30 ring-2 ring-gold" : "bg-white/8 hover:bg-white/14"}`}
              >
                {a}
              </button>
            ))}
            <label className="grid size-11 cursor-pointer place-items-center rounded-full bg-white/8 text-xl hover:bg-white/14" title="Загрузить фото">
              📷
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) patch.mutate({ avatar: await resizeImage(f) });
                }}
              />
            </label>
          </div>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              patch.mutate({ name });
            }}
          >
            <Field label="Имя">
              <input className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Button className="self-end" variant="ghost" disabled={!name.trim() || name === me.name}>Сохранить</Button>
          </form>
          <div className="mt-2"><ErrorBox error={patch.error} /></div>
        </Card>

        <Card>
          {editQ ? (
            <QuestionnaireEditor
              initial={me}
              submitLabel="Сохранить"
              onDone={async (v) => {
                await patch.mutateAsync({ ...v, onboarded: true });
                setEditQ(false);
              }}
            />
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-bold">Анкета для Санты</h2>
                <Button size="sm" variant="ghost" onClick={() => setEditQ(true)}>Изменить</Button>
              </div>
              <p className="mt-1 text-sm text-mist">Общая для всех групп. Её видит только ваш Санта.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {me.interests.filter((i) => INTERESTS.includes(i)).map((t) => (
                  <span key={t} className="rounded-full bg-white/8 px-3 py-1 text-sm">{t}</span>
                ))}
                {me.vibe.map((v) => {
                  const x = VIBES.find((y) => y.id === v);
                  return x ? <span key={v} className="rounded-full bg-gold/15 px-3 py-1 text-sm text-gold">{x.emoji} {x.label}</span> : null;
                })}
                {me.interests.length === 0 && me.vibe.length === 0 && <span className="text-sm text-mist">Пока не заполнена</span>}
              </div>
              {me.dontGift && <p className="mt-3 text-sm"><b>🚫 Не дарить:</b> <span className="text-mist">{me.dontGift}</span></p>}
            </>
          )}
        </Card>

        <Card>
          <h2 className="font-bold">✈️ Telegram</h2>
          <p className="mt-1 text-sm text-mist">Уведомления о жеребьёвке, сообщениях и дате вручения придут в Telegram.</p>
          {me.telegramLinked ? (
            <div className="mt-3 flex items-center justify-between">
              <span className="font-semibold text-pine">✅ Подключён</span>
              <Button size="sm" variant="ghost" onClick={() => unlinkTg.mutate()}>Отключить</Button>
            </div>
          ) : (
            <Button className="mt-3" variant="gold" disabled={!tg && !cfg?.telegramBot} loading={linkTg.isPending} onClick={() => linkTg.mutate()}>
              Подключить Telegram
            </Button>
          )}
          {!tg && !cfg?.telegramBot && !me.telegramLinked && <p className="mt-2 text-xs text-mist">Бот ещё не настроен на сервере.</p>}
          <div className="mt-2"><ErrorBox error={linkTg.error} /></div>
        </Card>

        <div className="flex flex-col gap-2 pt-2">
          <Button variant="outline" onClick={() => { logout(); nav("/"); }}>Выйти</Button>
          <Button
            variant="danger"
            loading={del.isPending}
            onClick={() => confirm("Удалить аккаунт и все ваши данные? Это нельзя отменить.") && del.mutate()}
          >
            Удалить аккаунт
          </Button>
          <ErrorBox error={del.error} />
          <p className="text-center text-xs text-mist">
            Мы храним только имя, почту, аватар, анкету и вишлисты. Адрес и телефон не собираем.
          </p>
        </div>
      </div>
    </Layout>
  );
}
