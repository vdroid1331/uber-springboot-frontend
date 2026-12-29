import type { ChatSender } from '@ride/api';
import { formatDateTime } from '@ride/ui';
import { useEffect, useRef, type ReactNode } from 'react';

type Message = { id: number; sender: ChatSender; body: string; createdAt: string };

/**
 * A chat, with the own messages on the right. All of it is shown as plain text: nothing anyone writes becomes a link or a picture.
 *
 * @param name what to call a sender
 * @param children what comes after the last message, such as an unfinished answer
 */
export function Messages<T extends Message>({ messages, mine, name, children }: { messages: T[]; mine: ChatSender; name: (message: T) => string; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // Follows new messages, but only if the last ones are on screen already
  const atEnd = useRef(true);
  useEffect(() => {
    if (box.current && atEnd.current) box.current.scrollTop = box.current.scrollHeight;
  });
  return (
    <div ref={box} className="max-h-[55dvh] min-h-40 space-y-3 overflow-y-auto"
      onScroll={({ currentTarget: b }) => { atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60; }}>
      <ol role="log" aria-label="Messages" className="space-y-3">
        {messages.map((message) => message.sender === 'SYSTEM' ? (
          <li key={message.id} className="mx-auto max-w-md rounded-lg bg-warn-soft px-4 py-2 text-center text-sm">{message.body}</li>
        ) : (
          <li key={message.id} className={`flex flex-col ${message.sender === mine ? 'items-end' : 'items-start'}`}>
            <span className="mb-0.5 text-xs text-muted">{name(message)}, {formatDateTime(message.createdAt)}</span>
            <Bubble own={message.sender === mine}>{message.body}</Bubble>
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}

export const Bubble = ({ own = false, children }: { own?: boolean; children: ReactNode }) => (
  <p className={`w-fit max-w-[85%] rounded-xl px-4 py-2 break-words whitespace-pre-wrap ${own ? 'bg-accent text-on-accent' : 'bg-accent-soft'}`}>{children}</p>
);
