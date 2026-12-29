import { api, type SupportChat } from '@ride/api';
import { useTopic } from '@ride/realtime';
import { Button, Card, ErrorNotice, Load, Notice, Spinner, Title } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Bubble, Messages } from './Messages';

const CHAT = ['support-chat'];
const NAMES = { USER: 'You', ASSISTANT: 'Assistant (AI)', STAFF: 'Support team', SYSTEM: '' };
const LONGEST = 1000;

/** The same for riders and drivers. The server decides which articles and rides belong to them. */
export function HelpPage() {
  const articles = useQuery({ queryKey: ['help-articles'], queryFn: api.support.articles });
  return (
    <>
      <Title>Help</Title>
      <Notice kind="warn">Are you in danger? Call <a href="tel:112" className="font-semibold underline">112</a> now.</Notice>
      <Chat />
      <Card title="Common questions">
        <Load query={articles}>{(all) => all.map(({ title, body }) => (
          <details key={title} className="border-t border-line py-3 first-of-type:border-0">
            <summary className="font-medium">{title}</summary>
            <p className="mt-2 whitespace-pre-wrap">{body}</p>
          </details>
        ))}</Load>
      </Card>
    </>
  );
}

function Chat() {
  const queries = useQueryClient();
  // Live messages can get lost while the connection is away
  const chat = useQuery({ queryKey: CHAT, queryFn: api.support.chat, refetchInterval: (query) => (query.state.data?.answering ? 5000 : false) });
  const [draft, setDraft] = useState<string | null>(null);

  useTopic('support-chat', (event) => {
    const now = queries.getQueryData<SupportChat>(CHAT);
    if (now?.conversationId && now.conversationId !== event.conversationId) return; // the chat of the other app
    if (event.messageId === null) {
      setDraft(event.body);
      return;
    }
    setDraft(null);
    // Shows it at once. Loading again then brings tickets and anything that was missed.
    const message = { id: event.messageId, sender: event.sender, body: event.body, createdAt: event.at };
    queries.setQueryData<SupportChat>(CHAT, (old) => old && {
      ...old,
      conversationId: event.conversationId,
      status: event.status,
      answering: old.answering && event.sender === 'USER',
      messages: old.messages.some((m) => m.id === message.id) ? old.messages : [...old.messages, message],
    });
    void queries.invalidateQueries({ queryKey: CHAT });
  });

  return <Load query={chat}>{(c) => <OpenChat chat={c} draft={c.answering ? draft : null} />}</Load>;
}

function OpenChat({ chat, draft }: { chat: SupportChat; draft: string | null }) {
  const queries = useQueryClient();
  const reload = () => queries.invalidateQueries({ queryKey: CHAT });
  const askStaff = useMutation({ mutationFn: api.support.talkToAPerson, onSuccess: reload });
  const byAssistant = chat.assistant && chat.status === 'ASSISTANT';
  return (
    <Card title="Chat with us">
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {chat.assistant
            ? 'An AI assistant answers first and can be wrong. Google’s AI reads what you write to it, and people there may too, so leave out names, phone numbers, addresses and document numbers.'
            : 'Our team answers here.'}
        </p>
        {chat.messages.length > 0 && (
          <Messages messages={chat.messages} mine="USER" name={(m) => NAMES[m.sender]}>
            {chat.answering && (draft ? <Bubble>{draft}</Bubble> : <p role="status" className="flex items-center gap-3 text-muted"><Spinner /> Looking into it</p>)}
          </Messages>
        )}
        <Write chat={chat} onSent={reload} />
        {byAssistant && <Button kind="secondary" busy={askStaff.isPending} onClick={() => askStaff.mutate()}>Talk to a person</Button>}
        <ErrorNotice error={askStaff.error} />
        {chat.tickets.length > 0 && (
          <div>
            <h3 className="font-medium">Open requests</h3>
            <ul className="list-disc pl-5">
              {chat.tickets.map((t) => <li key={t.id} className="break-words">{t.bookingId && `Ride ${t.bookingId}: `}{t.summary}{t.status === 'TAKEN' && ' (someone is working on it)'}</li>)}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

function Write({ chat, onSent }: { chat: SupportChat; onSent: () => Promise<void> }) {
  const [params] = useSearchParams();
  const ride = params.get('ride');
  const [text, setText] = useState(ride && /^\d+$/.test(ride) ? `About ride ${ride}: ` : '');
  const send = useMutation({
    mutationFn: api.support.send,
    onSuccess: async () => {
      setText('');
      await onSent();
    },
  });
  const submit = () => {
    if (text.trim() && !send.isPending) send.mutate(text.trim());
  };
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label className="block">
        <span className="mb-1 block font-medium">Your message</span>
        <textarea rows={2} maxLength={LONGEST} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-line bg-card p-3"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }} />
      </label>
      <ErrorNotice error={send.error} />
      <Button type="submit" busy={send.isPending} disabled={!text.trim() || (chat.answering && chat.status === 'ASSISTANT')}>Send</Button>
    </form>
  );
}
