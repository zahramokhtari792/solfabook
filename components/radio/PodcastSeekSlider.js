import React, { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles } from '../../styles/NewStyles';

const normalizeSeconds = value => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
};

const formatTime = (value, lang) => {
    const totalSeconds = Math.floor(normalizeSeconds(value));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = number => String(number).padStart(2, '0');
    const formatted = hours > 0
        ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
        : `${pad(minutes)}:${pad(seconds)}`;
    const language = String(lang || 'en').toLowerCase().split('-')[0];
    const digits = language === 'fa'
        ? '۰۱۲۳۴۵۶۷۸۹'
        : language === 'ar'
            ? '٠١٢٣٤٥٦٧٨٩'
            : null;
    return digits
        ? formatted.replace(/\\d/g, digit => digits[Number(digit)])
        : formatted;
};

/**
 * Draggable podcast seek control. Keeps the draft position stable while the user drags.
 */
const PodcastSeekSlider = ({
    currentTime = 0,
    duration = 0,
    onSeek,
    disabled = false,
    minimumTrackTintColor,
    maximumTrackTintColor,
    thumbTintColor,
    textColor,
}) => {
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const safeDuration = normalizeSeconds(duration);
    const safeCurrentTime = Math.min(
        normalizeSeconds(currentTime),
        safeDuration || Number.MAX_SAFE_INTEGER,
    );

    const [dragging, setDragging] = useState(false);
    const [draftTime, setDraftTime] = useState(safeCurrentTime);

    useEffect(() => {
        if (!dragging) {
            setDraftTime(safeCurrentTime);
        }
    }, [dragging, safeCurrentTime]);

    const handleSlidingComplete = value => {
        const target = Math.max(0, Math.min(normalizeSeconds(value), safeDuration));
        setDraftTime(target);
        setDragging(false);
        onSeek?.(target);
    };

    return (
        <View style={styles.container}>
            <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={safeDuration > 0 ? safeDuration : 1}
                value={safeDuration > 0 ? draftTime : 0}
                disabled={disabled || safeDuration <= 0}
                step={0.1}
                minimumTrackTintColor={minimumTrackTintColor || colors.primary}
                maximumTrackTintColor={maximumTrackTintColor || colors.border}
                thumbTintColor={thumbTintColor || colors.primary}
                onSlidingStart={() => setDragging(true)}
                onValueChange={setDraftTime}
                onSlidingComplete={handleSlidingComplete}
            />

            <View style={[NewStyles.rowWrapper, styles.timeRow]}>
                <Text style={[NewStyles.text3, styles.time, textColor ? { color: textColor } : null]}>
                    {formatTime(draftTime, lang)}
                </Text>
                <Text style={[NewStyles.text3, styles.time, textColor ? { color: textColor } : null]}>
                    {formatTime(safeDuration, lang)}
                </Text>
            </View>
        </View>
    );
};

export default memo(PodcastSeekSlider);

const styles = StyleSheet.create({
    container: {
        width: '100%',
    },
    slider: {
        width: '100%',
        height: 38,
    },
    timeRow: {
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: -4,
    },
    time: {
        fontSize: 12,
    },
});
