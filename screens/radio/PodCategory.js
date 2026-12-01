import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import PodCategoryItem from '../../components/radio/PodCategoryItem';
import PodcastItem from '../../components/radio/PodcastItem';
import { getPodcastCategories, searchPodcasts } from '../../services/radioApi';
import Loader from '../../components/Loader';

const PodCategory = ({ navigation }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);

    const mountedRef = useRef(false);
    const categoryControllerRef = useRef(null);
    const searchControllerRef = useRef(null);
    const loadingMoreRef = useRef(false);

    const [categories, setCategories] = useState([]);
    const [searchResults, setSearchResults] = useState([]);
    const [searchText, setSearchText] = useState('');
    const [submittedSearch, setSubmittedSearch] = useState('');
    const [searchNextUrl, setSearchNextUrl] = useState(null);
    const [loading, setLoading] = useState(true);
    const [searching, setSearching] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');

    const isSearchMode = submittedSearch.length > 0;

    const fetchCategories = useCallback(async ({ refresh = false } = {}) => {
        categoryControllerRef.current?.abort();
        categoryControllerRef.current = new AbortController();

        if (refresh) setRefreshing(true);
        else setLoading(true);

        setError('');

        try {
            const result = await getPodcastCategories({
                signal: categoryControllerRef.current.signal,
            });

            if (mountedRef.current) setCategories(result);
        } catch (requestError) {
            console.log("requestError", requestError);

            if (requestError?.code !== 'ERR_CANCELED' && requestError?.name !== 'CanceledError' && mountedRef.current) {
                setError(requestError?.response?.data?.message || requestError?.message || 'دریافت دسته‌بندی‌ها با خطا مواجه شد.');
            }
        } finally {
            if (mountedRef.current) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    const fetchSearchResults = useCallback(async ({ query, nextUrl = null, append = false, refresh = false }) => {
        const normalizedQuery = String(query ?? '').trim();
        if (!normalizedQuery) return;

        if (append) {
            if (loadingMoreRef.current || !nextUrl) return;
            loadingMoreRef.current = true;
            setLoadingMore(true);
        } else {
            searchControllerRef.current?.abort();
            searchControllerRef.current = new AbortController();
            if (refresh) setRefreshing(true);
            else setSearching(true);
        }

        setError('');

        try {
            const result = await searchPodcasts({
                search: normalizedQuery,
                nextUrl,
                signal: append ? undefined : searchControllerRef.current.signal,
            });

            if (!mountedRef.current) return;

            setSearchResults(current => {
                if (!append) return result.podcasts;
                const byId = new Map(current.map(item => [String(item.id), item]));
                result.podcasts.forEach(item => byId.set(String(item.id), item));
                return Array.from(byId.values());
            });
            setSearchNextUrl(result.nextUrl);
        } catch (requestError) {
            if (requestError?.code !== 'ERR_CANCELED' && requestError?.name !== 'CanceledError' && mountedRef.current) {
                setError(requestError?.response?.data?.message || requestError?.message || 'جست‌وجوی پادکست‌ها با خطا مواجه شد.');
            }
        } finally {
            if (mountedRef.current) {
                setSearching(false);
                setRefreshing(false);
                setLoadingMore(false);
            }
            loadingMoreRef.current = false;
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        fetchCategories();

        return () => {
            mountedRef.current = false;
            categoryControllerRef.current?.abort();
            searchControllerRef.current?.abort();
        };
    }, [fetchCategories]);

    const submitSearch = useCallback(() => {
        const query = searchText.trim();

        if (!query) {
            searchControllerRef.current?.abort();
            setSubmittedSearch('');
            setSearchResults([]);
            setSearchNextUrl(null);
            setError('');
            return;
        }

        setSubmittedSearch(query);
        setSearchResults([]);
        setSearchNextUrl(null);
        fetchSearchResults({ query });
    }, [fetchSearchResults, searchText]);

    const clearSearch = useCallback(() => {
        searchControllerRef.current?.abort();
        setSearchText('');
        setSubmittedSearch('');
        setSearchResults([]);
        setSearchNextUrl(null);
        setSearching(false);
        setLoadingMore(false);
        setError('');
    }, []);

    const refresh = useCallback(() => {
        if (isSearchMode) {
            setSearchNextUrl(null);
            fetchSearchResults({ query: submittedSearch, refresh: true });
        } else {
            fetchCategories({ refresh: true });
        }
    }, [fetchCategories, fetchSearchResults, isSearchMode, submittedSearch]);

    const loadMore = useCallback(() => {
        if (isSearchMode && searchNextUrl && !loadingMoreRef.current) {
            fetchSearchResults({
                query: submittedSearch,
                nextUrl: searchNextUrl,
                append: true,
            });
        }
    }, [fetchSearchResults, isSearchMode, searchNextUrl, submittedSearch]);

    const openCategory = useCallback(category => {
        navigation.navigate('Podcasts', {
            categoryId: category?.id,
            categoryTitle: category?.title,
            image_url: category?.image_url,
            podcasts_count: category?.podcasts_count,
        });
    }, [navigation]);

    const openPodcast = useCallback(podcast => {
        navigation.navigate('PodcastDetails', {
            podcastId: podcast?.id,
            podcast,
            autoPlayRequestId: Date.now(),
        });
    }, [navigation]);

    const renderItem = useCallback(({ item }) => (
        isSearchMode
            ? <PodcastItem podcast={item} onPress={openPodcast} />
            : <PodCategoryItem category={item} onPress={openCategory} />
    ), [isSearchMode, openCategory, openPodcast]);

    const listData = isSearchMode ? searchResults : categories;

    const renderHeader = useCallback(() => (
        <View style={[style.searchBox, NewStyles.row, NewStyles.border10]}>
            <TextInput
                value={searchText}
                onChangeText={value => {
                    setSearchText(value);
                    if (!value) clearSearch();
                }}
                onSubmitEditing={submitSearch}
                returnKeyType="search"
                placeholder={t('Search')}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                textAlign={langIsRTL(lang) ? 'right' : 'left'}
                style={[style.searchInput, NewStyles.text10]}
                accessibilityLabel={t('Search')}
            />
            {searchText.length > 0 ? (
                <TouchableOpacity onPress={clearSearch} style={style.clearButton}>
                    <Ionicons name="close-circle" size={19} color={colors.textMuted} />
                </TouchableOpacity>
            ) : null}
            <TouchableOpacity
                onPress={submitSearch}
                disabled={searching}
                activeOpacity={0.82}
                style={[style.searchButton, NewStyles.center, NewStyles.border8]}
            >
                {searching ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                    <Ionicons name="search" size={19} color={colors.onPrimary} />
                )}
            </TouchableOpacity>
        </View>
    ), [NewStyles, clearSearch, colors, lang, searchText, searching, style, submitSearch, t]);

    const renderFooter = useCallback(() => loadingMore ? (
        <View style={style.footer}>
            <ActivityIndicator size="small" color={colors.primary} />
        </View>
    ) : null, [colors.primary, loadingMore, style.footer]);

    if (loading) return <Loader />;

    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>
            <FlatList
                data={listData}
                renderItem={renderItem}
                numColumns={2}
                keyExtractor={item => String(item?.id)}
                // ListHeaderComponent={renderHeader}
                ListFooterComponent={renderFooter}
                ListEmptyComponent={(
                    <View style={style.emptyState}>
                        {error ? (
                            <Text style={[NewStyles.text3, style.emptyText]}>{error}</Text>
                        ) : searching ? null : (
                            <>
                                <Ionicons name={isSearchMode ? 'search-outline' : 'headset-outline'} size={34} color={colors.textMuted} />
                                <Text style={[NewStyles.text3, style.emptyText]}>
                                    {isSearchMode ? t('No results found') : t('No podcasts available')}
                                </Text>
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
                columnWrapperStyle={{ gap: 10 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={refresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
                onEndReached={isSearchMode ? loadMore : undefined}
                onEndReachedThreshold={0.4}
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={7}
            />
        </SafeAreaView>
    );
};

export default PodCategory;

const makeLocalStyles = colors => StyleSheet.create({
    searchBox: {
        minHeight: 52,
        padding: 6,
        paddingLeft: 12,
        marginBottom: 8,
        gap: 8,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    searchInput: {
        flex: 1,
        minWidth: 0,
        minHeight: 40,
        paddingHorizontal: 8,
        fontSize: 14,
    },
    clearButton: {
        width: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    searchButton: {
        width: 40,
        height: 40,
        backgroundColor: colors.primary,
    },
    listContent: {
        paddingTop: 12,
        paddingBottom: 110,
        gap: 10,
        alignItems: "center",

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
