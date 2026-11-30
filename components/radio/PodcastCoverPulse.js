import React, {
    memo,
    useEffect,
    useMemo,
    useRef,
} from 'react';
import {
    Animated,
    Easing,
    StyleSheet,
    View,
} from 'react-native';

const PULSE_DURATION = 2400;
const PULSE_DELAYS = [0, 720, 1440];

const PodcastCoverPulse = ({
    size,
    coverSize,
    color,
    isPlaying,
}) => {
    const progresses = useRef(
        PULSE_DELAYS.map(
            () => new Animated.Value(0),
        ),
    ).current;

    const loopRefs = useRef([]);
    const delayRefs = useRef([]);

    const pulseDiameter = useMemo(
        () => Math.min(
            coverSize + 26,
            size,
        ),
        [coverSize, size],
    );

    useEffect(() => {
        loopRefs.current.forEach(
            animation => animation?.stop?.(),
        );

        delayRefs.current.forEach(timer => {
            if (timer) {
                clearTimeout(timer);
            }
        });

        loopRefs.current = [];
        delayRefs.current = [];

        progresses.forEach(progress => {
            progress.stopAnimation();
        });

        if (!isPlaying) {
            progresses.forEach(progress => {
                Animated.timing(progress, {
                    toValue: 0,
                    duration: 180,
                    easing: Easing.out(
                        Easing.ease,
                    ),
                    useNativeDriver: true,
                }).start();
            });

            return undefined;
        }

        progresses.forEach((progress, index) => {
            progress.setValue(0);

            const startLoop = () => {
                const loop = Animated.loop(
                    Animated.timing(progress, {
                        toValue: 1,
                        duration: PULSE_DURATION,
                        easing: Easing.out(
                            Easing.quad,
                        ),
                        useNativeDriver: true,
                    }),
                    {
                        resetBeforeIteration: true,
                    },
                );

                loopRefs.current[index] = loop;
                loop.start();
            };

            const delay = PULSE_DELAYS[index];

            if (delay === 0) {
                startLoop();
                return;
            }

            delayRefs.current[index] = setTimeout(
                startLoop,
                delay,
            );
        });

        return () => {
            loopRefs.current.forEach(
                animation => animation?.stop?.(),
            );

            delayRefs.current.forEach(timer => {
                if (timer) {
                    clearTimeout(timer);
                }
            });
        };
    }, [
        isPlaying,
        progresses,
    ]);

    return (
        <View
            pointerEvents="none"
            style={[
                styles.container,
                {
                    width: size,
                    height: size,
                },
            ]}
        >
            <View
                style={[
                    styles.staticHalo,
                    {
                        width: pulseDiameter + 18,
                        height: pulseDiameter + 18,
                        borderRadius:
                            (pulseDiameter + 18) / 2,
                        backgroundColor: color,
                    },
                ]}
            />

            {progresses.map((progress, index) => (
                <Animated.View
                    key={index}
                    style={[
                        styles.pulse,
                        {
                            width: pulseDiameter,
                            height: pulseDiameter,
                            borderRadius:
                                pulseDiameter / 2,
                            backgroundColor: color,
                            opacity: progress.interpolate({
                                inputRange: [
                                    0,
                                    0.12,
                                    0.72,
                                    1,
                                ],
                                outputRange: [
                                    0,
                                    0.2 - index * 0.025,
                                    0.06,
                                    0,
                                ],
                            }),
                            transform: [
                                {
                                    scale:
                                        progress.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: [
                                                1,
                                                1.34 +
                                                    index *
                                                        0.035,
                                            ],
                                        }),
                                },
                            ],
                        },
                    ]}
                />
            ))}
        </View>
    );
};

export default memo(PodcastCoverPulse);

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
    },

    staticHalo: {
        position: 'absolute',
        opacity: 0.08,
    },

    pulse: {
        position: 'absolute',
    },
});
