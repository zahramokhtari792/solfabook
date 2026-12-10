import React, { useCallback, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles } from '../../styles/NewStyles';
import PodcastItem from '../../components/radio/PodcastItem';
import { getAllPodcasts } from '../../services/radioApi';
import Loader from '../../components/Loader';

const AllPodcasts = ({ navigation }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const styles = makeStyles(colors);

    const mountedRef = useRef(false);
    const requestControllerRef = useRef(null);
    const appendControllerRef = useRef(null);
    const nextUrlRef = useRef(null);
    const loadingMoreRef = useRef(false);

    const [podcasts, setPodcasts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');

    const loadPodcasts = useCallback(async ({ refresh = false, append = false } = {}) => {
        if (append) {
            if (loadingMoreRef.current || !nextUrlRef.current) return;
            loadingMoreRef.current = true;
            appendControllerRef.current?.abort();
            appendControllerRef.current = new AbortController();
            setLoadingMore(true);
        } else {
            requestControllerRef.current?.abort();
            appendControllerRef.current?.abort();
            requestControllerRef.current = new AbortController();
            if (refresh) setRefreshing(true);
            else setLoading(true);
        }

        setError('');

        try {
            const result = await getAllPodcasts({
                nextUrl: append ? nextUrlRef.current : null,
                signal: append
                    ? appendControllerRef.current.signal
                    : requestControllerRef.current.signal,
            });

            if (!mountedRef.current) return;

            setPodcasts(current => {
                if (!append) return result.podcasts;

                const byId = new Map(current.map(item => [String(item.id), item]));
                result.podcasts.forEach(item => byId.set(String(item.id), item));
                return Array.from(byId.values());
            });
            nextUrlRef.current = result.nextUrl;
        } catch (requestError) {
            const cancelled = requestError?.code === 'ERR_CANCELED'
                || requestError?.name === 'CanceledError';

            if (!cancelled && mountedRef.current) {
                setError(requestError?.response?.data?.message || requestError?.message || 'دریافت پادکست‌ها با خطا مواجه شد.');
            }
        } finally {
            if (mountedRef.current) {
                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
            }
            if (append) loadingMoreRef.current = false;
        }
    }, [t]);

    useFocusEffect(useCallback(() => {
        mountedRef.current = true;
        loadPodcasts();

        return () => {
            mountedRef.current = false;
            requestControllerRef.current?.abort();
            appendControllerRef.current?.abort();
            loadingMoreRef.current = false;
        };
    }, [loadPodcasts]));

    const refresh = useCallback(() => {
        nextUrlRef.current = null;
        loadPodcasts({ refresh: true });
    }, [loadPodcasts]);

    const loadMore = useCallback(() => {
        if (nextUrlRef.current && !loadingMoreRef.current) {
            loadPodcasts({ append: true });
        }
    }, [loadPodcasts]);

    const openPodcast = useCallback(podcast => {
        navigation.navigate('PodcastDetails', {
            podcastId: podcast?.id,
            podcast,
            autoPlayRequestId: Date.now(),
        });
    }, [navigation]);

    const renderItem = useCallback(({ item }) => (
        <PodcastItem podcast={item} onPress={openPodcast} />
    ), [openPodcast]);

    const renderFooter = useCallback(() => loadingMore ? (
        <View style={styles.footer}>
            <ActivityIndicator size="small" color={colors.primary} />
        </View>
    ) : null, [colors.primary, loadingMore, styles.footer]);

    if (loading && podcasts.length === 0) return <Loader />;

    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>
            <FlatList
                data={podcasts}
                renderItem={renderItem}
                keyExtractor={item => String(item?.id)}
                ItemSeparatorComponent={() => <View style={styles.itemDivider} />}
                ListFooterComponent={renderFooter}
                ListEmptyComponent={(
                    <View style={styles.emptyState}>
                        {error ? (
                            <Text style={[NewStyles.text3, styles.emptyText]}>{error}</Text>
                        ) : (
                            <>
                                <Ionicons name="headset-outline" size={34} color={colors.textMuted} />
                                <Text style={[NewStyles.text3, styles.emptyText]}>{t('No podcasts available')}</Text>
                            </>
                        )}
                        {error ? (
                            <TouchableOpacity onPress={refresh} style={styles.retryButton}>
                                <Text style={[NewStyles.text4, { color: colors.onPrimary }]}>{t('Retry')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                )}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                refreshControl={(
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={refresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                )}
                onEndReached={loadMore}
                onEndReachedThreshold={0.4}
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={7}
            />
        </SafeAreaView>
    );
};

export default AllPodcasts;

const makeStyles = colors => StyleSheet.create({
    listContent: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 110,
        flexGrow: 1,
    },
    itemDivider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
        marginLeft: 100,
    },
    footer: {
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyState: {
        flex: 1,
        minHeight: 190,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        paddingHorizontal: 24,
    },
    emptyText: {
        textAlign: 'center',
        lineHeight: 24,
    },
    retryButton: {
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: colors.primary,
    },
});
