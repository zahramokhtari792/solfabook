import React, { useCallback, useEffect, useRef, useState } from 'react';
import OfflineDownloadControl from '../OfflineDownloadControl';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useAppTheme } from '../../context/ThemeProvider';
import { useLoginModal } from '../../context/LoginProvider';
import { useOfflineSubscription } from '../OfflineSubscriptionProvider';
import { useInternetStatus } from '../../hooks/useInternetStatus';
import {
    cancelPodcastDownload,
    downloadPodcast,
    getDownloadedPodcast,
    subscribePodcastDownloads,
} from '../../services/podcastDownloads';

const PodcastDownloadButton = ({ podcast, onDownloaded, buttonStyle }) => {
    const navigation = useNavigation();
    const { t } = useTranslation();
    const token = useSelector(state => state?.auth?.token);
    const { colors } = useAppTheme();
    const { ready, valid } = useOfflineSubscription();
    const online = useInternetStatus();
    const { showModal: showLoginModal } = useLoginModal();
    const [downloaded, setDownloaded] = useState(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        let active = true;
        const refresh = async () => {
            if (!ready || !valid || !podcast?.id) {
                if (active) setDownloaded(null);
                return;
            }
            try {
                const record = await getDownloadedPodcast(podcast.id);
                if (active) setDownloaded(record);
            } catch {
                if (active) setDownloaded(null);
            }
        };
        refresh();
        const unsubscribe = subscribePodcastDownloads(refresh);
        return () => {
            active = false;
            unsubscribe();
        };
    }, [podcast?.id, ready, valid]);

    const handlePress = useCallback(async () => {
        if (!token) { showLoginModal(); return; }
        if (!ready) return;
        if (!valid) { navigation.navigate('Subscription'); return; }
        if (!online || !podcast?.audio_url || downloaded) return;
        try {
            const record = await downloadPodcast(podcast);
            if (mountedRef.current) {
                setDownloaded(record);
                onDownloaded?.(record);
            }
        } catch {}
    }, [podcast, token, showLoginModal, ready, valid, online, downloaded, onDownloaded, navigation]);

    if (!podcast?.audio_url) return null;
    return (
        <OfflineDownloadControl
            downloadKey={`podcast:${podcast.id}`}
            downloaded={!!downloaded}
            disabled={!ready || (!online && !!token && valid)}
            onPress={handlePress}
            onCancel={() => cancelPodcastDownload(podcast.id)}
            color={colors.primary}
            size={22}
            style={buttonStyle}
        />
    );
};

export default PodcastDownloadButton;
