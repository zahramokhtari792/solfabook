import React, { memo, useMemo } from 'react';
import {
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSelector } from 'react-redux';
import { getThemeColors } from '../../theme/Color';
import { makeStylesByGender } from '../../styles/NewStyles';
import { imageUriDl } from '../../services/URL';

const PodcastItem = ({ podcast, onPress }) => {
    const user = useSelector(state => state?.user?.data);

    const NewStyles = useMemo(() => makeStylesByGender(user?.gender, 'fa'), [user?.gender]);

    const colorPallet = useMemo(() => getThemeColors(user?.gender), [user?.gender]);

    const style = useMemo(() => makeLocalStyles(colorPallet), [colorPallet]);

    const imageUrl = podcast?.image_url ? `${imageUriDl}/${podcast.image_url}` : null;

    return (
        <TouchableOpacity onPress={() => onPress?.(podcast)} style={[style.container, NewStyles.border10]}>
            <View style={[NewStyles.row, style.row]}>
                <View style={[style.imageContainer, NewStyles.border10]}>
                    {imageUrl ? (<Image source={{ uri: imageUrl }} style={style.image} resizeMode="cover" />) : (
                        <View style={[style.imagePlaceholder, NewStyles.center]}>
                            <Ionicons
                                name="mic-outline"
                                size={30}
                                color={colorPallet.themeColor3.bgColor(1)}
                            />
                        </View>
                    )}
                </View>

                <View style={style.content}>
                    <Text style={NewStyles.text} numberOfLines={1}> {podcast?.title} </Text>

                    <View style={[NewStyles.row, style.information]}>
                        <View style={[NewStyles.row, style.informationItem]}>
                            <Ionicons name="time-outline" size={14} color={colorPallet.themeColor0.bgColor(1)} />
                            <Text style={NewStyles.text}> {formatDuration(podcast?.duration)} </Text>
                        </View>

                        <View style={[NewStyles.row, style.informationItem,]}>
                            <Ionicons name="headset-outline" size={14} color={colorPallet.themeColor0.bgColor(1)} />

                            <Text style={NewStyles.text}> {formatCount(podcast?.play_count)} </Text>
                        </View>

                        <View style={[NewStyles.row, style.informationItem]}
                        >
                            <Ionicons
                                name="heart-outline"
                                size={14}
                                color={colorPallet.themeColor0.bgColor(1)}
                            />

                            <Text style={NewStyles.text}>
                                {formatCount(podcast?.like_count)}
                            </Text>
                        </View>
                    </View>
                </View>

                <Ionicons
                    name="chevron-back"
                    size={20}
                    color={colorPallet.themeColor0.bgColor(1)}
                />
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

    const value = hours > 0 ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}` : `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;

    return toPersianNumber(value);
};

const formatCount = count => {
    const number = Number(count ?? 0);

    if (!Number.isFinite(number)) {
        return '۰';
    }

    return toPersianNumber(
        number.toLocaleString('en-US'),
    );
};

const toPersianNumber = value =>
    String(value).replace(
        /\d/g,
        digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)],
    );

const makeLocalStyles = colorPallet =>
    StyleSheet.create({
        container: {
            padding: 10,
        },

        row: {
            flex: 1,
            gap: 10,
        },

        imageContainer: {
            width: 60,
            height: 60,
            overflow: 'hidden',
            position: 'relative',
            backgroundColor: colorPallet.themeColor3.bgColor(0.1),
        },

        image: {
            width: '100%',
            height: '100%',
        },

        imagePlaceholder: {
            width: '100%',
            height: '100%',
        },

        playIcon: {
            width: 30,
            height: 30,
            position: 'absolute',
            right: 6,
            bottom: 6,
            backgroundColor: colorPallet.themeColor0.bgColor(1),
        },

        content: {
            flex: 1,
            paddingVertical: 2,
        },

        description: {
            marginTop: 3,
            lineHeight: 20,
        },

        information: {
            gap: 12,
            marginTop: 6,
        },

        informationItem: {
            gap: 4,
        },
    });