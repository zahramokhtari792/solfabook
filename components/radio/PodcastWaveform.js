import React, {
    memo,
    useEffect,
    useMemo,
    useState,
} from 'react';
import {
    Pressable,
    StyleSheet,
    View,
} from 'react-native';
import {
    Canvas,
    RoundedRect,
    useClock,
} from '@shopify/react-native-skia';
import {
    useDerivedValue,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

const BAR_COUNT = 38;
const CANVAS_HEIGHT = 48;
const BAR_WIDTH = 3;

const PodcastWaveform = ({
    currentTime,
    duration,
    isPlaying,
    onSeek,
    colorPallet,
}) => {
    const [width, setWidth] = useState(0);
    const clock = useClock();
    const activity = useSharedValue(isPlaying ? 1 : 0);

    useEffect(() => {
        activity.value = withTiming(isPlaying ? 1 : 0, {
            duration: 320,
        });
    }, [activity, isPlaying]);

    const bars = useMemo(
        () => Array.from({ length: BAR_COUNT }, (_, index) => {
            const waveOne = Math.sin(index * 0.82) * 8;
            const waveTwo = Math.cos(index * 0.37) * 5;

            return Math.max(9, 22 + waveOne + waveTwo);
        }),
        [],
    );

    const progress = duration > 0
        ? Math.min(Math.max(currentTime / duration, 0), 1)
        : 0;

    const activeBars = Math.round(progress * BAR_COUNT);
    const gap = width > 0
        ? Math.max((width - BAR_COUNT * BAR_WIDTH) / (BAR_COUNT - 1), 2)
        : 2;

    const handleSeek = event => {
        if (!width || !duration) {
            return;
        }

        const position = event?.nativeEvent?.locationX ?? 0;
        const ratio = Math.min(Math.max(position / width, 0), 1);

        onSeek?.(ratio * duration);
    };

    return (
        <Pressable
            onPress={handleSeek}
            onLayout={event => setWidth(event.nativeEvent.layout.width)}
            style={style.container}
        >
            {width > 0 && (
                <Canvas style={style.canvas}>
                    {bars.map((baseHeight, index) => (
                        <WaveBar
                            key={index}
                            index={index}
                            x={index * (BAR_WIDTH + gap)}
                            baseHeight={baseHeight}
                            active={index < activeBars}
                            clock={clock}
                            activity={activity}
                            colorPallet={colorPallet}
                        />
                    ))}
                </Canvas>
            )}
        </Pressable>
    );
};

const WaveBar = ({
    index,
    x,
    baseHeight,
    active,
    clock,
    activity,
    colorPallet,
}) => {
    const height = useDerivedValue(() => {
        const pulse = Math.sin(clock.value / 150 + index * 0.62) * 2.7;

        return Math.max(7, baseHeight + activity.value * pulse);
    });

    const y = useDerivedValue(() => (
        (CANVAS_HEIGHT - height.value) / 2
    ));

    return (
        <RoundedRect
            x={x}
            y={y}
            width={BAR_WIDTH}
            height={height}
            r={BAR_WIDTH / 2}
            color={
                active
                    ? colorPallet.themeColor0.bgColor(0.95)
                    : colorPallet.themeColor3.bgColor(0.26)
            }
        />
    );
};

export default memo(PodcastWaveform);

const style = StyleSheet.create({
    container: {
        width: '100%',
        height: CANVAS_HEIGHT,
        justifyContent: 'center',
    },

    canvas: {
        width: '100%',
        height: CANVAS_HEIGHT,
    },
});
