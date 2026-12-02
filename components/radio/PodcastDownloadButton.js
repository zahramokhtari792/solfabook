import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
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

const PodcastDownloadButton = ({ podcast, onDownloaded }) => {
    const { t } = useTranslation();
    const token = useSelector(state => state?.auth?.token);
    const { colors } = useAppTheme();
    const { ready, valid } = useOfflineSubscription();
    const online = useInternetStatus();
    const { showModal: showLoginModal } = useLoginModal();
    const styles = useMemo(() => makeStyles(colors), [colors]);
    const [downloaded, setDownloaded] = useState(null);
    const [downloading, setDownloading] = useState(false);
    const [progress, setProgress] = useState(0);
    const canceledRef = useRef(false);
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
        if (downloading) {
            canceledRef.current = true;
            await cancelPodcastDownload(podcast?.id);
            return;
        }
        if (!token) {
            showLoginModal();
            return;
        }
        if (!ready) return;
        if (!online) {
            Alert.alert(
                t('Internet connection required'),
                t('Connect to the internet to download podcasts.'),
            );
            return;
        }
        if (!valid) {
            Alert.alert(
                t('Offline subscription required'),
                t('A valid offline subscription is required to download podcasts.'),
            );
            return;
        }
        if (!podcast?.audio_url || downloaded) return;

        canceledRef.current = false;
        setDownloading(true);
        setProgress(0);
        try {
            const record = await downloadPodcast(podcast, {
                onProgress: value => {
                    if (mountedRef.current) setProgress(Number(value?.progress) || 0);
                },
            });
            if (mountedRef.current) {
                setDownloaded(record);
                onDownloaded?.(record);
            }
        } catch (error) {
            const wasCanceled = canceledRef.current || /cancel/i.test(String(error?.message || ''));
            if (!wasCanceled) {
                Alert.alert(
                    t('Download failed'),
                    error?.message || t('Could not download podcast. Please try again.'),
                );
            }
        } finally {
            if (mountedRef.current) setDownloading(false);
            canceledRef.current = false;
        }
    }, [
        downloading, podcast, token, showLoginModal, ready, valid, online,
        t, downloaded, onDownloaded,
    ]);

    if (!podcast?.audio_url) return null;

    const label = downloading
        ? `${t('Downloading')} ${Math.round(progress * 100)}%`
        : downloaded
            ? t('Downloaded')
            : t('Download');

    return (
        <View style={styles.container}>
            <TouchableOpacity
                activeOpacity={0.78}
                disabled={!ready || !!downloaded}
                onPress={handlePress}
                style={[styles.button, downloaded && styles.completed]}
                accessibilityRole="button"
                accessibilityLabel={downloading ? t('Cancel download') : label}
            >
                {downloading ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                    <Ionicons
                        name={downloaded ? 'checkmark-circle' : 'download-outline'}
                        size={18}
                        color={downloaded ? (colors.success || colors.primary) : colors.primary}
                    />
                )}
                <Text style={styles.label}>
                    {downloading ? `${label} · ${t('Cancel download')}` : label}
                </Text>
            </TouchableOpacity>
            {downloading ? (
                <View style={styles.track}>
                    <View style={[styles.progress, { width: `${Math.max(0, Math.min(progress, 1)) * 100}%` }]} />
                </View>
            ) : null}
        </View>
    );
};

export default PodcastDownloadButton;

const makeStyles = colors => StyleSheet.create({
    container: {
        alignSelf: 'center',
        minWidth: 132,
        marginTop: 8,
        marginBottom: 4,
    },
    button: {
        minHeight: 38,
        paddingHorizontal: 14,
        borderRadius: 20,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        backgroundColor: colors.optionSurface,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
    },
    completed: {
        borderColor: colors.primary,
    },
    label: {
        color: colors.text,
        fontFamily: 'VazirThin',
        fontSize: 12,
    },
    track: {
        height: 3,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: colors.border,
        marginTop: 5,
    },
    progress: {
        height: '100%',
        backgroundColor: colors.primary,
    },
});
