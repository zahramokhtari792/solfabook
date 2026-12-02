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
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useNewStyles } from '../../styles/NewStyles';
import { useGlobalAudio } from '../../providers/GlobalAudioProvider';
import { resolveDlUrl } from '../../services/URL';

const GlobalAudioMiniPlayer = ({ bottomOffset = 90, onOpen, visible = true }) => {
    const insets = useSafeAreaInsets();
    const { i18n, t } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);
    const { currentPodcast, paused, buffering, currentTime, duration, togglePlayback, closePlayer } = useGlobalAudio();

    if (!currentPodcast || !visible) return null;
    const progress = duration > 0 ? Math.min(Math.max(currentTime / duration, 0), 1) : 0;
    const imageUrl = currentPodcast?.local_image_uri || resolveDlUrl(currentPodcast?.image_url);

    return (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            <View style={[style.container, NewStyles.border10, NewStyles.shadow, { bottom: insets.bottom + bottomOffset }]}>
                <View style={style.progressTrack}>
                    <View style={[style.progressValue, { width: (progress * 100) + '%' }]} />
                </View>
                <View style={[NewStyles.row, style.content]}>
                    <TouchableOpacity
                        activeOpacity={0.85}
                        style={[NewStyles.row, style.details]}
                        onPress={() => onOpen?.(currentPodcast)}
                    >
                        {imageUrl ? <Image source={{ uri: imageUrl }} style={[style.image, NewStyles.border8]} /> : (
                            <View style={[style.image, style.placeholder, NewStyles.center, NewStyles.border8]}>
                                <Ionicons name="headset-outline" size={22} color={colors.textMuted} />
                            </View>
                        )}
                        <View style={style.textContainer}>
                            <Text style={NewStyles.title10} numberOfLines={1}>{currentPodcast?.title}</Text>
                            <Text style={NewStyles.text3} numberOfLines={1}>{currentPodcast?.category?.title || t('Podcast')}</Text>
                        </View>
                    </TouchableOpacity>
                    <TouchableOpacity style={[style.controlButton, NewStyles.center, NewStyles.border100]} onPress={togglePlayback}>
                        {buffering ? <ActivityIndicator size="small" color={colors.onPrimary} /> : (
                            <Ionicons name={paused ? 'play' : 'pause'} size={19} color={colors.onPrimary} />
                        )}
                    </TouchableOpacity>
                    <TouchableOpacity style={[style.closeButton, NewStyles.center]} onPress={closePlayer}>
                        <Ionicons name="close" size={20} color={colors.textMuted} />
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
};

export default memo(GlobalAudioMiniPlayer);

const makeLocalStyles = colors => StyleSheet.create({
    container: {
        width: '94%',
        position: 'absolute',
        alignSelf: 'center',
        overflow: 'hidden',
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    progressTrack: {
        width: '100%',
        height: 2,
        backgroundColor: colors.border,
    },
    progressValue: {
        height: 2,
        backgroundColor: colors.primary,
    },
    content: {
        minHeight: 66,
        paddingHorizontal: 9,
        gap: 9,
    },
    details: {
        flex: 1,
        minWidth: 0,
        gap: 9,
    },
    image: {
        width: 46,
        height: 46,
    },
    placeholder: {
        backgroundColor: colors.inputBackground,
    },
    textContainer: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    controlButton: {
        width: 38,
        height: 38,
        backgroundColor: colors.primary,
    },
    closeButton: {
        width: 28,
        height: 38,
    },
});
