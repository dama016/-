import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ChatMessage, type Recipient } from "../api";
import { Layout } from "../components/Layout";
import { Avatar, BackLink, ErrorBox, Spinner } from "../components/ui";

const QUICK_FOR_SANTA = ["Какой у тебя размер одежды?", "Какой цвет любишь?", "Сладкое ешь?", "Чего тебе не хватает дома?"];

export function Chat() {
  const { id = "", side = "recipient" } = useParams<{ id: string; side: "recipient" | "santa" }>();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const iAmSanta = side === "recipient";

  const { data: msgs, isLoading, error } = useQuery({
    queryKey: ["chat", id, side],
    queryFn: () => api<ChatMessage[]>(`/groups/${id}/chat/${side}`),
    refetchInterval: 15_000, // запасной вариант, если WebSocket недоступен
  });
  const { data: recipient } = useQuery({
    queryKey: ["recipient", id],
    queryFn: () => api<Recipient>(`/groups/${id}/recipient`),
    enabled: iAmSanta,
  });
  const send = useMutation({
    mutationFn: (t: string) => api<ChatMessage>(`/groups/${id}/chat/${side}`, { body: { text: t } }),
    onSuccess: (m) => {
      qc.setQueryData<ChatMessage[]>(["chat", id, side], (old = []) => (old.some((x) => x.id === m.id) ? old : [...old, m]));
      setText("");
    },
  });

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
    qc.invalidateQueries({ queryKey: ["group", id] }); // сбросить счётчик непрочитанных
  }, [msgs?.length, id, qc]);

  const submit = (t: string) => t.trim() && !send.isPending && send.mutate(t.trim());

  return (
    <Layout>
      <BackLink to={`/groups/${id}`}>К группе</BackLink>
      <div className="glass flex h-[calc(100dvh-170px)] min-h-[420px] flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center gap-3 border-b border-white/10 p-4">
          {iAmSanta && recipient ? <Avatar user={recipient.user} size={42} /> : <span className="grid size-[42px] place-items-center rounded-full bg-berry/20 text-2xl">🎅</span>}
          <div>
            <div className="font-bold">{iAmSanta ? recipient?.user.name ?? "Получатель" : "Ваш Тайный Санта"}</div>
            <div className="text-xs text-mist">
              {iAmSanta ? "🕶️ Вы пишете анонимно — получатель видит вас как «Тайный Санта»" : "Кто это — узнаете в день вручения (если Санта захочет)"}
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {isLoading && <Spinner />}
          <ErrorBox error={error} />
          {msgs?.length === 0 && (
            <div className="py-10 text-center text-sm text-mist">
              <div className="text-4xl">{iAmSanta ? "🤫" : "📭"}</div>
              <p className="mt-2">
                {iAmSanta ? "Спросите что-нибудь, чтобы точно угадать с подарком" : "Санта пока не писал. Можете написать первым!"}
              </p>
            </div>
          )}
          {msgs?.map((m) => (
            <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 ${
                  m.mine ? "rounded-br-md bg-berry text-white" : "rounded-bl-md bg-white/10"
                }`}
              >
                {m.text}
                <div className={`mt-0.5 text-right text-[10px] ${m.mine ? "text-white/70" : "text-mist"}`}>
                  {new Date(m.createdAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottom} />
        </div>

        {iAmSanta && msgs?.length === 0 && (
          <div className="flex gap-2 overflow-x-auto px-4 pb-2">
            {QUICK_FOR_SANTA.map((q) => (
              <button key={q} onClick={() => submit(q)} className="shrink-0 rounded-full bg-white/8 px-3 py-1.5 text-sm hover:bg-white/14 cursor-pointer">
                {q}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex gap-2 border-t border-white/10 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
        >
          <input
            className="input"
            placeholder="Сообщение…"
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            className="grid size-12 shrink-0 place-items-center rounded-2xl bg-berry text-xl font-bold hover:bg-berry-dark disabled:opacity-50 cursor-pointer"
            disabled={!text.trim() || send.isPending}
            aria-label="Отправить"
          >
            ↑
          </button>
        </form>
      </div>
    </Layout>
  );
}
