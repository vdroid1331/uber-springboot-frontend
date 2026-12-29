import { api, appPath, type DriverLocationMessage, type GeoPoint, type PaymentStatusMessage, type RideChatMessage, type RideOfferMessage, type RideStatusMessage, type SupportChatMessage } from '@ride/api';
import { Client, ReconnectionTimeMode } from '@stomp/stompjs';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react';

type Topics = {
  'ride-status': RideStatusMessage;
  'ride-offers': RideOfferMessage;
  'ride-chat': RideChatMessage;
  'driver-location': DriverLocationMessage;
  'payment-status': PaymentStatusMessage;
  'support-chat': SupportChatMessage;
};
type Outgoing = { position: GeoPoint; rideResponse: { bookingId: number; response: boolean } };
type Handler = (message: never) => void;

type Realtime = {
  connected: boolean;
  /** Returns false if there is no connection. Nothing is sent later. */
  send: <K extends keyof Outgoing>(destination: K, body: Outgoing[K]) => boolean;
  listen: (topic: keyof Topics, handler: Handler) => () => void;
};

const RealtimeContext = createContext<Realtime | null>(null);

/**
 * One connection for the whole app. After each new connection everything on screen is loaded again,
 * because messages sent in the meantime are not repeated.
 */
export function RealtimeProvider({ topics, children }: { topics: (keyof Topics)[]; children: ReactNode }) {
  const queries = useQueryClient();
  const [connected, setConnected] = useState(false);
  const wanted = topics.join();

  const connection = useMemo(() => {
    const handlers = new Map<string, Set<Handler>>();
    let attempts = 0;
    const client = new Client({
      brokerURL: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${appPath()}/ws`,
      reconnectDelay: 1000,
      maxReconnectDelay: 15_000,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
      heartbeatIncoming: 0,
      heartbeatOutgoing: 0,
      // The server closes the connection when the token expires. This call renews it, or signs out.
      beforeConnect: async () => {
        if (attempts++ > 0) await api.auth.me().catch(() => null);
      },
      onConnect: () => {
        for (const topic of wanted.split(',')) {
          client.subscribe(`/user/queue/${topic}`, (frame) => handlers.get(topic)?.forEach((handle) => handle(JSON.parse(frame.body) as never)));
        }
        setConnected(true);
        if (attempts > 1) void queries.invalidateQueries();
      },
      onWebSocketClose: () => setConnected(false),
    });
    return { client, handlers };
  }, [queries, wanted]);

  useEffect(() => {
    const { client } = connection;
    client.activate();
    // A phone that changes networks may not notice that the old connection is dead
    const reconnect = () => client.forceDisconnect();
    addEventListener('offline', reconnect);
    addEventListener('online', reconnect);
    return () => {
      removeEventListener('offline', reconnect);
      removeEventListener('online', reconnect);
      void client.deactivate();
    };
  }, [connection]);

  const value = useMemo<Realtime>(
    () => ({
      connected,
      send: (destination, body) => {
        if (!connection.client.connected) return false;
        connection.client.publish({ destination: `/app/${destination}`, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
        return true;
      },
      listen: (topic, handler) => {
        const set = connection.handlers.get(topic) ?? new Set();
        connection.handlers.set(topic, set.add(handler));
        return () => set.delete(handler);
      },
    }),
    [connected, connection],
  );
  return <RealtimeContext value={value}>{children}</RealtimeContext>;
}

export function useRealtime(): Realtime {
  const value = use(RealtimeContext);
  if (!value) throw new Error('RealtimeProvider is missing');
  return value;
}

export function useTopic<K extends keyof Topics>(topic: K, handler: (message: Topics[K]) => void) {
  const { listen } = useRealtime();
  const handle = useEffectEvent(handler);
  useEffect(() => listen(topic, (message) => handle(message)), [listen, topic]);
}
