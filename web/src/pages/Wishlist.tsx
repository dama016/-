import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Me, type WishItem } from "../api";
import { useAuth } from "../auth";
import { Layout } from "../components/Layout";
import { BackLink, Button, Card, ErrorBox, Field, Spinner, useToast } from "../components/ui";
import { MODES } from "../lib";
import { useGroup } from "./Group";

export function Wishlist() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const { me, setMe } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const { data: g } = useGroup(id);
  const { data: items, isLoading } = useQuery({
    queryKey: ["wishlist", id],
    queryFn: () => api<WishItem[]>(`/groups/${id}/wishlist`),
  });
  const [form, setForm] = useState({ title: "", comment: "", url: "" });
  const [editing, setEditing] = useState<string | null>(null);
  const [dontGift, setDontGift] = useState(me?.dontGift ?? "");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["wishlist", id] });
    qc.invalidateQueries({ queryKey: ["group", id] });
  };
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/groups/${id}/wishlist/${editing}`, { method: "PATCH", body: form })
        : api(`/groups/${id}/wishlist`, { body: form }),
    onSuccess: () => {
      setForm({ title: "", comment: "", url: "" });
      setEditing(null);
      refresh();
    },
  });
  const del = useMutation({
    mutationFn: (itemId: string) => api(`/groups/${id}/wishlist/${itemId}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const saveDont = useMutation({
    mutationFn: () => api<Me>("/me", { method: "PATCH", body: { dontGift } }),
    onSuccess: (u) => {
      setMe(u);
      toast("Сохранено ✨");
    },
  });

  const mode = g ? MODES.find((m) => m.id === g.mode)! : null;

  return (
    <Layout>
      <BackLink to={`/groups/${id}`}>{g?.name ?? "Группа"}</BackLink>
      <div className="space-y-4 fade-in">
        {params.get("welcome") && (
          <Card className="ring-2 ring-gold">
            <div className="font-bold text-gold">🎉 Вы в игре!</div>
            <p className="mt-1 text-sm">Добавьте пару идей для своего Санты — так ему будет проще угадать.</p>
          </Card>
        )}
        <div>
          <h1 className="font-display text-2xl font-bold">Мой вишлист</h1>
          {mode && (
            <p className="mt-2 rounded-2xl bg-white/6 px-4 py-3 text-sm text-mist">
              {mode.emoji} В этой группе режим «<b className="text-snow">{mode.title}</b>»:{" "}
              {g!.mode === "EXACT" && "Санта увидит позиции и ссылки."}
              {g!.mode === "HINTS" && "Санта увидит позиции и комментарии, но не ссылки."}
              {g!.mode === "SURPRISE" && "Санта не увидит список — только ваши интересы и «что не дарить». Список поможет, если режим сменят."}
            </p>
          )}
        </div>

        <Card>
          <h2 className="mb-3 font-bold">{editing ? "Изменить позицию" : "Добавить желание"}</h2>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <Field label="Что хочется">
              <input className="input" required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Например: тёплые носки с оленями" />
            </Field>
            <Field label="Комментарий" hint="Размер, цвет, любимый вкус — всё, что поможет">
              <input className="input" maxLength={1000} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} placeholder="Размер 38–40, лучше красные" />
            </Field>
            <Field label="Ссылка на пример" hint="Не обязательно. Санта поймёт: «что-то вроде этого»">
              <input className="input" type="url" maxLength={2000} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
            </Field>
            <ErrorBox error={save.error} />
            <div className="flex gap-2">
              {editing && (
                <Button type="button" variant="ghost" onClick={() => { setEditing(null); setForm({ title: "", comment: "", url: "" }); }}>
                  Отмена
                </Button>
              )}
              <Button className="flex-1" loading={save.isPending}>{editing ? "Сохранить" : "Добавить"}</Button>
            </div>
          </form>
        </Card>

        {isLoading ? (
          <Spinner />
        ) : (
          items &&
          items.length > 0 && (
            <ul className="space-y-2">
              {items.map((w) => (
                <li key={w.id} className="glass flex items-start gap-3 rounded-2xl p-4">
                  <span className="text-xl">🎁</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{w.title}</div>
                    {w.comment && <div className="text-sm text-mist">{w.comment}</div>}
                    {w.url && (
                      <a href={w.url} target="_blank" rel="noreferrer" className="block truncate text-sm text-gold hover:underline">
                        {w.url}
                      </a>
                    )}
                  </div>
                  <button
                    className="text-sm text-mist hover:text-snow cursor-pointer"
                    onClick={() => { setEditing(w.id); setForm({ title: w.title, comment: w.comment, url: w.url }); scrollTo({ top: 0, behavior: "smooth" }); }}
                  >
                    ✏️
                  </button>
                  <button className="text-sm text-mist hover:text-berry cursor-pointer" onClick={() => del.mutate(w.id)} aria-label="Удалить">
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )
        )}

        <Card>
          <h2 className="font-bold">🚫 Что точно не дарить</h2>
          <p className="mb-3 text-sm text-mist">Видно Санте в любом режиме. Общее для всех ваших групп.</p>
          <textarea
            className="input min-h-24"
            maxLength={1000}
            value={dontGift}
            onChange={(e) => setDontGift(e.target.value)}
            placeholder="Аллергии, то, что уже есть, или просто не ваше"
          />
          <Button className="mt-3" variant="ghost" loading={saveDont.isPending} disabled={dontGift === (me?.dontGift ?? "")} onClick={() => saveDont.mutate()}>
            Сохранить
          </Button>
        </Card>
      </div>
    </Layout>
  );
}
