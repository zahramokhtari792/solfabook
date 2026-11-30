import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    ImageBackground,
    RefreshControl,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { getThemeColors } from '../../theme/Color';
import { makeStylesByGender } from '../../styles/NewStyles';
import { getPodcastsByCategory } from '../../services/radioApi';
import PodcastItem from '../../components/radio/PodcastItem';
import Loader from '../../components/Loader';
import BlankScreen from '../../components/BlankScreen';
import { imageUriDl } from '../../services/URL';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

const Podcasts = ({
    navigation,
    route,
}) => {
    const categoryId = route?.params?.categoryId;
    const categoryTitle = route?.params?.categoryTitle;
    const image_url = route?.params?.image_url;

    const user = useSelector(state => state?.user?.data);

    const NewStyles = useMemo(() => makeStylesByGender(user?.gender, 'fa'), [user?.gender]);

    const colorPallet = useMemo(() => getThemeColors(user?.gender), [user?.gender]);

    const style = useMemo(() => makeLocalStyles(colorPallet), [colorPallet]);

    const isMounted = useRef(true);
    const loadingMoreRef = useRef(false);
    const requestControllerRef = useRef(null);

    const [podcasts, setPodcasts] = useState([]);
    const [nextUrl, setNextUrl] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');

    const fetchPodcasts = useCallback(
        async ({
            isRefresh = false,
            isLoadMore = false,
        } = {}) => {
            if (!categoryId) {
                setLoading(false);
                setError('شناسه دسته‌بندی مشخص نیست.');
                return;
            }

            if (isLoadMore) {
                if (
                    loadingMoreRef.current ||
                    !nextUrl
                ) {
                    return;
                }

                loadingMoreRef.current = true;
                setLoadingMore(true);
            } else {
                requestControllerRef.current?.abort();

                requestControllerRef.current =
                    new AbortController();

                if (isRefresh) {
                    setRefreshing(true);
                } else {
                    setLoading(true);
                }
            }

            setError('');

            try {
                const result = await getPodcastsByCategory({
                    categoryId,
                    nextUrl: isLoadMore ? nextUrl : null,
                    signal: isLoadMore
                        ? undefined
                        : requestControllerRef.current?.signal,
                });

                if (!isMounted.current) {
                    return;
                }

                if (isLoadMore) {
                    setPodcasts(currentPodcasts => {
                        const podcastMap = new Map(currentPodcasts.map(item => [item.id, item]));

                        result.podcasts.forEach(item => { podcastMap.set(item.id, item); });

                        return Array.from(
                            podcastMap.values(),
                        );
                    });
                } else {
                    setPodcasts(result.podcasts);
                }

                setNextUrl(result.nextUrl);
            } catch (requestError) {
                if (requestError?.code === 'ERR_CANCELED' || requestError?.name === 'CanceledError') {
                    return;
                }

                if (!isMounted.current) {
                    return;
                }

                const message =
                    requestError?.response?.data?.message ??
                    requestError?.message ??
                    'دریافت پادکست‌ها با خطا مواجه شد.';

                setError(message);
            } finally {
                if (!isMounted.current) {
                    return;
                }

                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
                loadingMoreRef.current = false;
            }
        },
        [categoryId, nextUrl],
    );

    useEffect(() => {
        isMounted.current = true;

        fetchPodcasts();

        return () => {
            isMounted.current = false;
            requestControllerRef.current?.abort();
        };
    }, [categoryId]);

    const handleRefresh = useCallback(() => {
        setNextUrl(null);

        fetchPodcasts({
            isRefresh: true,
        });
    }, [fetchPodcasts]);

    const handleLoadMore = useCallback(() => {
        if (!nextUrl) {
            return;
        }

        fetchPodcasts({
            isLoadMore: true,
        });
    }, [
        fetchPodcasts,
        nextUrl,
    ]);

    const handlePodcastPress = useCallback(
        podcast => {
            navigation?.navigate('PodcastDetails', {
                podcastId: podcast?.id,
                podcast,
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
                    color={colorPallet.themeColor0.bgColor(1)}
                />
            </View>
        );
    }, [
        colorPallet,
        loadingMore,
        style.footerLoader,
    ]);

    const insets = useSafeAreaInsets()

    if (loading) {
        return <Loader />;
    }

    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive', }}>
            <FlatList
                data={podcasts}

                ListHeaderComponent={() => {
                    return (
                        <ImageBackground source={{ uri: `${imageUriDl}/${image_url}` }} style={{ width: '100%', justifyContent: 'center', alignItems: 'center', paddingTop: 60 + insets?.top }} imageStyle={{ opacity: 0.5 }} blurRadius={10}>
                            <LinearGradient style={[{ width: '100%', gap: 15, paddingTop: 15 }, NewStyles.center,]} colors={[colorPallet.themeColor5.bgColor(0), colorPallet.themeColor4.bgColor(1)]}>
                                <Image
                                    source={{ uri: `${imageUriDl}/${image_url}` }}
                                    style={{ width: '60%', aspectRatio: 1 }}
                                />
                                <View style={{ width: '100%', paddingHorizontal: '5%' }}>

                                    <Text style={[NewStyles.title,]}>{categoryTitle}</Text>
                                    <View style={NewStyles.row}>
                                        <View style={[NewStyles.row, { gap: 5 }]}>
                                            <Ionicons
                                                name={'headset'}
                                                size={18}
                                                color={colorPallet.themeColor0.bgColor(1)}
                                            />
                                            <Text style={NewStyles.text}>{podcasts.length} پادکست</Text>
                                        </View>

                                    </View>
                                </View>
                            </LinearGradient>
                        </ImageBackground>
                    )
                }}
                style={{ backgroundColor: colorPallet.themeColor4.bgColor(1) }}
                renderItem={renderPodcast}
                keyExtractor={keyExtractor}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                    style.listContent,
                    podcasts.length === 0 &&
                    style.emptyListContent,
                ]}
                ListEmptyComponent={() => (
                    <BlankScreen />
                )}
                ItemSeparatorComponent={() => {
                    return (
                        <View
                            style={{ height: StyleSheet.hairlineWidth, width: '100%', backgroundColor: colorPallet.themeColor1.bgColor(1), marginVertical: 1 }}
                        />
                    )
                }}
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
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                updateCellsBatchingPeriod={50}
                windowSize={7}
                removeClippedSubviews
            />
        </SafeAreaView>
    );
};

export default Podcasts;

const makeLocalStyles = colorPallet =>
    StyleSheet.create({
        listContent: {
            // paddingHorizontal: '5%',
            // paddingVertical: 10,
            gap: 10,
            paddingBottom: 100
        },

        emptyListContent: {
            flexGrow: 1,
        },

        title: {
            marginBottom: 10,
        },

        footerLoader: {
            height: 65,
            alignItems: 'center',
            justifyContent: 'center',
        },
    });