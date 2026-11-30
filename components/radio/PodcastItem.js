import React, { memo, useMemo } from 'react';
import {
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { resolveDlUrl } from '../../services/URL';

const PodcastItem = ({ podcast, onPress }) => {
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);
    const imageUrl = resolveDlUrl(podcast?.image_url);

    return (
        <TouchableOpacity
            activeOpacity={0.82}
            disabled={!onPress}
            onPress={() => onPress?.(podcast)}
            style={[style.container, NewStyles.border10]}
        >
            <View style={[NewStyles.row, style.row]}>
                <View style={[style.imageContainer, NewStyles.border8]}>
                    {imageUrl ? (
                        <Image
                            source={{ uri: imageUrl }}
                            style={style.image}
                            resizeMode="cover"
                        />
                    ) : (
                        <View style={[style.imagePlaceholder, NewStyles.center]}>
                            <Ionicons name="mic-outline" size={27} color={colors.textMuted} />
                        </View>
                    )}
                </View>

                <View style={style.content}>
                    <Text style={NewStyles.title10} numberOfLines={1}>
                        {podcast?.title}
                    </Text>

                    {!!podcast?.short_description && (
                        <Text style={[NewStyles.text3, style.description]} numberOfLines={1}>
                            {podcast.short_description}
                        </Text>
                    )}

                    <View style={[NewStyles.row, style.information]}>
                        <View style={[NewStyles.row, style.informationItem]}>
                            <Ionicons name="time-outline" size={14} color={colors.primary} />
                            <Text style={[NewStyles.text3, style.metaText]}>
                                {formatDuration(podcast?.duration)}
                            </Text>
                        </View>

                        <View style={[NewStyles.row, style.informationItem]}>
                            <Ionicons name="headset-outline" size={14} color={colors.primary} />
                            <Text style={[NewStyles.text3, style.metaText]}>
                                {formatCount(podcast?.play_count, lang)}
                            </Text>
                        </View>

                        <View style={[NewStyles.row, style.informationItem]}>
                            <Ionicons name="heart-outline" size={14} color={colors.primary} />
                            <Text style={[NewStyles.text3, style.metaText]}>
                                {formatCount(podcast?.like_count, lang)}
                            </Text>
                        </View>
                    </View>
                </View>

                {onPress ? (
                    <Ionicons
                        name={langIsRTL(lang) ? 'chevron-back' : 'chevron-forward'}
                        size={19}
                        color={colors.textMuted}
                    />
                ) : null}
            </View>
        </TouchableOpacity>
    );
};

export default memo(PodcastItem);

const formatDuration = seconds => {
    const totalSeconds = Number(seconds ?? 0);

    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
        return '۰۰:۰۰';
    }

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const remainingSeconds = Math.floor(totalSeconds % 60);
    const value = hours > 0
        ? String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') + ':' + String(remainingSeconds).padStart(2, '0')
        : String(minutes).padStart(2, '0') + ':' + String(remainingSeconds).padStart(2, '0');

    return String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
};

const formatCount = (count, lang) => {
    const number = Number(count ?? 0);
    return Number.isFinite(number) ? number.toLocaleString(lang || 'fa') : '۰';
};

const makeLocalStyles = colors => StyleSheet.create({
    container: {
        padding: 10,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    row: {
        flex: 1,
        gap: 12,
    },
    imageContainer: {
        width: 68,
        height: 68,
        overflow: 'hidden',
        backgroundColor: colors.inputBackground,
    },
    image: {
        width: '100%',
        height: '100%',
    },
    imagePlaceholder: {
        width: '100%',
        height: '100%',
    },
    content: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
        gap: 4,
    },
    description: {
        lineHeight: 19,
    },
    information: {
        gap: 12,
        marginTop: 3,
        flexWrap: 'wrap',
    },
    informationItem: {
        gap: 4,
    },
    metaText: {
        fontSize: 11,
    },
});
