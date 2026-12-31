import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Alert, AppState, Text, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { fetchUser } from '../slices/userSlice';
import { useInternetStatus } from '../hooks/useInternetStatus';
import { useAppTheme } from '../context/ThemeProvider';
import Loader from './Loader';
import { queryClient } from '../lib/queryClient';
import {
  resolveDownloadAccess, OFFLINE_QUERY_KEYS, isOfflineSubscriptionValid, purgeOfflineMedia,
  readOfflineSubscription, subscribeOfflineSubscription, ownsPaidFile, ownsPaidMedia,
  libraryCacheDirectory, filterOfflineQueryData,
} from '../services/offlineSubscription';
import { cancelAllOfflineDownloadJobs } from '../services/offlineDownloadJobs';

const OfflineSubscriptionContext = createContext({ ready: false, valid: false });

export default function OfflineSubscriptionProvider({ children }) {
  const token = useSelector(state => state.auth?.token);
  const dispatch = useDispatch();
  const online = useInternetStatus();
  const [resume, setResume] = useState(0);
  const [license, setLicense] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [prepared, setPrepared] = useState(null);
  const valid = isOfflineSubscriptionValid(license, token, now);
  const signature = JSON.stringify([token, license?.expiresAt, valid, license?.accountId, license?.paidFiles]);

  useEffect(() => {
    let live = true;
    const unsubscribe = subscribeOfflineSubscription(value => {
      if (live) { setLicense(value); setNow(Date.now()); }
    });
    readOfflineSubscription().then(value => {
      if (live) { setLicense(value); setLoaded(true); setNow(Date.now()); }
    });
    return () => { live = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    if (loaded && token && online) dispatch(fetchUser(token));
  }, [loaded, token, online, resume, dispatch]);

  useEffect(() => {
    if (!loaded || !token) return;
    let live = true;
    const prepare = async () => {
      // An upgrade without a saved licence needs one online verification.
      // Keep existing downloads until that check, but deny offline playback.
      if (!valid && license?.token === token && license.paidFiles !== undefined) {
        await cancelAllOfflineDownloadJobs(true);
        const predicate = query => OFFLINE_QUERY_KEYS.has(query.queryKey[0]);
        await queryClient.cancelQueries({ predicate });
        for (const query of queryClient.getQueryCache().findAll({ predicate })) {
          const filtered = filterOfflineQueryData(query.queryKey, query.state.data, license, token, false);
          if (filtered === undefined) queryClient.removeQueries({ queryKey: query.queryKey, exact: true });
          else queryClient.setQueryData(query.queryKey, filtered);
        }
        await purgeOfflineMedia();
      }
      if (live) setPrepared(signature);
    };
    // Keep readers closed if deleting expired files fails; retry on resume.
    prepare().catch(() => {});
    return () => { live = false; };
  }, [loaded, token, valid, signature, resume]);

  useEffect(() => {
    let timeout;
    const check = () => {
      clearTimeout(timeout);
      const current = Date.now();
      setNow(current);
      if (license?.expiresAt > current) {
        // Long subscriptions exceed the native timer limit; always recheck.
        timeout = setTimeout(check, Math.min(license.expiresAt - current + 1, 2147483647));
      }
    };
    check();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') { check(); setResume(value => value + 1); }
    });
    return () => { clearTimeout(timeout); listener.remove(); };
  }, [license]);

  const filterData = useCallback((key, data) => filterOfflineQueryData(key, data, license, token, valid), [license, token, valid]);
  return (
    <OfflineSubscriptionContext.Provider value={{
      ready: !token || (loaded && prepared === signature && (license?.token === token || !online)), valid,
      hasPaidFiles: !!token && license?.token === token && Object.keys(license?.paidFiles ?? {}).some(id => ownsPaidFile(license, token, id)),
      ownsFile: fileId => ownsPaidFile(license, token, fileId),
      ownsMedia: (fileId, mediaId) => ownsPaidMedia(license, token, fileId, mediaId),
      cacheDirectory: (fileId, mediaId, type) => libraryCacheDirectory(license, token, fileId, mediaId, type),
      requestDownload: async (path, onSubscribe) => {
        const result = await resolveDownloadAccess(license, token, path, () => dispatch(fetchUser(token)).unwrap());
        if (result === 'allowed') return true;
        if (result === 'subscribe') onSubscribe();
        else Alert.alert('دانلود آفلاین', result === 'missingLicense'
          ? 'اشتراک شما فعال است، اما مجوز دانلود دریافت نشد. لطفاً دوباره تلاش کنید.'
          : 'بررسی مجوز دانلود ممکن نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.');
        return false;
      },
      filterData,
    }}>
      {children}
    </OfflineSubscriptionContext.Provider>
  );
}

export function withOfflineSubscription(Screen, { library = false, paidContent = false } = {}) {
  return function OfflineSubscriptionScreen(props) {
    const { ready, valid, hasPaidFiles, ownsFile } = useContext(OfflineSubscriptionContext);
    const online = useInternetStatus();
    const { colors } = useAppTheme();
    const fileId = props.route?.params?.id ?? props.route?.params?.file?.id;
    const paidAccess = (library && hasPaidFiles) || (paidContent && ownsFile?.(fileId));
    // Expiring the subscription must not unmount an independently owned reader.
    if (!ready && !paidAccess) return <Loader />;
    if (!online && !valid && !paidAccess) {
      return (
        <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: colors.text, textAlign: 'center', fontFamily: 'VazirThin', lineHeight: 26 }}>
            برای استفاده آفلاین، اشتراک معتبر لازم است. برای دریافت وضعیت اشتراک یا تمدید آن به اینترنت متصل شوید.
          </Text>
        </View>
      );
    }
    return <Screen {...props} />;
  };
}


export function useOfflineSubscription() {
  return useContext(OfflineSubscriptionContext);
}
