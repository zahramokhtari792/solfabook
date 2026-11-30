import React, { memo, useMemo } from 'react';
import {
    ActivityIndicator,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { getThemeColors } from '../../theme/Color';
import { makeStylesByGender } from '../../styles/NewStyles';
import { useGlobalAudio } from '../../providers/GlobalAudioProvider';
import { imageUriDl } from '../../services/URL';

const GlobalAudioMiniPlayer = ({ bottomOffset = 90, onOpen, visible = true }) => {
    const insets = useSafeAreaInsets();

    const user = useSelector(state => state?.user?.data);

    const NewStyles = useMemo(() => makeStylesByGender(user?.gender, 'fa'), [user?.gender]);

    const colorPallet = useMemo(() => getThemeColors(user?.gender), [user?.gender]);

    const style = useMemo(() => makeLocalStyles(colorPallet), [colorPallet]);

    const { currentPodcast, paused, buffering, currentTime, duration, togglePlayback, closePlayer } = useGlobalAudio();

    if (!currentPodcast || !visible || !user) {
        return null;
    }

    const progress = duration > 0 ? Math.min(Math.max(currentTime / duration, 0), 1) : 0;

    return (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill,]}>
            <View
                style={[
                    style.container,
                    NewStyles.border100,
                    NewStyles.shadow,
                    { bottom: insets.bottom + bottomOffset },
                ]}
            >
                <View style={style.progressTrack}>
                    <View
                        style={[
                            style.progressValue,
                            { width: `${progress * 100}%` },
                        ]}
                    />
                </View>

                <TouchableOpacity
                    activeOpacity={0.85}
                    style={[
                        NewStyles.row,
                        style.content,
                    ]}
                    onPress={() =>
                        onOpen?.(currentPodcast)
                    }
                    disabled={!onOpen}
                >
                    <View style={[NewStyles.center, NewStyles.shadow, NewStyles.border100, { elevation: 10, shadowColor: colorPallet.themeColor0.bgColor(1) }]}>
                        <Image
                            source={{
                                uri: resolveMediaUrl(currentPodcast?.image_url),
                            }}
                            style={[
                                style.image,
                                NewStyles.border100,
                            ]}
                        />
                    </View>

                    <View style={style.textContainer}>
                        <Text style={[NewStyles.title, { color: colorPallet.themeColor16.bgColor(1) }]} numberOfLines={1}> {currentPodcast?.title} </Text>

                        <Text style={[NewStyles.text3, style.category,]} numberOfLines={1}> {currentPodcast?.category?.title} </Text>
                    </View>

                    <TouchableOpacity
                        style={[style.controlButton, NewStyles.center, NewStyles.border100]}
                        onPress={event => { event?.stopPropagation?.(); togglePlayback(); }}
                    >
                        {buffering ? (
                            <ActivityIndicator size="small" color={colorPallet.themeColor4.bgColor(1)} />
                        ) : (
                            <Ionicons name={paused ? 'play' : 'pause'} size={20} color={colorPallet.themeColor4.bgColor(1)} />
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            style.closeButton,
                            NewStyles.center,
                        ]}
                        onPress={event => {
                            event?.stopPropagation?.();
                            closePlayer();
                        }}
                    >
                        <Ionicons
                            name="close"
                            size={21}
                            color={colorPallet
                                .themeColor3
                                .bgColor(1)}
                        />
                    </TouchableOpacity>
                </TouchableOpacity>
            </View>
        </View>
    );
};

const resolveMediaUrl = value => {
    const normalizedValue = String(value ?? '').trim();

    if (!normalizedValue) {
        return '';
    }

    if (/^https?:\/\//i.test(normalizedValue)) {
        return normalizedValue;
    }

    return `${imageUriDl}/${normalizedValue.replace(/^\/+/, '')}`;
};

export default memo(GlobalAudioMiniPlayer);

const makeLocalStyles = colorPallet =>
    StyleSheet.create({
        container: {
            width: '90%',
            // minHeight: 68,
            position: 'absolute',
            alignSelf: 'center',
            overflow: 'hidden',
            backgroundColor: colorPallet.themeColor17.bgColor(1),
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colorPallet.themeColor3.bgColor(0.2),
        },

        progressTrack: {
            width: '100%',
            height: 2,
            backgroundColor: colorPallet.themeColor3.bgColor(0.18),
        },

        progressValue: {
            height: 2,
            backgroundColor: colorPallet.themeColor16.bgColor(1),
        },

        content: {
            minHeight: 66,
            paddingHorizontal: 8,
            gap: 9,
        },

        image: {
            width: 48,
            height: 48,
        },

        textContainer: {
            flex: 1,
            gap: 2,
        },

        category: {
            fontSize: 10,
        },

        controlButton: {
            width: 39,
            height: 39,
            backgroundColor: colorPallet.themeColor16.bgColor(1),
        },

        closeButton: {
            width: 28,
            height: 42,
        },
    });
