import React, { useCallback, useMemo } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { imageUri } from '../../services/URL';

const resolveImageSource = value => {
    const path = String(value ?? '').trim();
    if (!path) return null;
    return { uri: /^https?:\/\//i.test(path) ? path : `${imageUri}/${path.replace(/^\/+/, '')}` };
};

const PodcastCategoriesHome = ({ data, title }) => {
    const navigation = useNavigation();
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const categories = useMemo(() => Array.isArray(data) ? data.slice(0, 5) : [], [data]);

    const openAll = useCallback(() => navigation.navigate('PodCategory'), [navigation]);
    const openCategory = useCallback(category => navigation.navigate('Podcasts', {
        categoryId: category?.id,
        categoryTitle: category?.title,
        image_url: category?.image_url,
    }), [navigation]);

    const renderCategory = useCallback(({ item }) => {
        const source = resolveImageSource(item?.image_url);
        return (
            <Pressable onPress={() => openCategory(item)} style={[styles.card, { backgroundColor: colors.surface }]} accessibilityRole="button">
                <View style={[styles.cover, { backgroundColor: colors.background }]}>
                    {source ? <Image source={source} style={styles.image} resizeMode="cover" /> : <Ionicons name="headset-outline" size={30} color={colors.textSecondary} />}
                </View>
                <Text style={[NewStyles.text10, styles.categoryTitle, { color: colors.text }]} numberOfLines={2}>{item?.title}</Text>
            </Pressable>
        );
    }, [NewStyles.text10, colors.background, colors.surface, colors.text, colors.textSecondary, openCategory]);

    return (
        <View style={styles.section}>
            <View style={[NewStyles.rowWrapper, styles.header]}>
                <Text style={NewStyles.title10}>{title || t('Podcasts')}</Text>
                <Pressable onPress={openAll} style={styles.moreButton} accessibilityRole="button">
                    <Text style={[NewStyles.text10, { color: colors.primary }]}>{t('See more')}</Text>
                    <Ionicons name={langIsRTL(lang) ? 'chevron-left' : 'chevron-right'} size={17} color={colors.primary} />
                </Pressable>
            </View>
            <FlatList
                horizontal
                inverted={langIsRTL(lang)}
                data={categories}
                renderItem={renderCategory}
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

export default PodcastCategoriesHome;

const styles = StyleSheet.create({
    section: { marginTop: 14, marginBottom: 8 },
    header: { marginBottom: 12, paddingHorizontal: 10, alignItems: 'center' },
    moreButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
    list: { paddingHorizontal: 10, paddingVertical: 3, gap: 12 },
    card: { width: 104, minHeight: 126, paddingHorizontal: 7, paddingVertical: 9, borderRadius: 13, alignItems: 'center', gap: 8 },
    cover: { width: 78, height: 78, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    image: { width: '100%', height: '100%' },
    categoryTitle: { textAlign: 'center', lineHeight: 19 },
});
