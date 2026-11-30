import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles } from '../../styles/NewStyles';
import { getPodcastsByCategory } from '../../services/radioApi';
import PodcastItem from '../../components/radio/PodcastItem';
import Loader from '../../components/Loader';
import { resolveDlUrl } from '../../services/URL';

const Podcasts = ({ navigation, route }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);

    const categoryId = route?.params?.categoryId;
    const categoryTitle = route?.params?.categoryTitle || t('Podcasts');
    const categoryImage = resolveDlUrl(route?.params?.image_url);

    const mountedRef = useRef(false);
    const requestControllerRef = useRef(null);
    const loadingMoreRef = useRef(false);
    const nextUrlRef = useRef(null);

    const [podcasts, setPodcasts] = useState([]);
    const [nextUrl, setNextUrl] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');

    const fetchPodcasts = useCallback(async ({ refresh = false, append = false } = {}) => {
        if (!categoryId) {
            setLoading(false);
            setError('شناسه دسته‌بندی مشخص نیست.');
            return;
        }

        if (append) {
            if (loadingMoreRef.current || !nextUrlRef.current) return;
            loadingMoreRef.current = true;
            setLoadingMore(true);
        } else {
            requestControllerRef.current?.abort();
            requestControllerRef.current = new AbortController();
            if (refresh) setRefreshing(true);
            else setLoading(true);
        }

        setError('');

        try {
            const result = await getPodcastsByCategory({
                categoryId,
                nextUrl: append ? nextUrlRef.current : null,
                signal: append ? undefined : requestControllerRef.current.signal,
            });

            if (!mountedRef.current) return;

            setPodcasts(current => {
                if (!append) return result.podcasts;
                const byId = new Map(current.map(item => [String(item.id), item]));
                result.podcasts.forEach(item => byId.set(String(item.id), item));
                return Array.from(byId.values());
            });
            nextUrlRef.current = result.nextUrl;
            setNextUrl(result.nextUrl);
        } catch (requestError) {
            if (requestError?.code !== 'ERR_CANCELED' && requestError?.name !== 'CanceledError' && mountedRef.current) {
                setError(requestError?.response?.data?.message || requestError?.message || 'دریافت پادکست‌ها با خطا مواجه شد.');
            }
        } finally {
            if (mountedRef.current) {
                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
            }
            loadingMoreRef.current = false;
        }
    }, [categoryId]);

    useEffect(() => {
        mountedRef.current = true;
        fetchPodcasts();

        return () => {
            mountedRef.current = false;
            requestControllerRef.current?.abort();
        };
    }, [fetchPodcasts]);

    const refresh = useCallback(() => {
        nextUrlRef.current = null;
        setNextUrl(null);
        fetchPodcasts({ refresh: true });
    }, [fetchPodcasts]);

    const loadMore = useCallback(() => {
        if (nextUrlRef.current && !loadingMoreRef.current) {
            fetchPodcasts({ append: true });
        }
    }, [fetchPodcasts]);

    const openPodcast = useCallback(podcast => {
        navigation.navigate('PodcastDetails', {
            podcastId: podcast?.id,
            podcast,
        });
    }, [navigation]);

    const renderPodcast = useCallback(({ item }) => (
        <PodcastItem podcast={item} onPress={openPodcast} />
    ), [openPodcast]);

    const renderHeader = useCallback(() => (
        <View style={[style.categoryHeader, NewStyles.row, NewStyles.border10]}>
            <View style={[style.coverFrame, NewStyles.border8]}>
                {categoryImage ? (
                    <Image source={{ uri: categoryImage }} style={style.cover} resizeMode="cover" />
                ) : (
                    <View style={[style.coverPlaceholder, NewStyles.center]}>
                        <Ionicons name="headset-outline" size={30} color={colors.textMuted} />
                    </View>
                )}
            </View>
            <View style={style.headerText}>
                <Text style={NewStyles.title10} numberOfLines={2}>{categoryTitle}</Text>
                <View style={[NewStyles.row, style.countRow]}>
                    <Ionicons name="headset-outline" size={15} color={colors.primary} />
                    <Text style={NewStyles.text3}>{podcasts.length.toLocaleString(lang)} {t('Podcasts')}</Text>
                </View>
            </View>
        </View>
    ), [NewStyles, categoryImage, categoryTitle, colors.primary, colors.textMuted, lang, podcasts.length, style, t]);

    const renderFooter = useCallback(() => loadingMore ? (
        <View style={style.footer}>
            <ActivityIndicator size="small" color={colors.primary} />
        </View>
    ) : null, [colors.primary, loadingMore, style.footer]);

    if (loading) return <Loader />;

    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>
            <FlatList
                data={podcasts}
                renderItem={renderPodcast}
                keyExtractor={item => String(item?.id)}
                ListHeaderComponent={renderHeader}
                ListFooterComponent={renderFooter}
                ListEmptyComponent={(
                    <View style={style.emptyState}>
                        {error ? (
                            <Text style={[NewStyles.text3, style.emptyText]}>{error}</Text>
                        ) : (
                            <>
                                <Ionicons name="headset-outline" size={34} color={colors.textMuted} />
                                <Text style={[NewStyles.text3, style.emptyText]}>{t('No podcasts available')}</Text>
                            </>
                        )}
                        {error ? (
                            <TouchableOpacity onPress={refresh} style={style.retryButton}>
                                <Text style={[NewStyles.text4, { color: colors.onPrimary }]}>{t('Retry')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                )}
                contentContainerStyle={style.listContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={refresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
                onEndReached={loadMore}
                onEndReachedThreshold={0.35}
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                windowSize={7}
            />
        </SafeAreaView>
    );
};

export default Podcasts;

const makeLocalStyles = colors => StyleSheet.create({
    listContent: {
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 110,
        gap: 10,
        flexGrow: 1,
    },
    categoryHeader: {
        minHeight: 112,
        padding: 12,
        gap: 14,
        marginBottom: 4,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    coverFrame: {
        width: 88,
        height: 88,
        overflow: 'hidden',
        backgroundColor: colors.inputBackground,
    },
    cover: {
        width: '100%',
        height: '100%',
    },
    coverPlaceholder: {
        width: '100%',
        height: '100%',
    },
    headerText: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
        gap: 8,
    },
    countRow: {
        gap: 6,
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
