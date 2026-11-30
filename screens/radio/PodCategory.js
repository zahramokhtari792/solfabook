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
    Platform,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSelector } from 'react-redux';
import { getThemeColors } from '../../theme/Color';
import { makeStylesByGender } from '../../styles/NewStyles';
import PodCategoryItem from '../../components/radio/PodCategoryItem';
import PodcastItem from '../../components/radio/PodcastItem';
import {
    getPodcastCategories,
    searchPodcasts,
} from '../../services/radioApi';
import Loader from '../../components/Loader';
import BlankScreen from '../../components/BlankScreen';

const PodCategory = ({ navigation }) => {
    const user = useSelector(
        state => state?.user?.data,
    );

    const NewStyles = useMemo(
        () =>
            makeStylesByGender(
                user?.gender,
                'fa',
            ),
        [user?.gender],
    );

    const colorPallet = useMemo(
        () =>
            getThemeColors(user?.gender),
        [user?.gender],
    );

    const style = useMemo(
        () =>
            makeLocalStyles(colorPallet),
        [colorPallet],
    );

    const isMounted = useRef(true);
    const searchController = useRef(null);
    const searchLoadingMore = useRef(false);

    const [categories, setCategories] =
        useState([]);

    const [loading, setLoading] =
        useState(true);

    const [refreshing, setRefreshing] =
        useState(false);

    const [error, setError] =
        useState('');

    const [searchText, setSearchText] =
        useState('');

    const [submittedSearch, setSubmittedSearch] =
        useState('');

    const [searchResults, setSearchResults] =
        useState([]);

    const [searching, setSearching] =
        useState(false);

    const [searchNextUrl, setSearchNextUrl] =
        useState(null);

    const [loadingMore, setLoadingMore] =
        useState(false);

    const isSearchMode =
        submittedSearch.length > 0;

    const fetchCategories = useCallback(
        async ({
            signal,
            isRefresh = false,
        } = {}) => {
            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            setError('');

            try {
                const result =
                    await getPodcastCategories({
                        signal,
                    });

                if (!isMounted.current) {
                    return;
                }

                setCategories(result);
            } catch (requestError) {
                if (
                    requestError?.code ===
                    'ERR_CANCELED' ||
                    requestError?.name ===
                    'CanceledError'
                ) {
                    return;
                }

                if (!isMounted.current) {
                    return;
                }

                const message =
                    requestError?.response?.data
                        ?.message ??
                    requestError?.message ??
                    'دریافت دسته‌بندی‌های پادکست با خطا مواجه شد.';

                setError(message);
            } finally {
                if (!isMounted.current) {
                    return;
                }

                setLoading(false);
                setRefreshing(false);
            }
        },
        [],
    );

    const fetchSearchResults = useCallback(
        async ({
            search,
            nextUrl = null,
            isRefresh = false,
            isLoadMore = false,
        }) => {
            const normalizedSearch =
                String(search ?? '').trim();

            if (!normalizedSearch) {
                return;
            }

            if (isLoadMore) {
                if (
                    searchLoadingMore.current ||
                    !nextUrl
                ) {
                    return;
                }

                searchLoadingMore.current = true;
                setLoadingMore(true);
            } else {
                searchController.current?.abort();

                searchController.current =
                    new AbortController();

                if (isRefresh) {
                    setRefreshing(true);
                } else {
                    setSearching(true);
                }
            }

            setError('');

            try {
                const result =
                    await searchPodcasts({
                        search:
                            normalizedSearch,
                        nextUrl,
                        signal: isLoadMore
                            ? undefined
                            : searchController
                                .current
                                ?.signal,
                    });

                if (!isMounted.current) {
                    return;
                }

                if (isLoadMore) {
                    setSearchResults(
                        currentResults => {
                            const resultMap =
                                new Map(
                                    currentResults.map(
                                        item => [
                                            item.id,
                                            item,
                                        ],
                                    ),
                                );

                            result.podcasts.forEach(
                                item => {
                                    resultMap.set(
                                        item.id,
                                        item,
                                    );
                                },
                            );

                            return Array.from(
                                resultMap.values(),
                            );
                        },
                    );
                } else {
                    setSearchResults(
                        result.podcasts,
                    );
                }

                setSearchNextUrl(
                    result.nextUrl,
                );
            } catch (requestError) {
                if (
                    requestError?.code ===
                    'ERR_CANCELED' ||
                    requestError?.name ===
                    'CanceledError'
                ) {
                    return;
                }

                if (!isMounted.current) {
                    return;
                }

                const message =
                    requestError?.response?.data
                        ?.message ??
                    requestError?.message ??
                    'جست‌وجوی پادکست با خطا مواجه شد.';

                setError(message);
            } finally {
                if (!isMounted.current) {
                    return;
                }

                setSearching(false);
                setRefreshing(false);
                setLoadingMore(false);
                searchLoadingMore.current = false;
            }
        },
        [],
    );

    useEffect(() => {
        isMounted.current = true;

        const controller =
            new AbortController();

        fetchCategories({
            signal: controller.signal,
        });

        return () => {
            isMounted.current = false;
            controller.abort();
            searchController.current?.abort();
        };
    }, [fetchCategories]);

    const handleSearch = useCallback(() => {
        const normalizedSearch =
            searchText.trim();

        if (!normalizedSearch) {
            setSubmittedSearch('');
            setSearchResults([]);
            setSearchNextUrl(null);
            setError('');
            return;
        }

        setSubmittedSearch(
            normalizedSearch,
        );

        setSearchResults([]);
        setSearchNextUrl(null);

        fetchSearchResults({
            search: normalizedSearch,
        });
    }, [
        fetchSearchResults,
        searchText,
    ]);

    const handleClearSearch =
        useCallback(() => {
            searchController.current?.abort();

            setSearchText('');
            setSubmittedSearch('');
            setSearchResults([]);
            setSearchNextUrl(null);
            setSearching(false);
            setLoadingMore(false);
            setError('');
        }, []);

    const handleRefresh = useCallback(() => {
        if (isSearchMode) {
            setSearchNextUrl(null);

            fetchSearchResults({
                search: submittedSearch,
                isRefresh: true,
            });

            return;
        }

        fetchCategories({
            isRefresh: true,
        });
    }, [
        fetchCategories,
        fetchSearchResults,
        isSearchMode,
        submittedSearch,
    ]);

    const handleLoadMore =
        useCallback(() => {
            if (
                !isSearchMode ||
                !searchNextUrl
            ) {
                return;
            }

            fetchSearchResults({
                search: submittedSearch,
                nextUrl: searchNextUrl,
                isLoadMore: true,
            });
        }, [
            fetchSearchResults,
            isSearchMode,
            searchNextUrl,
            submittedSearch,
        ]);

    const handleCategoryPress =
        useCallback(
            category => {
                navigation?.navigate(
                    'Podcasts',
                    {
                        categoryId:
                            category?.id,

                        categoryTitle:
                            category?.title,

                        image_url:
                            category?.image_url,
                    },
                );
            },
            [navigation],
        );

    const handlePodcastPress =
        useCallback(
            podcast => {
                navigation?.navigate(
                    'PodcastDetails',
                    {
                        podcastId:
                            podcast?.id,

                        podcast,
                    },
                );
            },
            [navigation],
        );

    const renderCategory =
        useCallback(
            ({ item }) => (
                <PodCategoryItem
                    category={item}
                    onPress={
                        handleCategoryPress
                    }
                />
            ),
            [handleCategoryPress],
        );

    const renderPodcast =
        useCallback(
            ({ item }) => (
                <PodcastItem
                    podcast={item}
                    onPress={
                        handlePodcastPress
                    }
                />
            ),
            [handlePodcastPress],
        );

    const keyExtractor =
        useCallback(
            item =>
                String(item?.id),
            [],
        );

    const renderFooter =
        useCallback(() => {
            if (!loadingMore) {
                return null;
            }

            return (
                <View
                    style={
                        style.footerLoader
                    }
                >
                    <ActivityIndicator
                        size="small"
                        color={colorPallet
                            .themeColor0
                            .bgColor(1)}
                    />
                </View>
            );
        }, [
            colorPallet,
            loadingMore,
            style.footerLoader,
        ]);

    if (loading) {
        return <Loader />;
    }

    return (
        <SafeAreaView
            style={[
                NewStyles.container,
            ]}
            edges={{
                top: 'off',
                bottom: 'additive',
            }}
        >
            <View style={[style.searchContainer, NewStyles.border100, NewStyles.row,]}>
                <TextInput
                    value={searchText}
                    onChangeText={text => {
                        setSearchText(text);

                        if (
                            text.length === 0 &&
                            isSearchMode
                        ) {
                            handleClearSearch();
                        }
                    }}
                    style={[
                        style.searchInput,
                        NewStyles.text10,
                        Platform.OS ===
                        'web' && {
                            fontSize: 16,
                            lineHeight: 20,
                        },
                    ]}
                    placeholderTextColor={colorPallet
                        .themeColor0
                        .bgColor(1)}
                    placeholder="جست‌ و جو ..."
                    returnKeyType="search"
                    onSubmitEditing={
                        handleSearch
                    }
                />



                <TouchableOpacity
                    style={[
                        style.searchButton,
                        NewStyles.border100,
                        NewStyles.center,
                        NewStyles.row,
                    ]}
                    onPress={handleSearch}
                    disabled={searching}
                >
                    {searching ? (
                        <ActivityIndicator
                            size="small"
                            color={colorPallet
                                .themeColor0
                                .bgColor(1)}
                        />
                    ) : (
                        <>
                            <Text
                                style={
                                    NewStyles.text
                                }
                            >
                                جستجو کن
                            </Text>

                            <Ionicons
                                name="search"
                                color={colorPallet
                                    .themeColor0
                                    .bgColor(1)}
                                size={20}
                            />
                        </>
                    )}
                </TouchableOpacity>
            </View>

            <FlatList
                data={
                    isSearchMode
                        ? searchResults
                        : categories
                }
                renderItem={isSearchMode ? renderPodcast : renderCategory}
                keyExtractor={keyExtractor}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[
                    style.listContent,
                    (
                        isSearchMode
                            ? searchResults
                            : categories
                    ).length === 0 &&
                    style.emptyListContent,
                ]}
                ListEmptyComponent={() => {
                    if (searching) {
                        return null;
                    }

                    return <BlankScreen />;
                }}
                ListFooterComponent={
                    renderFooter
                }
                refreshControl={
                    <RefreshControl
                        refreshing={
                            refreshing
                        }
                        onRefresh={
                            handleRefresh
                        }
                        tintColor={colorPallet
                            .themeColor0
                            .bgColor(1)}
                        colors={[
                            colorPallet
                                .themeColor0
                                .bgColor(1),
                        ]}
                    />
                }
                onEndReached={
                    isSearchMode
                        ? handleLoadMore
                        : undefined
                }
                onEndReachedThreshold={
                    0.35
                }
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={7}
                removeClippedSubviews
            />
        </SafeAreaView>
    );
};

export default PodCategory;

const makeLocalStyles = colorPallet =>
    StyleSheet.create({
        searchContainer: {
            width: '90%',
            alignSelf: 'center',
            minHeight: 40,
            backgroundColor:
                colorPallet.themeColor1.bgColor(
                    0.5,
                ),
            gap: 5,
            marginVertical: 10,
        },

        searchInput: {
            height: 40,
            flex: 1,
            paddingHorizontal: 15,
        },

        clearButton: {
            width: 30,
            height: 40,
        },

        searchButton: {
            minWidth: 100,
            height: 40,
            backgroundColor:
                colorPallet.themeColor0.bgColor(
                    0.3,
                ),
            paddingHorizontal: 8,
            gap: 3,
        },

        listContent: {
            paddingHorizontal: '5%',
            gap: 10,
            paddingVertical: 10,
            paddingBottom:100
        },

        emptyListContent: {
            flexGrow: 1,
        },

        footerLoader: {
            height: 60,
            alignItems: 'center',
            justifyContent: 'center',
        },
    });