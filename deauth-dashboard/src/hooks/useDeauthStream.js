import { useState, useEffect, useRef, useCallback } from 'react';

const WS_URL = 'ws://localhost:8000/ws';
const REST_URL = 'http://localhost:8000/api/recent';
const MAX_EVENTS = 200;
const RECONNECT_DELAY = 3000;

export function useDeauthStream() {
  const [events, setEvents] = useState([]);
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState('connecting');
  const wsRef = useRef(null);
  const retryRef = useRef(null);

  const addEvent = useCallback((ev) => {
    setEvents(prev => [
      { ...ev, _id: crypto.randomUUID(), _ts: Date.now() },
      ...prev.slice(0, MAX_EVENTS - 1),
    ]);
  }, []);

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = async () => {
        setConnected(true);
        setMode('live');
        try {
          const res = await fetch(REST_URL);
          const data = await res.json();
          setEvents(
            data.slice(-50).reverse().map(ev => ({
              ...ev,
              _id: crypto.randomUUID(),
              _ts: Date.now(),
            }))
          );
        } catch {
          /* bridge not ready yet, events will stream in */
        }
      };

      ws.onmessage = (e) => {
        try {
          addEvent(JSON.parse(e.data));
        } catch {
          /* malformed frame */
        }
      };

      ws.onclose = () => {
        setConnected(false);
        setMode('sim');
        retryRef.current = setTimeout(connect, RECONNECT_DELAY);
      };

      ws.onerror = () => ws.close();
    } catch {
      setMode('sim');
      retryRef.current = setTimeout(connect, RECONNECT_DELAY);
    }
  }, [addEvent]);

  useEffect(() => {
    connect();
    return () => {
      wsRef.current?.close();
      clearTimeout(retryRef.current);
    };
  }, [connect]);

  return { events, connected, mode, addEvent };
}
