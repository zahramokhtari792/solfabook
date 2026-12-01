import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import { uri } from './URL';

/**
 * Tracks foreground viewing time for subscription-only content.
 * The server decides whether a file is subscription-only and whether the
 * current user has an active subscription; ordinary files are ignored.
 */
export function useSubscriptionContentView(fileId, token) {
  const sessionIdRef = useRef(null);
  const clientKeyRef = useRef(null);
  const focusedRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const generationRef = useRef(0);

  const finish = useCallback(async () => {
    const sessionId = sessionIdRef.current;
    sessionIdRef.current = null;
    clientKeyRef.current = null;
    if (!sessionId || !token) return;
    try {
      await axios.post(
        `${uri}/subscription-content-views/finish`,
        { session_id: sessionId },
        { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, timeout: 5000 }
      );
    } catch {
      // A missed finish is bounded by the server's next heartbeat cap.
    }
  }, [token]);

  const start = useCallback(async (generation) => {
    if (!fileId || !token || !focusedRef.current || appStateRef.current !== 'active') return;
    if (sessionIdRef.current) return;

    const clientKey = `sv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    clientKeyRef.current = clientKey;
    try {
      const response = await axios.post(
        `${uri}/subscription-content-views/start`,
        { file_id: Number(fileId), client_session_key: clientKey },
        { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, timeout: 8000 }
      );
      if (generation !== generationRef.current || !focusedRef.current || appStateRef.current !== 'active') {
        const sessionId = response?.data?.data?.session_id;
        if (sessionId) {
          await axios.post(
            `${uri}/subscription-content-views/finish`,
            { session_id: sessionId },
            { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, timeout: 5000 }
          ).catch(() => {});
        }
        return;
      }
      if (response?.data?.data?.tracking && response?.data?.data?.session_id) {
        sessionIdRef.current = response.data.data.session_id;
      } else {
        clientKeyRef.current = null;
      }
    } catch {
      clientKeyRef.current = null;
      // Do not block opening content when reporting is temporarily unavailable.
    }
  }, [fileId, token]);

  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    const generation = ++generationRef.current;
    start(generation);
    return () => {
      focusedRef.current = false;
      generationRef.current += 1;
      finish();
    };
  }, [start, finish]));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;
      if (previousState === 'active' && nextState !== 'active') {
        generationRef.current += 1;
        finish();
      } else if (previousState !== 'active' && nextState === 'active' && focusedRef.current) {
        start(++generationRef.current);
      }
    });
    return () => {
      subscription.remove();
      finish();
    };
  }, [finish, start]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!sessionIdRef.current || !token || !focusedRef.current || appStateRef.current !== 'active') return;
      axios.post(
        `${uri}/subscription-content-views/heartbeat`,
        { session_id: sessionIdRef.current },
        { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, timeout: 5000 }
      ).then(response => {
        if (response?.data?.data?.ended) {
          sessionIdRef.current = null;
          clientKeyRef.current = null;
        }
      }).catch(() => {});
    }, 15000);
    return () => clearInterval(timer);
  }, [token]);
}

export default useSubscriptionContentView;
