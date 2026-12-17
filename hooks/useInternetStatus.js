import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export function useInternetStatus() {
  const [isOnline, setIsOnline] = useState(null);

  useEffect(() => {
    let active = true;
    let receivedNetworkEvent = false;

    const applyNetworkState = state => {
      if (!active) return;

      if (state?.isConnected == null) {
        setIsOnline(null);
        return;
      }

      setIsOnline(
        state.isConnected === true &&
        state.isInternetReachable !== false
      );
    };

    // Subscribe first so a newer connectivity event cannot be overwritten
    // by the initial fetch resolving afterwards.
    const unsubscribe = NetInfo.addEventListener(state => {
      if (state?.isConnected != null) {
        receivedNetworkEvent = true;
      }
      applyNetworkState(state);
    });

    NetInfo.fetch()
      .then(state => {
        if (active && !receivedNetworkEvent) {
          applyNetworkState(state);
        }
      })
      .catch(() => {
        if (active && !receivedNetworkEvent) {
          setIsOnline(false);
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return isOnline;
}
