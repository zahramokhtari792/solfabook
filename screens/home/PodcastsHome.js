import React, { useCallback, useMemo } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { resolveDlUrl } from '../../services/URL';

const PodcastsHome = ({ data, title }) => {
    const navigation = useNavigation();
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const podcasts = useMemo(() => Array.isArray(data) ? data.slice(0, 5) : [], [data]);

    const openAll = useCallback(() => navigation.navigate('PodCategory'), [navigation]);
    const openPodcast = useCallback(podcast => navigation.navigate('PodcastDetails', {
        podcastId: podcast?.id,
        podcast,
        autoPlayRequestId: Date.now(),
    }), [navigation]);

    const renderPodcast = useCallback(({ item }) => {
        const image = resolveDlUrl(item?.image_url);

        return (
            <Pressable
                onPress={() => openPodcast(item)}
                style={styles.card}
                accessibilityRole="button"
                accessibilityLabel={`${t('Play podcast')}: ${item?.title ?? ''}`}
            >
                <View style={[styles.cover, { backgroundColor: colors.background }]}>
                    {image ? (
                        <Image source={{ uri: image }} style={styles.image} resizeMode="cover" />
                    ) : (
                        <Ionicons name="headset-outline" size={30} color={colors.textSecondary} />
                    )}
                </View>
                <Text
                    style={[NewStyles.text10, styles.podcastTitle, { color: colors.text, fontSize: 12 }]}
                    numberOfLines={2}
                >
                    {item?.title}
                </Text>
            </Pressable>
        );
    }, [NewStyles.text10, colors.background, colors.text, colors.textSecondary, openPodcast, t]);

    return (
        <View style={styles.section}>
            <View style={[NewStyles.rowWrapper, styles.header]}>
                <Text style={NewStyles.title10}>{title || t('Podcasts')}</Text>
                <Pressable onPress={openAll} style={[styles.moreButton, NewStyles.row]} accessibilityRole="button">
                    <Text style={[NewStyles.text10, { color: colors.primary }]}>{t('See more')}</Text>
                    <Ionicons
                        name={langIsRTL(lang) ? 'chevron-back' : 'chevron-forward'}
                        size={17}
                        color={colors.primary}
                    />
                </Pressable>
            </View>

            <FlatList
                horizontal
                inverted={langIsRTL(lang)}
                data={podcasts}
                renderItem={renderPodcast}
                keyExtractor={item => String(item?.id)}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.list}
                initialNumToRender={5}
                maxToRenderPerBatch={5}
                windowSize={3}
            />
        </View>
    );
};

export default PodcastsHome;

const styles = StyleSheet.create({
    section: { marginTop: 14, marginBottom: 8 },
    header: { marginBottom: 12, paddingHorizontal: 10, alignItems: 'center' },
    moreButton: { alignItems: 'center', gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
    list: { paddingHorizontal: 10, paddingVertical: 3, gap: 12 },
    card: { width: 150, alignItems: 'center', gap: 8 },
    cover: { width: 150, height: 150, borderRadius: 5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    image: { width: '100%', height: '100%' },
    podcastTitle: { textAlign: 'center' },
});
