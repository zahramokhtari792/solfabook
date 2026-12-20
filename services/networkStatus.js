import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';

// Share the last known state across screens, including their first render.
// Until NetInfo reports connectivity, keep network queries paused.
onlineManager.setOnline(false);
onlineManager.setEventListener(setOnline => NetInfo.addEventListener(state => {
    setOnline(!!state.isConnected && state.isInternetReachable !== false);
}));

export const subscribeNetworkStatus = listener => onlineManager.subscribe(listener);
export const getNetworkStatus = () => onlineManager.isOnline();
