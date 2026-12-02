import React, { useCallback, useState } from 'react';
import {
    Alert,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useOfflineSubscription } from '../../components/OfflineSubscriptionProvider';
import PodcastItem from '../../components/radio/PodcastItem';
import { useGlobalAudio } from '../../providers/GlobalAudioProvider';
import Loader from '../../components/Loader';
import {
    deleteDownloadedPodcast,
    getDownloadedPodcasts,
    subscribePodcastDownloads,
} from '../../services/podcastDownloads';

const DownloadedPodcasts = ({ navigation }) => {
    const { t } = useTranslation();
    const { colors } = useAppTheme();
    const { ready, valid } = useOfflineSubscription();
    const { currentPodcast, currentMedia, stopPlayback } = useGlobalAudio();
    const styles = makeStyles(colors);
    const [podcasts, setPodcasts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');

    const loadPodcasts = useCallback(async (isRefresh = false) => {
        if (!ready) return;
        if (!valid) {
            setPodcasts([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError('');
        try {
            setPodcasts(await getDownloadedPodcasts());
        } catch (requestError) {
            setError(requestError?.message || t('Could not load downloaded podcasts.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [ready, valid, t]);

    useFocusEffect(useCallback(() => {
        loadPodcasts();
        const unsubscribe = subscribePodcastDownloads(() => loadPodcasts(true));
        return unsubscribe;
    }, [loadPodcasts]));

    const confirmDelete = useCallback(podcast => {
        Alert.alert(
            t('Delete downloaded podcast?'),
            t('Are you sure you want to delete this downloaded podcast?'),
            [
                { text: t('Cancel'), style: 'cancel' },
                {
                    text: t('Delete'),
                    style: 'destructive',
                    onPress: async () => {
                        if (currentMedia?.isOffline && String(currentPodcast?.id) === String(podcast.id)) {
                            stopPlayback();
                        }
                        await deleteDownloadedPodcast(podcast.id);
                        await loadPodcasts(true);
                    },
                },
            ],
        );
    }, [currentPodcast?.id, loadPodcasts, stopPlayback, t]);

    if (!ready) return <Loader />;

    if (!valid) {
        return (
            <View style={[styles.center, styles.container]}>
                <Ionicons name="lock-closed-outline" size={34} color={colors.textMuted} />
                <Text style={styles.message}>
                    {t('A valid offline subscription is required to download podcasts.')}
                </Text>
            </View>
        );
    }

    if (loading && !refreshing) return <Loader />;

    return (
        <View style={styles.container}>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <FlatList
                data={podcasts}
                keyExtractor={item => String(item.id)}
                contentContainerStyle={podcasts.length ? styles.list : styles.emptyList}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadPodcasts(true)}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
                ListEmptyComponent={
                    <View style={styles.center}>
                        <Ionicons name="cloud-download-outline" size={38} color={colors.textMuted} />
                        <Text style={styles.message}>{t('No downloaded podcasts yet.')}</Text>
                        <Text style={styles.hint}>{t('Download podcasts to listen offline.')}</Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <View style={styles.row}>
                        <View style={styles.item}>
                            <PodcastItem
                                podcast={item}
                                onPress={() => navigation.navigate('PodcastDetails', {
                                    podcastId: item.id,
                                    podcast: item,
                                })}
                            />
                        </View>
                        <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => confirmDelete(item)}
                            style={styles.deleteButton}
                            accessibilityRole="button"
                            accessibilityLabel={t('Delete downloaded podcast?')}
                        >
                            <Ionicons name="trash-outline" size={19} color={colors.textMuted} />
                        </TouchableOpacity>
                    </View>
                )}
            />
        </View>
    );
};

export default DownloadedPodcasts;

const makeStyles = colors => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    list: {
        paddingHorizontal: 16,
        paddingBottom: 130,
    },
    emptyList: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 24,
    },
    message: {
        color: colors.text,
        fontFamily: 'VazirThin',
        fontSize: 13,
        textAlign: 'center',
        lineHeight: 24,
    },
    hint: {
        color: colors.textMuted,
        fontFamily: 'VazirThin',
        fontSize: 11,
        textAlign: 'center',
    },
    error: {
        color: colors.error || '#b42318',
        fontFamily: 'VazirThin',
        fontSize: 12,
        paddingHorizontal: 16,
        paddingTop: 10,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    item: {
        flex: 1,
        minWidth: 0,
    },
    deleteButton: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 19,
    },
});
