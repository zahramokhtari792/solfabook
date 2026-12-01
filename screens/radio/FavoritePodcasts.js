import React, {
    useCallback,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles } from '../../styles/NewStyles';
import PodcastItem from '../../components/radio/PodcastItem';
import { getFavoritePodcasts } from '../../services/radioApi';
import Loader from '../../components/Loader';

const FavoritePodcasts = ({ navigation }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const token = useSelector(state => state?.auth?.token);
    const style = useMemo(() => makeLocalStyles(colors), [colors]);

    const mountedRef = useRef(false);
    const requestControllerRef = useRef(null);
    const loadingMoreRef = useRef(false);
    const nextUrlRef = useRef(null);

    const [podcasts, setPodcasts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');

    const fetchFavorites = useCallback(
        async ({ mode = 'initial' } = {}) => {
            if (!token) {
                setPodcasts([]);
                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
                return;
            }

            const isLoadMore = mode === 'loadMore';
            const isRefresh = mode === 'refresh';

            if (isLoadMore) {
                if (loadingMoreRef.current || !nextUrlRef.current) {
                    return;
                }

                loadingMoreRef.current = true;
                setLoadingMore(true);
            } else {
                requestControllerRef.current?.abort();
                requestControllerRef.current = new AbortController();
                nextUrlRef.current = null;

                if (isRefresh) {
                    setRefreshing(true);
                } else {
                    setLoading(true);
                }
            }

            setError('');

            try {
                const result = await getFavoritePodcasts({
                    token,
                    nextUrl: isLoadMore ? nextUrlRef.current : null,
                    signal: requestControllerRef.current?.signal,
                });

                if (!mountedRef.current) {
                    return;
                }

                if (isLoadMore) {
                    setPodcasts(currentPodcasts => {
                        const podcastMap = new Map(
                            currentPodcasts.map(item => [String(item?.id), item]),
                        );

                        result.podcasts.forEach(item => {
                            podcastMap.set(String(item?.id), item);
                        });

                        return Array.from(podcastMap.values());
                    });
                } else {
                    setPodcasts(result.podcasts);
                }

                nextUrlRef.current = result.nextUrl;
            } catch (requestError) {
                if (
                    requestError?.code === 'ERR_CANCELED' ||
                    requestError?.name === 'CanceledError'
                ) {
                    return;
                }

                if (!mountedRef.current) {
                    return;
                }

                setError(
                    requestError?.response?.data?.message ??
                    requestError?.message ??
                    t('Unable to load favorite podcasts'),
                );
            } finally {
                if (!mountedRef.current) {
                    return;
                }

                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
                loadingMoreRef.current = false;
            }
        },
        [t, token],
    );

    useFocusEffect(
        useCallback(() => {
            mountedRef.current = true;
            fetchFavorites();

            return () => {
                mountedRef.current = false;
                requestControllerRef.current?.abort();
                loadingMoreRef.current = false;
            };
        }, [fetchFavorites]),
    );

    const handleRefresh = useCallback(() => {
        fetchFavorites({ mode: 'refresh' });
    }, [fetchFavorites]);

    const handleLoadMore = useCallback(() => {
        fetchFavorites({ mode: 'loadMore' });
    }, [fetchFavorites]);

    const handlePodcastPress = useCallback(
        podcast => {
            navigation?.navigate('PodcastDetails', {
                podcastId: podcast?.id,
                podcast,
                autoPlayRequestId: Date.now(),
            });
        },
        [navigation],
    );

    const renderPodcast = useCallback(
        ({ item }) => (
            <PodcastItem
                podcast={item}
                onPress={handlePodcastPress}
            />
        ),
        [handlePodcastPress],
    );

    const keyExtractor = useCallback(
        item => String(item?.id),
        [],
    );

    const renderFooter = useCallback(() => {
        if (!loadingMore) {
            return null;
        }

        return (
            <View style={style.footerLoader}>
                <ActivityIndicator
                    size="small"
                    color={colors.primary}
                />
            </View>
        );
    }, [colors.primary, loadingMore, style.footerLoader]);

    if (loading) {
        return <Loader />;
    }

    return (
        <SafeAreaView
            style={NewStyles.container}
            edges={{ top: 'off', bottom: 'additive' }}
        >
            <FlatList
                data={podcasts}
                renderItem={renderPodcast}
                keyExtractor={keyExtractor}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                    style.listContent,
                    podcasts.length === 0 && style.emptyListContent,
                ]}
                ItemSeparatorComponent={() => (
                    <View style={style.separator} />
                )}
                ListEmptyComponent={error ? null : (
                    <View style={style.emptyContainer}>
                        <View style={[
                            style.emptyIcon,
                            NewStyles.center,
                            NewStyles.border100,
                        ]}>
                            <Ionicons
                                name="heart-outline"
                                size={38}
                                color={colors.primary}
                            />
                        </View>

                        <Text style={[NewStyles.title10, style.messageTitle]}>
                            {t('No favorite podcasts yet')}
                        </Text>

                        <Text style={[NewStyles.text3, style.messageText]}>
                            {t('Tap the heart icon on a podcast to add it to your favorites.')}
                        </Text>
                    </View>
                )}
                ListHeaderComponent={error ? (
                    <View style={[style.errorBox, NewStyles.border10]}>
                        <Text style={[NewStyles.text3, style.errorText]}>
                            {error}
                        </Text>

                        <TouchableOpacity
                            style={[style.retryButton, NewStyles.border100]}
                            onPress={() => fetchFavorites()}
                            activeOpacity={0.82}
                        >
                            <Text style={NewStyles.text4}>
                                {t('Retry')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
                ListFooterComponent={renderFooter}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
                onEndReached={handleLoadMore}
                onEndReachedThreshold={0.35}
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={7}
                removeClippedSubviews
            />
        </SafeAreaView>
    );
};

export default FavoritePodcasts;

const makeLocalStyles = colors => StyleSheet.create({
    listContent: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 120,
    },

    emptyListContent: {
        flexGrow: 1,
    },

    separator: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
        marginVertical: 3,
    },

    footerLoader: {
        height: 65,
        alignItems: 'center',
        justifyContent: 'center',
    },

    emptyContainer: {
        flex: 1,
        minHeight: 360,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: '8%',
        gap: 8,
    },

    emptyIcon: {
        width: 78,
        height: 78,
        marginBottom: 10,
        backgroundColor: colors.optionSurface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },

    messageTitle: {
        textAlign: 'center',
        marginBottom: 2,
    },

    messageText: {
        textAlign: 'center',
        lineHeight: 24,
        color: colors.textSecondary,
    },

    errorBox: {
        marginBottom: 12,
        padding: 14,
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.danger,
    },

    errorText: {
        textAlign: 'center',
        lineHeight: 22,
        color: colors.danger,
    },

    retryButton: {
        marginTop: 2,
        paddingHorizontal: 18,
        paddingVertical: 9,
        backgroundColor: colors.primary,
    },
});
