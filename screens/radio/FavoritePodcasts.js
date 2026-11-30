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
import PodcastItem from '../../components/radio/PodcastItem';
import { getFavoritePodcasts } from '../../services/radioApi';
import { makeStylesByGender } from '../../styles/NewStyles';
import { getThemeColors } from '../../theme/Color';
import Loader from '../../components/Loader';

const FavoritePodcasts = ({ navigation }) => {
    const token = useSelector(state => state?.auth?.token);
    const user = useSelector(state => state?.user?.data);

    const NewStyles = useMemo(
        () => makeStylesByGender(user?.gender, 'fa'),
        [user?.gender],
    );

    const colorPallet = useMemo(
        () => getThemeColors(user?.gender),
        [user?.gender],
    );

    const style = useMemo(
        () => makeLocalStyles(colorPallet),
        [colorPallet],
    );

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
                if (
                    loadingMoreRef.current ||
                    !nextUrlRef.current
                ) {
                    return;
                }

                loadingMoreRef.current = true;
                setLoadingMore(true);
            } else {
                requestControllerRef.current?.abort();

                requestControllerRef.current =
                    new AbortController();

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
                    nextUrl: isLoadMore
                        ? nextUrlRef.current
                        : null,
                    signal: requestControllerRef.current?.signal,
                });

                if (!mountedRef.current) {
                    return;
                }

                if (isLoadMore) {
                    setPodcasts(currentPodcasts => {
                        const podcastMap = new Map(
                            currentPodcasts.map(item => [
                                item?.id,
                                item,
                            ]),
                        );

                        result.podcasts.forEach(item => {
                            podcastMap.set(item?.id, item);
                        });

                        return Array.from(
                            podcastMap.values(),
                        );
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

                const message =
                    requestError?.response?.data?.message ??
                    requestError?.message ??
                    'دریافت پادکست‌های مورد علاقه با خطا مواجه شد.';

                setError(message);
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
        [token],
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
            });
        },
        [navigation],
    );

    const handleSignIn = useCallback(() => {
        navigation?.navigate('SignInLanding');
    }, [navigation]);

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
                    color={colorPallet.themeColor0.bgColor(1)}
                />
            </View>
        );
    }, [
        colorPallet,
        loadingMore,
        style.footerLoader,
    ]);


    if (loading) {
        return (
            <Loader />
        );
    }

    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>
            <FlatList
                data={podcasts}
                renderItem={renderPodcast}
                keyExtractor={keyExtractor}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                    style.listContent,
                    podcasts.length === 0 &&
                    style.emptyListContent,
                ]}
                ItemSeparatorComponent={() => (
                    <View style={style.separator} />
                )}
                ListEmptyComponent={error ? null : () => (
                    <View style={style.emptyContainer}>
                        <View style={[style.emptyIcon, NewStyles.center, NewStyles.border100]}>
                            <Ionicons name="heart-outline" size={42} color={colorPallet.themeColor0.bgColor(1)} />
                        </View>

                        <Text style={[NewStyles.title, style.messageTitle]}> هنوز پادکست مورد علاقه‌ای ندارید </Text>

                        <Text style={[NewStyles.text, style.messageText]}> با لمس آیکن قلب در صفحه جزئیات، پادکست‌ها به این فهرست اضافه می‌شوند. </Text>
                    </View>
                )}
                ListHeaderComponent={error ? (
                    <View style={[style.errorBox, NewStyles.border10]}>
                        <Text style={[NewStyles.text, style.errorText]}> {error} </Text>

                        <TouchableOpacity
                            style={[style.retryButton, NewStyles.border100]}
                            onPress={() => fetchFavorites()}
                        >
                            <Text style={NewStyles.text}> تلاش دوباره </Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
                ListFooterComponent={renderFooter}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        tintColor={colorPallet.themeColor0.bgColor(1)}
                        colors={[
                            colorPallet.themeColor0.bgColor(1),
                        ]}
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

const makeLocalStyles = colorPallet =>
    StyleSheet.create({
        centered: {
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: '8%',
        },

        listContent: {
            paddingHorizontal: '5%',
            paddingTop: 10,
            paddingBottom: 120,
        },

        emptyListContent: {
            flexGrow: 1,
        },

        separator: {
            height: StyleSheet.hairlineWidth,
            backgroundColor: colorPallet.themeColor1.bgColor(1),
            marginVertical: 1,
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
        },

        emptyIcon: {
            width: 84,
            height: 84,
            marginBottom: 18,
            backgroundColor: colorPallet.themeColor0.bgColor(0.12),
        },

        messageCard: {
            width: '100%',
            padding: 24,
            alignItems: 'center',
            backgroundColor: colorPallet.themeColor1.bgColor(0.65),
        },

        messageTitle: {
            textAlign: 'center',
            marginBottom: 8,
        },

        messageText: {
            textAlign: 'center',
            lineHeight: 24,
            opacity: 0.75,
        },

        primaryButton: {
            minWidth: 180,
            height: 46,
            marginTop: 20,
            paddingHorizontal: 20,
            backgroundColor: colorPallet.themeColor0.bgColor(0.25),
        },

        errorBox: {
            marginBottom: 10,
            padding: 12,
            alignItems: 'center',
            backgroundColor: colorPallet.themeColor6.bgColor(0.12),
        },

        errorText: {
            textAlign: 'center',
            lineHeight: 22,
        },

        retryButton: {
            marginTop: 10,
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: colorPallet.themeColor0.bgColor(0.18),
        },
    });
