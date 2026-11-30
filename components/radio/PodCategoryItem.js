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
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { resolveDlUrl } from '../../services/URL';

const PodCategoryItem = ({ category, onPress }) => {
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);
    const imageUrl = resolveDlUrl(category?.image_url);
    const podcastCount = category?.podcasts_count ?? category?.podcast_count;

    return (
        <Pressable
            onPress={() => onPress?.(category)}
            style={[style.container, NewStyles.border10, NewStyles.row]}
            accessibilityRole="button"
            accessibilityLabel={category?.title}
        >
            <View style={[style.imageContainer, NewStyles.border8]}>
                {imageUrl ? (
                    <Image source={{ uri: imageUrl }} style={style.image} resizeMode="cover" />
                ) : (
                    <View style={[style.placeholder, NewStyles.center]}>
                        <Ionicons name="headset-outline" size={26} color={colors.textMuted} />
                    </View>
                )}
            </View>

            <View style={style.content}>
                <Text style={NewStyles.title10} numberOfLines={2}>
                    {category?.title}
                </Text>
                {podcastCount !== null && podcastCount !== undefined ? (
                    <Text style={[NewStyles.text3, style.count]}>
                        {Number(podcastCount).toLocaleString(lang)} پادکست
                    </Text>
                ) : null}
            </View>

            <Ionicons
                name={langIsRTL(lang) ? 'chevron-back' : 'chevron-forward'}
                size={19}
                color={colors.textMuted}
            />
        </Pressable>
    );
};

export default memo(PodCategoryItem);

const makeLocalStyles = colors => StyleSheet.create({
    container: {
        width: '100%',
        minHeight: 84,
        padding: 10,
        gap: 12,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    imageContainer: {
        width: 62,
        height: 62,
        overflow: 'hidden',
        backgroundColor: colors.inputBackground,
    },
    image: {
        width: '100%',
        height: '100%',
    },
    placeholder: {
        width: '100%',
        height: '100%',
    },
    content: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
    count: {
        fontSize: 12,
    },
});
