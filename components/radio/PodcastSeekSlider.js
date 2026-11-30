import React, { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';

const normalizeSeconds = value => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
};

const formatTime = value => {
    const totalSeconds = Math.floor(normalizeSeconds(value));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const pad = number => String(number).padStart(2, '0');

    return hours > 0
        ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
        : `${pad(minutes)}:${pad(seconds)}`;
};

/**
 * اسلایدر قابل Drag برای جلو و عقب بردن پادکست.
 * هنگام Drag، مقدار onProgress پلیر روی دست کاربر نمی‌پرد.
 */
const PodcastSeekSlider = ({
    currentTime = 0,
    duration = 0,
    onSeek,
    disabled = false,
    minimumTrackTintColor = '#FF9CA6',
    maximumTrackTintColor = 'rgba(153,153,153,0.35)',
    thumbTintColor = '#FF9CA6',
    textColor = '#999999',
}) => {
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
        const target = Math.max(
            0,
            Math.min(normalizeSeconds(value), safeDuration),
        );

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
                minimumTrackTintColor={minimumTrackTintColor}
                maximumTrackTintColor={maximumTrackTintColor}
                thumbTintColor={thumbTintColor}
                onSlidingStart={() => setDragging(true)}
                onValueChange={setDraftTime}
                onSlidingComplete={handleSlidingComplete}
            />

            <View style={styles.timeRow}>
                <Text style={[styles.time, { color: textColor }]}> 
                    {formatTime(draftTime)}
                </Text>

                <Text style={[styles.time, { color: textColor }]}> 
                    {formatTime(safeDuration)}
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
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: -4,
    },
    time: {
        fontSize: 12,
        fontFamily: 'iransans',
    },
});
