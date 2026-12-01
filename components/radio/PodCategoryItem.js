import React, { memo, useMemo } from 'react';
import {
    Image,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles, langIsRTL, deviceWidth } from '../../styles/NewStyles';
import { resolveDlUrl } from '../../services/URL';

const PodCategoryItem = ({ category, onPress }) => {
    const { i18n, t } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);
    const imageUrl = resolveDlUrl(category?.image_url);
    const podcastCount = category?.podcasts_count ?? category?.podcast_count;

    return (
        <Pressable
            onPress={() => onPress?.(category)}
            style={[style.container, NewStyles.border10,]}
            accessibilityRole="button"
            accessibilityLabel={category?.title}
        >
            <View style={[style.imageContainer, NewStyles.border8, { width: deviceWidth * 0.45 }]}>
                {imageUrl ? (
                    <Image source={{ uri: imageUrl }} style={style.image} resizeMode="cover" />
                ) : (
                    <View style={[style.placeholder, NewStyles.center]}>
                        <Ionicons name="headset-outline" size={26} color={colors.textMuted} />
                    </View>
                )}
            </View>

            <View style={[style.content, { width: deviceWidth * 0.45, alignItems: "center", }]}>
                <Text style={[NewStyles.text10, { textAlign: "center", fontSize: 12, }]} numberOfLines={2}>
                    {category?.title}
                </Text>
                {podcastCount !== null && podcastCount !== undefined ? (
                    <Text style={[NewStyles.text3, style.count]}>
                        {t('radioPodcastCount', { count: Number(podcastCount), formattedCount: Number(podcastCount).toLocaleString(lang) })}
                    </Text>
                ) : null}
            </View>


        </Pressable>
    );
};

export default memo(PodCategoryItem);

const makeLocalStyles = colors => StyleSheet.create({
    container: {
        gap: 12,
    },
    imageContainer: {
        aspectRatio: 1,
        backgroundColor: colors.inputBackground,
    },
    image: {
        width: '100%',
        height: '100%',
        borderRadius: 5
    },
    placeholder: {
        width: '100%',
        height: '100%',
    },
    content: {
        gap: 3,
    },
    count: {
        fontSize: 12,
    },
});
