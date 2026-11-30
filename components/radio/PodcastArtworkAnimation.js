import React, { memo, useEffect, useMemo } from 'react';
import {
    Image,
    StyleSheet,
    View,
} from 'react-native';
import {
    BlurMask,
    Canvas,
    Circle,
    Group,
    useClock,
} from '@shopify/react-native-skia';
import {
    useDerivedValue,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

const PodcastArtworkAnimation = ({
    imageUrl,
    isPlaying,
    colorPallet,
    size = 300,
}) => {
    const clock = useClock();
    const activity = useSharedValue(isPlaying ? 1 : 0);

    useEffect(() => {
        activity.value = withTiming(isPlaying ? 1 : 0, {
            duration: 420,
        });
    }, [activity, isPlaying]);

    const center = size / 2;

    const outerRadius = useDerivedValue(() => {
        const pulse = (Math.sin(clock.value / 620) + 1) / 2;

        return size * 0.44 + activity.value * pulse * 5;
    });

    const middleRadius = useDerivedValue(() => {
        const pulse = (Math.sin(clock.value / 520 + 1.4) + 1) / 2;

        return size * 0.385 + activity.value * pulse * 4;
    });

    const innerRadius = useDerivedValue(() => {
        const pulse = (Math.sin(clock.value / 470 + 2.2) + 1) / 2;

        return size * 0.33 + activity.value * pulse * 3;
    });

    const glowOpacity = useDerivedValue(() => {
        const pulse = (Math.sin(clock.value / 650) + 1) / 2;

        return 0.16 + activity.value * (0.08 + pulse * 0.08);
    });

    const ringOpacity = useDerivedValue(() => (
        0.22 + activity.value * 0.2
    ));

    const artworkSize = useMemo(() => size * 0.69, [size]);

    return (
        <View style={[style.container, { width: size, height: size }]}> 
            <Canvas style={StyleSheet.absoluteFill}>
                <Group opacity={glowOpacity}>
                    <Circle
                        cx={center}
                        cy={center}
                        r={outerRadius}
                        color={colorPallet.themeColor0.bgColor(0.22)}
                    >
                        <BlurMask blur={18} style="normal" />
                    </Circle>
                </Group>

                <Group opacity={ringOpacity}>
                    <Circle
                        cx={center}
                        cy={center}
                        r={outerRadius}
                        color={colorPallet.themeColor0.bgColor(0.32)}
                        style="stroke"
                        strokeWidth={1.2}
                    />

                    <Circle
                        cx={center}
                        cy={center}
                        r={middleRadius}
                        color={colorPallet.themeColor0.bgColor(0.22)}
                        style="stroke"
                        strokeWidth={1}
                    />

                    <Circle
                        cx={center}
                        cy={center}
                        r={innerRadius}
                        color={colorPallet.themeColor1.bgColor(0.8)}
                        style="stroke"
                        strokeWidth={1}
                    />
                </Group>
            </Canvas>

            <View
                style={[
                    style.imageContainer,
                    {
                        width: artworkSize,
                        height: artworkSize,
                        borderRadius: artworkSize * 0.16,
                        backgroundColor: colorPallet.themeColor1.bgColor(0.65),
                        shadowColor: colorPallet.themeColor0.bgColor(0.4),
                    },
                ]}
            >
                {imageUrl ? (
                    <Image
                        source={{ uri: imageUrl }}
                        style={style.image}
                        resizeMode="cover"
                    />
                ) : null}
            </View>
        </View>
    );
};

export default memo(PodcastArtworkAnimation);

const style = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
    },

    imageContainer: {
        overflow: 'hidden',
        shadowOffset: {
            width: 0,
            height: 10,
        },
        shadowOpacity: 0.16,
        shadowRadius: 18,
        elevation: 7,
    },

    image: {
        width: '100%',
        height: '100%',
    },
});
