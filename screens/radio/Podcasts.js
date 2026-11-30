import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, Share, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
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
    const wide = useWindowDimensions().width >= 700;
    const styles = useMemo(() => makeStyles(colors, wide), [colors, wide]);
    const categoryId = route?.params?.categoryId;
    const title = route?.params?.categoryTitle || t('Podcasts');
    const cover = resolveDlUrl(route?.params?.image_url);
    const categoryCount = Number(route?.params?.podcasts_count || 0);
    const mounted = useRef(false);
    const controller = useRef(null);
    const nextRef = useRef(null);
    const moreRef = useRef(false);
    const [items, setItems] = useState([]);
    const [next, setNext] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async ({ refresh = false, append = false } = {}) => {
        if (!categoryId) { setLoading(false); setError(t('Category not found')); return; }
        if (append) {
            if (moreRef.current || !nextRef.current) return;
            moreRef.current = true;
            setLoadingMore(true);
        } else {
            controller.current?.abort();
            controller.current = new AbortController();
            refresh ? setRefreshing(true) : setLoading(true);
        }
        setError('');
        try {
            const result = await getPodcastsByCategory({
                categoryId,
                nextUrl: append ? nextRef.current : null,
                signal: append ? undefined : controller.current.signal,
            });
            if (!mounted.current) return;
            setItems(current => {
                if (!append) return result.podcasts;
                const map = new Map(current.map(item => [String(item.id), item]));
                result.podcasts.forEach(item => map.set(String(item.id), item));
                return Array.from(map.values());
            });
            nextRef.current = result.nextUrl;
            setNext(result.nextUrl);
        } catch (e) {
            if (e?.code !== 'ERR_CANCELED' && e?.name !== 'CanceledError' && mounted.current) {
                setError(e?.response?.data?.message || e?.message || t('Unable to load podcasts'));
            }
        } finally {
            if (mounted.current) { setLoading(false); setRefreshing(false); setLoadingMore(false); }
            moreRef.current = false;
        }
    }, [categoryId, t]);

    useEffect(() => {
        mounted.current = true;
        load();
        return () => { mounted.current = false; controller.current?.abort(); };
    }, [load]);

    const refresh = useCallback(() => { nextRef.current = null; setNext(null); load({ refresh: true }); }, [load]);
    const loadMore = useCallback(() => { if (nextRef.current) load({ append: true }); }, [load]);
    const openPodcast = useCallback(podcast => navigation.navigate('PodcastDetails', { podcastId: podcast?.id, podcast }), [navigation]);
    const share = useCallback(async () => {
        try { await Share.share({ message: title }); } catch (e) { /* Native share sheet may be unavailable. */ }
    }, [title]);

    const header = useCallback(() => (
        <View style={styles.header}>
            <View style={[styles.hero, NewStyles.border10]}>
                <View style={[styles.coverFrame, NewStyles.border8]}>
                    {cover ? <Image source={{ uri: cover }} style={styles.cover} resizeMode="cover" /> : (
                        <View style={[styles.cover, NewStyles.center]}><Ionicons name="headset-outline" size={38} color={colors.textMuted} /></View>
                    )}
                </View>
                <View style={styles.heroText}>
                    <Text style={[NewStyles.title10, styles.title]} numberOfLines={3}>{title}</Text>
                    <View style={[NewStyles.row, styles.meta]}>
                        <Ionicons name="headset-outline" size={16} color={colors.textSecondary} />
                        <Text style={NewStyles.text3}>{(categoryCount || items.length).toLocaleString(lang)} {t('Episodes')}</Text>
                    </View>
                    <TouchableOpacity onPress={share} activeOpacity={0.8} style={[styles.share, NewStyles.row]}>
                        <Ionicons name="share-social-outline" size={17} color={colors.primary} />
                        <Text style={[NewStyles.text10, { color: colors.primary }]}>{t('Share')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
            <View style={[NewStyles.rowWrapper, styles.episodeHeading]}>
                <Text style={NewStyles.title10}>{t('Episodes')}</Text>
                <Text style={NewStyles.text3}>{(categoryCount || items.length).toLocaleString(lang)}</Text>
            </View>
            <View style={styles.divider} />
        </View>
    ), [NewStyles, cover, title, categoryCount, items.length, lang, t, share, styles, colors]);

    const footer = useCallback(() => loadingMore ? <View style={styles.footer}><ActivityIndicator color={colors.primary} /></View> : null, [loadingMore, styles, colors.primary]);

    if (loading) return <Loader />;
    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>
            <FlatList
                data={items}
                renderItem={({ item }) => <PodcastItem podcast={item} onPress={openPodcast} />}
                keyExtractor={item => String(item.id)}
                ListHeaderComponent={header}
                ListFooterComponent={footer}
                ListEmptyComponent={<View style={styles.empty}>
                    <Ionicons name="headset-outline" size={36} color={colors.textMuted} />
                    <Text style={[NewStyles.text3, styles.emptyText]}>{error || t('No podcasts available')}</Text>
                    {error ? <TouchableOpacity onPress={refresh} style={styles.retry}><Text style={{ color: colors.onPrimary }}>{t('Retry')}</Text></TouchableOpacity> : null}
                </View>}
                contentContainerStyle={styles.content}
                ItemSeparatorComponent={() => <View style={styles.itemDivider} />}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
                onEndReached={loadMore}
                onEndReachedThreshold={0.35}
                showsVerticalScrollIndicator={false}
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                windowSize={7}
            />
        </SafeAreaView>
    );
};

export default Podcasts;

const makeStyles = (colors, wide) => StyleSheet.create({
    content: { paddingHorizontal: wide ? 28 : 16, paddingTop: 16, paddingBottom: 120, flexGrow: 1 },
    header: { marginBottom: 8 },
    hero: { flexDirection: 'row', alignItems: 'center', gap: 18, padding: wide ? 20 : 12, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
    coverFrame: { width: wide ? 190 : 116, height: wide ? 190 : 116, overflow: 'hidden', backgroundColor: colors.inputBackground },
    cover: { width: '100%', height: '100%' },
    heroText: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 12 },
    title: { fontSize: wide ? 24 : 19, lineHeight: wide ? 32 : 27 },
    meta: { alignItems: 'center', gap: 7 },
    share: { alignSelf: 'flex-start', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 13, borderRadius: 5, borderWidth: 1, borderColor: colors.primary },
    episodeHeading: { justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 12 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginBottom: 8 },
    itemDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 100 },
    footer: { height: 58, alignItems: 'center', justifyContent: 'center' },
    empty: { flex: 1, minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 12 },
    emptyText: { textAlign: 'center', lineHeight: 24 },
    retry: { backgroundColor: colors.primary, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 8 },
});
