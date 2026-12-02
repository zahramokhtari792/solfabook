import React, { memo, useMemo } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles } from '../../styles/NewStyles';
import { formatJalaliDate } from '../../helpers/Common';
import { resolveDlUrl } from '../../services/URL';
import { usePodcastPlayCount } from '../../providers/GlobalAudioProvider';

const PodcastItem = ({ podcast, onPress }) => {
    const { i18n, t } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const styles = useMemo(() => makeStyles(colors), [colors]);
    const playCount = usePodcastPlayCount(podcast?.id, podcast?.play_count);
    const image = podcast?.local_image_uri || resolveDlUrl(podcast?.image_url);
    const publishedDate = formatJalaliDate(podcast?.published_at, lang);

    return (
        <TouchableOpacity
            activeOpacity={0.78}
            disabled={!onPress}
            onPress={() => onPress?.(podcast)}
            style={[styles.item, NewStyles.row]}
            accessibilityRole="button"
            accessibilityLabel={`${t('Play podcast')}: ${podcast?.title ?? ''}`}
        >
            <View style={[styles.coverFrame, NewStyles.border8]}>
                {image ? (
                    <Image source={{ uri: image }} style={styles.cover} resizeMode="cover" />
                ) : (
                    <View style={[styles.cover, styles.placeholder, NewStyles.center]}>
                        <Ionicons name="headset-outline" size={27} color={colors.textMuted} />
                    </View>
                )}
            </View>

            <View style={styles.details}>
                <Text style={[NewStyles.title10, styles.title]} numberOfLines={2}>
                    {podcast?.title}
                </Text>
                <View style={[NewStyles.row, styles.metadata]}>
                    {publishedDate ? (
                        <View style={[NewStyles.row, styles.metaItem]}>
                            <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
                            <Text style={[NewStyles.text3, styles.metaText]}>{publishedDate}</Text>
                        </View>
                    ) : null}
                    <View style={[NewStyles.row, styles.metaItem]}>
                        <Ionicons name="time-outline" size={13} color={colors.textMuted} />
                        <Text style={[NewStyles.text3, styles.metaText]}>{formatDuration(podcast?.duration, lang)}</Text>
                    </View>
                    <View style={[NewStyles.row, styles.metaItem]}>
                        <Ionicons name="headset-outline" size={13} color={colors.textMuted} />
                        <Text style={[NewStyles.text3, styles.metaText]}>{formatCount(playCount, lang)}</Text>
                    </View>
                </View>
                {!!podcast?.short_description ? (
                    <Text style={[NewStyles.text3, styles.description]} numberOfLines={1}>
                        {podcast.short_description}
                    </Text>
                ) : null}
            </View>

            <View style={[styles.play, NewStyles.center]}>
                <Ionicons name="play" size={17} color={colors.textSecondary} />
            </View>
        </TouchableOpacity>
    );
};

export default memo(PodcastItem);

const formatDuration = (seconds, lang = 'fa') => {
    const value = Number(seconds ?? 0);
    if (!Number.isFinite(value) || value <= 0) return lang === 'fa' ? '۰۰:۰۰' : lang === 'ar' ? '٠٠:٠٠' : '00:00';
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const secondsLeft = Math.floor(value % 60);
    const formatted = hours
        ? String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') + ':' + String(secondsLeft).padStart(2, '0')
        : String(minutes).padStart(2, '0') + ':' + String(secondsLeft).padStart(2, '0');
    const language = String(lang).toLowerCase().split('-')[0];
    const digits = language === 'fa' ? '۰۱۲۳۴۵۶۷۸۹' : language === 'ar' ? '٠١٢٣٤٥٦٧٨٩' : null;
    return digits ? formatted.replace(/\d/g, digit => digits[Number(digit)]) : formatted;
};

const formatCount = (value, lang) => {
    const count = Number(value ?? 0);
    return Number.isFinite(count) ? count.toLocaleString(lang || 'fa') : (lang === 'fa' ? '۰' : lang === 'ar' ? '٠' : '0');
};



const makeStyles = colors => StyleSheet.create({
    item: {
        minHeight: 104,  
        gap: 14,
        paddingVertical: 10,
        paddingHorizontal: 2,
    },
    coverFrame: {
        width: 84,
        height: 84, 
    },
    cover: { width: '100%', height: '100%' },
    placeholder: { backgroundColor: colors.inputBackground },
    details: { flex: 1, minWidth: 0, gap: 7 },
    title: { fontSize: 14, lineHeight: 21 },
    metadata: { flexWrap: 'wrap', gap: 10 },
    metaItem: { alignItems: 'center', gap: 4 },
    metaText: { color: colors.textMuted, fontSize: 11 },
    description: { color: colors.textSecondary, fontSize: 12 },
    play: {
        width: 34,
        height: 34,
        borderRadius: 17,
        borderWidth: 1.5,
        borderColor: colors.textMuted,
        marginHorizontal: 3,
    },
});
