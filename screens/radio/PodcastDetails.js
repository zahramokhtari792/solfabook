import React, {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    ActivityIndicator,
    Animated,
    Easing,
    Platform,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../context/ThemeProvider';
import { useLoginModal } from '../../context/LoginProvider';
import {
    deviceWidth,
    langIsRTL,
    useNewStyles,
} from '../../styles/NewStyles';
import Loader from '../../components/Loader';
import BlankScreen from '../../components/BlankScreen';
import PodcastCoverPulse from '../../components/radio/PodcastCoverPulse';
import {
    getPodcastDetails,
    likePodcast,
    unlikePodcast,
} from '../../services/radioApi';
import { useGlobalAudio, usePodcastPlayCount } from '../../providers/GlobalAudioProvider';
import { imageUriDl, mainUri } from '../../services/URL';
import { useInternetStatus } from '../../hooks/useInternetStatus';
import { getDownloadedPodcast } from '../../services/podcastDownloads';
import PodcastDownloadButton from '../../components/radio/PodcastDownloadButton';

const IS_WEB = Platform.OS === 'web';


const COVER_SIZE = Math.min(
    deviceWidth * 0.62,
    285,
);

const COVER_PULSE_SIZE = COVER_SIZE + 110;
const COVER_ROTATION_DURATION = 18000;

const PodcastDetails = ({
    navigation,
    route,
}) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);

    const podcastId =
        route?.params?.podcastId ??
        route?.params?.podcast?.id;

    const onShare = async () => {
        try {
            await Share.share({ message: `${mainUri}/podcast/${podcastId}` });
        } catch {

        }
    };
    const token = useSelector(
        state => state?.auth?.token,
    );
    const { showModal: showLoginModal } = useLoginModal();

    const { colors } = useAppTheme();
    const online = useInternetStatus();
    const style = useMemo(() => makeLocalStyles(colors), [colors]);

    const isMounted = useRef(true);
    const detailsControllerRef = useRef(null);
    const adjacentControllerRef = useRef(null);
    const skipNextDetailsFetchRef = useRef(null);

    const [podcast, setPodcast] = useState(route?.params?.podcast ?? null);

    const [loading, setLoading] = useState(
        !route?.params?.podcast,
    );

    const [refreshing, setRefreshing] =
        useState(false);

    const [likeLoading, setLikeLoading] =
        useState(false);

    const [switchingPodcastDirection, setSwitchingPodcastDirection] =
        useState(null);

    const [sliderValue, setSliderValue] =
        useState(0);

    const [isSliding, setIsSliding] =
        useState(false);

    const isSlidingRef = useRef(false);
    const sliderRef = useRef(null);
    const sliderNativeValueRef = useRef(0);
    const sliderSeekLockRef = useRef(null);
    const sliderPodcastTransitionRef = useRef(null);

    const coverRotation = useRef(
        new Animated.Value(0),
    ).current;

    const coverRotationAnimationRef =
        useRef(null);

    const coverShouldRotateRef =
        useRef(false);

    const [sliderSeekOverride, setSliderSeekOverride] =
        useState(null);

    const [error, setError] = useState('');

    const {
        currentPodcast,
        currentMedia,
        paused,
        buffering,
        loaded,
        playbackTransition,
        currentTime,
        duration,
        playPodcast,
        togglePlayback,
        seekTo,
        isCurrentPodcast,
        updateCurrentPodcast,
    } = useGlobalAudio();

    // Keep the latest playback snapshot without making fetchDetails depend on
    // every playback-state update.
    const playbackSnapshotRef = useRef(null);
    playbackSnapshotRef.current = { currentPodcast, currentMedia, paused };

    const prepareSliderForPodcastTransition = useCallback(
        targetPodcastId => {
            const normalizedPodcastId = String(
                targetPodcastId ?? '',
            );

            isSlidingRef.current = false;
            sliderSeekLockRef.current = null;
            sliderPodcastTransitionRef.current = {
                podcastId: normalizedPodcastId,
                startedAt: Date.now(),
                confirmedSamples: 0,
            };
            sliderNativeValueRef.current = 0;

            sliderRef.current?.setNativeProps?.({
                value: 0,
            });

            setIsSliding(false);
            setSliderValue(0);
            setSliderSeekOverride(0);
        },
        [],
    );

    const isCurrent = isCurrentPodcast(
        podcast?.id,
    );

    const isPlaying = isCurrent && !paused;

    const stopCoverRotation = useCallback(() => {
        coverShouldRotateRef.current = false;
        coverRotationAnimationRef.current?.stop?.();
        coverRotation.stopAnimation();
    }, [coverRotation]);

    const startCoverRotation = useCallback(() => {
        if (coverShouldRotateRef.current) {
            return;
        }

        coverShouldRotateRef.current = true;

        coverRotation.stopAnimation(currentValue => {
            if (!coverShouldRotateRef.current) {
                return;
            }

            const normalizedValue =
                Number.isFinite(currentValue)
                    ? currentValue % 1
                    : 0;

            coverRotation.setValue(normalizedValue);

            const remainingDuration = Math.max(
                COVER_ROTATION_DURATION *
                (1 - normalizedValue),
                250,
            );

            const firstRotation = Animated.timing(
                coverRotation,
                {
                    toValue: 1,
                    duration: remainingDuration,
                    easing: Easing.linear,
                    useNativeDriver: true,
                },
            );

            coverRotationAnimationRef.current =
                firstRotation;

            firstRotation.start(({ finished }) => {
                if (
                    !finished ||
                    !coverShouldRotateRef.current
                ) {
                    return;
                }

                coverRotation.setValue(0);

                const loop = Animated.loop(
                    Animated.timing(coverRotation, {
                        toValue: 1,
                        duration:
                            COVER_ROTATION_DURATION,
                        easing: Easing.linear,
                        useNativeDriver: true,
                    }),
                    {
                        resetBeforeIteration: true,
                    },
                );

                coverRotationAnimationRef.current =
                    loop;

                loop.start();
            });
        });
    }, [coverRotation]);

    useEffect(() => {
        if (isPlaying) {
            startCoverRotation();
        } else {
            stopCoverRotation();
        }
    }, [
        isPlaying,
        startCoverRotation,
        stopCoverRotation,
    ]);

    useEffect(
        () => () => stopCoverRotation(),
        [stopCoverRotation],
    );

    const coverRotateStyle = {
        transform: [
            {
                rotate: coverRotation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [
                        '0deg',
                        '360deg',
                    ],
                }),
            },
        ],
    };

    const displayedCurrentTime =
        isCurrent
            ? currentTime
            : Number(
                podcast?.user_state?.progress ??
                0,
            );

    const displayedDuration =
        isCurrent
            ? duration
            : Number(podcast?.duration ?? 0);

    const currentData =
        isCurrent && currentPodcast
            ? {
                ...podcast,
                ...currentPodcast,
            }
            : podcast;

    const playCount = usePodcastPlayCount(currentData?.id, currentData?.play_count);

    const previousPodcastId = resolveAdjacentPodcastId(
        podcast,
        'previous',
    );

    const nextPodcastId = resolveAdjacentPodcastId(
        podcast,
        'next',
    );

    const fetchDetails = useCallback(
        async ({ isRefresh = false, autoPlay = false } = {}) => {
            if (!podcastId) {
                setLoading(false);
                setError(
                    t('Podcast details could not be loaded.'),
                );
                return;
            }

            detailsControllerRef.current?.abort();
            detailsControllerRef.current =
                new AbortController();

            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            setError('');

            try {
                let result;
                if (!online) {
                    result = await getDownloadedPodcast(podcastId);
                    if (!result) {
                        throw new Error(t('This podcast is not downloaded for offline listening.'));
                    }
                } else {
                    result = await getPodcastDetails({
                        podcastId,
                        token,
                        signal: detailsControllerRef.current.signal,
                    });
                    if (result?.id) {
                        const downloaded = await getDownloadedPodcast(result.id).catch(() => null);
                        if (downloaded?.local_audio_uri) {
                            result = {
                                ...result,
                                local_audio_uri: downloaded.local_audio_uri,
                                local_image_uri: downloaded.local_image_uri || null,
                            };
                        }
                    }
                }

                if (!isMounted.current) {
                    return;
                }

                setPodcast(result);

                const activePlayback = playbackSnapshotRef.current;
                if (
                    autoPlay &&
                    activePlayback?.currentMedia?.type === 'podcast' &&
                    !activePlayback.paused &&
                    activePlayback.currentPodcast?.id != null &&
                    String(activePlayback.currentPodcast.id) !== String(result?.id)
                ) {
                    playPodcast(result);
                }

                updateCurrentPodcast(
                    previousPodcast =>
                        previousPodcast?.id ===
                            result?.id
                            ? {
                                ...previousPodcast,
                                ...result,
                            }
                            : previousPodcast,
                );
            } catch (requestError) {
                if (
                    requestError?.code ===
                    'ERR_CANCELED' ||
                    requestError?.name ===
                    'CanceledError'
                ) {
                    return;
                }

                if (!isMounted.current) {
                    return;
                }

                setError(
                    !online
                        ? t('This podcast is not downloaded for offline listening.')
                        : t('Podcast details could not be loaded.'),
                );
            } finally {
                if (!isMounted.current) {
                    return;
                }

                setLoading(false);
                setRefreshing(false);
            }
        },
        [
            podcastId,
            token,
            online,
            updateCurrentPodcast,
            playPodcast,
            t,
        ],
    );

    const autoPlayRequestId = route?.params?.autoPlayRequestId;

    useEffect(() => {
        isMounted.current = true;

        const normalizedPodcastId = String(podcastId ?? '');
        const shouldSkipFetch =
            skipNextDetailsFetchRef.current === normalizedPodcastId;

        if (shouldSkipFetch) {
            skipNextDetailsFetchRef.current = null;
        } else {
            fetchDetails({ autoPlay: autoPlayRequestId != null });
        }

        return () => {
            isMounted.current = false;
            detailsControllerRef.current?.abort();
        };
    }, [autoPlayRequestId, fetchDetails, podcastId]);

    useEffect(() => () => {
        adjacentControllerRef.current?.abort();
    }, []);

    const handlePlayPress =
        useCallback(async () => {
            if (!currentData) {
                return;
            }

            const downloaded = await getDownloadedPodcast(currentData.id).catch(() => null);
            const podcastToPlay = downloaded?.local_audio_uri
                ? {
                    ...currentData,
                    local_audio_uri: downloaded.local_audio_uri,
                    local_image_uri: downloaded.local_image_uri || null,
                }
                : {
                    ...currentData,
                    local_audio_uri: null,
                    local_image_uri: null,
                };

            if (!online && !/^file:\/\//i.test(String(podcastToPlay.local_audio_uri || ''))) {
                setError(t('This podcast is not downloaded for offline listening.'));
                return;
            }

            if (isCurrent && (online || currentMedia?.isOffline)) {
                togglePlayback();
                return;
            }

            playPodcast(podcastToPlay);
        }, [
            currentData,
            currentMedia?.isOffline,
            isCurrent,
            online,
            playPodcast,
            t,
            togglePlayback,
        ]);

    const handleAdjacentPodcast = useCallback(
        async direction => {
            const targetPodcastId =
                direction === 'next'
                    ? nextPodcastId
                    : previousPodcastId;

            if (
                !targetPodcastId ||
                switchingPodcastDirection
            ) {
                return;
            }

            adjacentControllerRef.current?.abort();
            adjacentControllerRef.current = new AbortController();

            setSwitchingPodcastDirection(direction);
            setError('');

            try {
                let result;
                if (!online) {
                    result = await getDownloadedPodcast(targetPodcastId);
                    if (!result) {
                        throw new Error(t('This podcast is not downloaded for offline listening.'));
                    }
                } else {
                    result = await getPodcastDetails({
                        podcastId: targetPodcastId,
                        token,
                        signal: adjacentControllerRef.current.signal,
                    });
                    const downloaded = result?.id
                        ? await getDownloadedPodcast(result.id).catch(() => null)
                        : null;
                    if (downloaded?.local_audio_uri) {
                        result = {
                            ...result,
                            local_audio_uri: downloaded.local_audio_uri,
                            local_image_uri: downloaded.local_image_uri || null,
                        };
                    }
                }

                if (!isMounted.current || !result?.id) {
                    return;
                }

                prepareSliderForPodcastTransition(
                    result.id,
                );

                playPodcast(result, {
                    startAt: 0,
                    transition: {
                        fromPodcastId: podcast?.id,
                        reason: `manual-${direction}`,
                    },
                });

                setPodcast(result);

                skipNextDetailsFetchRef.current = String(result.id);

                navigation?.setParams?.({
                    podcastId: result.id,
                    podcast: result,
                });
            } catch (requestError) {
                if (
                    requestError?.code === 'ERR_CANCELED' ||
                    requestError?.name === 'CanceledError'
                ) {
                    return;
                }

                if (!isMounted.current) {
                    return;
                }

                setError(
                    t('The requested podcast could not be loaded.'),
                );
            } finally {
                if (isMounted.current) {
                    setSwitchingPodcastDirection(null);
                }
            }
        },
        [
            navigation,
            nextPodcastId,
            playPodcast,
            podcast?.id,
            prepareSliderForPodcastTransition,
            previousPodcastId,
            switchingPodcastDirection,
            token,
            online,
            t,
        ],
    );

    useLayoutEffect(() => {
        if (
            playbackTransition?.reason !== 'auto-next' ||
            !currentPodcast?.id ||
            !podcast?.id
        ) {
            return;
        }

        const isTransitionFromThisScreen =
            String(playbackTransition.fromPodcastId) ===
            String(podcast.id);

        const isTransitionToCurrentPodcast =
            String(playbackTransition.toPodcastId) ===
            String(currentPodcast.id);

        if (
            !isTransitionFromThisScreen ||
            !isTransitionToCurrentPodcast
        ) {
            return;
        }

        prepareSliderForPodcastTransition(
            currentPodcast.id,
        );

        setPodcast(currentPodcast);
        skipNextDetailsFetchRef.current = String(
            currentPodcast.id,
        );

        navigation?.setParams?.({
            podcastId: currentPodcast.id,
            podcast: currentPodcast,
        });
    }, [
        currentPodcast,
        navigation,
        playbackTransition?.nonce,
        playbackTransition?.reason,
        playbackTransition?.fromPodcastId,
        playbackTransition?.toPodcastId,
        podcast?.id,
        prepareSliderForPodcastTransition,
    ]);

    const handleLike = useCallback(
        async () => {
            if (
                !podcast?.id ||
                likeLoading
            ) {
                return;
            }

            // Liking a podcast is an authenticated action. Ask guests to sign in
            // before applying optimistic UI changes or calling the API.
            if (!token) {
                showLoginModal();
                return;
            }

            const previousPodcast = podcast;

            const wasLiked = Boolean(
                podcast?.user_state
                    ?.is_liked,
            );

            const previousCount = Number(
                podcast?.like_count ?? 0,
            );

            const optimisticPodcast = {
                ...podcast,
                like_count: Math.max(
                    previousCount +
                    (wasLiked ? -1 : 1),
                    0,
                ),
                user_state: {
                    ...podcast?.user_state,
                    is_liked: !wasLiked,
                },
            };

            setPodcast(optimisticPodcast);

            if (isCurrent) {
                updateCurrentPodcast(
                    optimisticPodcast,
                );
            }

            setLikeLoading(true);

            try {
                const result = wasLiked
                    ? await unlikePodcast({
                        podcastId: podcast.id,
                        token,
                    })
                    : await likePodcast({
                        podcastId: podcast.id,
                        token,
                    });

                if (!isMounted.current) {
                    return;
                }

                const finalPodcast = {
                    ...optimisticPodcast,
                    like_count:
                        result?.like_count ??
                        optimisticPodcast
                            .like_count,
                    user_state: {
                        ...optimisticPodcast
                            .user_state,
                        is_liked:
                            result?.is_liked ??
                            !wasLiked,
                    },
                };

                setPodcast(finalPodcast);

                if (isCurrent) {
                    updateCurrentPodcast(
                        finalPodcast,
                    );
                }
            } catch {
                if (!isMounted.current) {
                    return;
                }

                setPodcast(previousPodcast);

                if (isCurrent) {
                    updateCurrentPodcast(
                        previousPodcast,
                    );
                }
            } finally {
                if (isMounted.current) {
                    setLikeLoading(false);
                }
            }
        },
        [
            isCurrent,
            likeLoading,
            podcast,
            showLoginModal,
            token,
            updateCurrentPodcast,
        ],
    );

    const handlePodcastDownloaded = useCallback(record => {
        if (!record?.id) return;
        setPodcast(previous => previous && String(previous.id) === String(record.id)
            ? {
                ...previous,
                local_audio_uri: record.local_audio_uri,
                local_image_uri: record.local_image_uri || null,
            }
            : previous);
        updateCurrentPodcast(previous => previous && String(previous.id) === String(record.id)
            ? {
                ...previous,
                local_audio_uri: record.local_audio_uri,
                local_image_uri: record.local_image_uri || null,
            }
            : previous);
    }, [updateCurrentPodcast]);

    const canSeek =
        isCurrent &&
        loaded &&
        displayedDuration > 0;

    useEffect(() => {
        if (isSlidingRef.current) {
            return;
        }

        const maximumValue =
            displayedDuration > 0
                ? displayedDuration
                : 1;

        const podcastTransition =
            sliderPodcastTransitionRef.current;

        if (podcastTransition) {
            const targetPodcastId = String(
                podcastTransition.podcastId,
            );
            const pageHasTargetPodcast =
                String(podcast?.id ?? '') ===
                targetPodcastId;
            const playerHasTargetPodcast =
                String(currentPodcast?.id ?? '') ===
                targetPodcastId;
            const transitionAge =
                Date.now() -
                podcastTransition.startedAt;
            const isAtStart =
                displayedCurrentTime >= 0 &&
                displayedCurrentTime <= 1.5;

            if (
                pageHasTargetPodcast &&
                playerHasTargetPodcast &&
                loaded &&
                isAtStart
            ) {
                podcastTransition.confirmedSamples += 1;
            } else {
                podcastTransition.confirmedSamples = 0;
            }

            if (
                podcastTransition.confirmedSamples < 2 &&
                transitionAge < 12000
            ) {
                if (
                    Math.abs(
                        sliderNativeValueRef.current,
                    ) >= 0.01
                ) {
                    sliderNativeValueRef.current = 0;
                    sliderRef.current?.setNativeProps?.({
                        value: 0,
                    });
                }

                return;
            }

            sliderPodcastTransitionRef.current = null;
            setSliderSeekOverride(null);
        }

        const seekLock = sliderSeekLockRef.current;

        if (seekLock) {
            const target = Math.min(
                Math.max(seekLock.target, 0),
                maximumValue,
            );
            const distanceFromTarget = Math.abs(
                displayedCurrentTime - target,
            );
            const lockAge =
                Date.now() - seekLock.requestedAt;

            if (distanceFromTarget <= 1.25) {
                seekLock.confirmedSamples += 1;
            } else {
                seekLock.confirmedSamples = 0;
            }

            if (
                seekLock.confirmedSamples < 2 &&
                lockAge < 10000
            ) {
                if (
                    Math.abs(
                        target -
                        sliderNativeValueRef.current,
                    ) >= 0.05
                ) {
                    sliderNativeValueRef.current = target;
                    sliderRef.current?.setNativeProps?.({
                        value: target,
                    });
                }

                return;
            }

            sliderSeekLockRef.current = null;
            setSliderSeekOverride(null);
        }

        const nextValue = Math.min(
            Math.max(displayedCurrentTime, 0),
            maximumValue,
        );

        if (
            Math.abs(
                nextValue -
                sliderNativeValueRef.current,
            ) < 0.05
        ) {
            return;
        }

        sliderNativeValueRef.current = nextValue;
        sliderRef.current?.setNativeProps?.({
            value: nextValue,
        });
    }, [
        currentPodcast?.id,
        displayedCurrentTime,
        displayedDuration,
        loaded,
        podcast?.id,
    ]);

    useEffect(() => {
        sliderSeekLockRef.current = null;

        const activePodcastTransition =
            sliderPodcastTransitionRef.current;

        if (
            !activePodcastTransition ||
            String(activePodcastTransition.podcastId) !==
            String(podcast?.id ?? '')
        ) {
            setSliderSeekOverride(null);
        }
    }, [podcast?.id]);

    const displayedSliderTime = isSliding
        ? sliderValue
        : sliderSeekOverride ??
        displayedCurrentTime;

    const handleSlidingStart =
        useCallback(value => {
            if (!canSeek) {
                return;
            }

            isSlidingRef.current = true;
            sliderNativeValueRef.current = value;
            setIsSliding(true);
            setSliderValue(value);
        }, [canSeek]);

    const handleSliderChange =
        useCallback(value => {
            if (!isSlidingRef.current) {
                return;
            }

            setSliderValue(value);
        }, []);

    const handleSlidingComplete =
        useCallback(
            value => {
                const target = Math.min(
                    Math.max(Number(value) || 0, 0),
                    displayedDuration > 0
                        ? displayedDuration
                        : 0,
                );

                isSlidingRef.current = false;
                sliderSeekLockRef.current = {
                    target,
                    requestedAt: Date.now(),
                    confirmedSamples: 0,
                };
                sliderNativeValueRef.current = target;
                sliderRef.current?.setNativeProps?.({
                    value: target,
                });
                setSliderValue(target);
                setSliderSeekOverride(target);
                setIsSliding(false);

                if (canSeek) {
                    seekTo(target);
                } else {
                    sliderSeekLockRef.current = null;
                    setSliderSeekOverride(null);
                }
            },
            [
                canSeek,
                displayedDuration,
                seekTo,
            ],
        );

    if (loading && !podcast) {
        return <Loader />;
    }

    if (!podcast) {
        return (
            <SafeAreaView
                style={NewStyles.container}
                edges={{
                    top: 'off',
                    bottom: 'additive',
                }}
            >
                <BlankScreen />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'additive', bottom: 'additive' }}>
            <View style={[NewStyles.rowWrapper, style.header]}>


                <View style={[NewStyles.row, { gap: 5 }]}>
                    <TouchableOpacity style={[style.headerButton, NewStyles.center, NewStyles.border100]} onPress={handleLike} disabled={likeLoading}>
                        {likeLoading ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <Ionicons name={podcast?.user_state?.is_liked ? 'heart' : 'heart-outline'} size={22} color={colors.primary} />
                        )}
                    </TouchableOpacity>
                    {/* <TouchableOpacity
                        style={[
                            style.headerButton,
                            NewStyles.center,
                            NewStyles.border100,
                        ]}
                        onPress={() => { onShare() }}
                    >
                        <Ionicons
                            name={'share-social'}
                            size={22}
                            color={colors.primary}
                        />
                    </TouchableOpacity> */}
                </View>


                <TouchableOpacity
                    style={[
                        style.headerButton,
                        NewStyles.center,
                        NewStyles.border100,
                    ]}
                    onPress={() =>
                        navigation?.goBack()
                    }
                >
                    <Ionicons
                        name={langIsRTL(lang) ? "chevron-back" : "chevron-forward"}
                        size={22}
                        color={colors.primary}
                    />
                </TouchableOpacity>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={
                    false
                }
                contentContainerStyle={
                    style.content
                }
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() =>
                            fetchDetails({
                                isRefresh: true,
                            })
                        }
                        tintColor={colors.primary}
                        colors={[
                            colors.primary,
                        ]}
                    />
                }
            >
                <View style={style.coverArea}>
                    <View
                        pointerEvents="none"
                        style={style.pulseContainer}
                    >
                        <PodcastCoverPulse
                            size={COVER_PULSE_SIZE}
                            coverSize={COVER_SIZE}
                            color={colors.primary}
                            isPlaying={isPlaying}
                        />
                    </View>

                    <Animated.Image
                        source={{
                            uri: podcast?.local_image_uri || resolveMediaUrl(podcast?.image_url),
                        }}
                        style={[
                            style.cover,
                            coverRotateStyle,
                        ]}
                        resizeMode="cover"
                    />

                    <TouchableOpacity
                        style={[
                            style.coverPlayButton,
                            NewStyles.center,
                            NewStyles.border100,
                            NewStyles.shadow,
                        ]}
                        onPress={handlePlayPress}
                        activeOpacity={0.85}
                        accessibilityLabel={
                            isPlaying
                                ? t('Pause podcast')
                                : t('Play podcast')
                        }
                    >
                        {buffering && isCurrent ? (
                            <ActivityIndicator
                                color={colors.primary}
                            />
                        ) : (
                            <Ionicons
                                name={
                                    isPlaying
                                        ? 'pause'
                                        : 'play'
                                }
                                size={28}
                                color={colors.primary}
                                style={
                                    !isPlaying
                                        ? style.coverPlayIcon
                                        : null
                                }
                            />
                        )}
                    </TouchableOpacity>
                </View>

                <View style={style.information}>
                    <Text
                        style={[
                            NewStyles.heading,
                            style.title,
                        ]}
                    >
                        {podcast?.title}
                    </Text>
                    <Text style={[NewStyles.text, { fontSize: 11 }]}>
                        {podcast?.category?.title}
                    </Text>
                    {!!podcast?.short_description && (
                        <Text
                            style={[
                                NewStyles.text3,
                                style.shortDescription,
                            ]}
                        >
                            {
                                podcast.short_description
                            }
                        </Text>
                    )}

                    <PodcastDownloadButton
                        podcast={currentData || podcast}
                        onDownloaded={handlePodcastDownloaded}
                    />

                    <View
                        style={[
                            NewStyles.row,
                            style.stats,
                        ]}
                    >
                        <View
                            style={[
                                NewStyles.row,
                                style.statItem,
                            ]}
                        >
                            <Ionicons
                                name="headset-outline"
                                size={16}
                                color={colors.textMuted}
                            />

                            <Text style={NewStyles.text3}>
                                {formatNumber(
                                    playCount,
                                    lang,
                                )}
                            </Text>
                        </View>

                        <View
                            style={[
                                NewStyles.row,
                                style.statItem,
                            ]}
                        >
                            <Ionicons
                                name="heart-outline"
                                size={16}
                                color={colors.textMuted}
                            />

                            <Text style={NewStyles.text3}>
                                {formatNumber(
                                    currentData
                                        ?.like_count,
                                    lang,
                                )}
                            </Text>
                        </View>

                        <View
                            style={[
                                NewStyles.row,
                                style.statItem,
                            ]}
                        >
                            <Ionicons
                                name="time-outline"
                                size={16}
                                color={colors.textMuted}
                            />

                            <Text style={NewStyles.text3}>
                                {formatTime(
                                    Number(
                                        podcast
                                            ?.duration ??
                                        0,
                                    ),
                                    lang,
                                )}
                            </Text>
                        </View>
                    </View>
                </View>

                <View
                    style={[
                        style.player,
                        NewStyles.border15,
                    ]}
                >
                    <View
                        style={[
                            NewStyles.rowWrapper,
                            style.controls,
                        ]}
                    >
                        <TouchableOpacity
                            style={[
                                style.sideControl,
                                NewStyles.center,
                                NewStyles.border100,
                            ]}
                            onPress={() =>
                                handleAdjacentPodcast('previous')
                            }
                            disabled={
                                !previousPodcastId ||
                                Boolean(switchingPodcastDirection)
                            }
                            accessibilityLabel={t('Previous podcast')}
                        >
                            {switchingPodcastDirection === 'previous' ? (
                                <ActivityIndicator
                                    size="small"
                                    color={colors.primary}
                                />
                            ) : (
                                <Ionicons
                                    name={langIsRTL(lang) ? "play-skip-forward" : "play-skip-back"}
                                    size={21}
                                    color={
                                        previousPodcastId &&
                                            !switchingPodcastDirection
                                            ? colors.primary
                                            : colors.textMuted
                                    }
                                />
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                style.playButton,
                                NewStyles.center,
                                NewStyles.border100,
                                NewStyles.shadow,
                            ]}
                            onPress={
                                handlePlayPress
                            }
                        >
                            {buffering &&
                                isCurrent ? (
                                <ActivityIndicator
                                    color={colors.onPrimary}
                                />
                            ) : (
                                <Ionicons
                                    name={
                                        isPlaying
                                            ? 'pause'
                                            : 'play'
                                    }
                                    size={30}
                                    color={colors.onPrimary}
                                />
                            )}
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                style.sideControl,
                                NewStyles.center,
                                NewStyles.border100,
                            ]}
                            onPress={() =>
                                handleAdjacentPodcast('next')
                            }
                            disabled={
                                !nextPodcastId ||
                                Boolean(switchingPodcastDirection)
                            }
                            accessibilityLabel={t('Next podcast')}
                        >
                            {switchingPodcastDirection === 'next' ? (
                                <ActivityIndicator
                                    size="small"
                                    color={colors.primary}
                                />
                            ) : (
                                <Ionicons
                                    name={langIsRTL(lang) ? "play-skip-back" : "play-skip-forward"}
                                    size={21}
                                    color={
                                        nextPodcastId &&
                                            !switchingPodcastDirection
                                            ? colors.primary
                                            : colors.textMuted
                                    }
                                />
                            )}
                        </TouchableOpacity>

                    </View>

                    <View
                        style={[
                            NewStyles.rowWrapper,
                            style.timeRow,
                        ]}
                    >

                        <Text style={NewStyles.text3}> {formatTime(displayedDuration, lang)} </Text>
                        <Text style={NewStyles.text3}> {formatTime(displayedSliderTime, lang)} </Text>


                    </View>

                    <Slider
                        ref={IS_WEB ? undefined : sliderRef}
                        value={
                            IS_WEB
                                ? displayedSliderTime
                                : undefined
                        }
                        style={style.slider}
                        minimumValue={0}
                        maximumValue={
                            displayedDuration > 0
                                ? displayedDuration
                                : 1
                        }
                        disabled={!canSeek}
                        minimumTrackTintColor={colors.primary}
                        maximumTrackTintColor={colors.border}
                        thumbTintColor={colors.primary}
                        onSlidingStart={
                            handleSlidingStart
                        }
                        onValueChange={
                            handleSliderChange
                        }
                        onSlidingComplete={
                            handleSlidingComplete
                        }
                        inverted={langIsRTL(lang)}
                    />
                </View>

                {!!podcast?.description && (
                    <View style={style.description}>
                        <Text
                            style={[
                                NewStyles.title,
                                style.descriptionTitle,
                            ]}
                        >
                            {t('About this podcast')}
                        </Text>

                        <Text
                            style={[
                                NewStyles.text3,
                                style.descriptionText,
                            ]}
                        >
                            {
                                podcast.description
                            }
                        </Text>
                    </View>
                )}

                {!!error && (
                    <Text
                        style={[
                            NewStyles.text6,
                            style.error,
                        ]}
                    >
                        {error}
                    </Text>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

export default PodcastDetails;

const resolveAdjacentPodcastId = (podcast, direction) => {
    const possibleValues = [
        podcast?.[`${direction}_podcast_id`],
        podcast?.navigation?.[`${direction}_podcast_id`],
        podcast?.navigation?.[`${direction}_id`],
        podcast?.[`${direction}_id`],
        podcast?.[`${direction}_podcast`]?.id,
        podcast?.navigation?.[direction]?.id,
    ];

    const value = possibleValues.find(item => {
        if (item === null || item === undefined) {
            return false;
        }

        return String(item).trim() !== '';
    });

    return value ?? null;
};

const resolveMediaUrl = value => {
    const normalizedValue = String(value ?? '').trim();

    if (!normalizedValue) {
        return '';
    }

    if (/^(https?|file):\/\//i.test(normalizedValue)) {
        return normalizedValue;
    }

    return `${imageUriDl}/${normalizedValue.replace(/^\/+/, '')}`;
};

const formatTime = (seconds, lang = 'fa') => {
    const value = Math.max(
        Math.floor(Number(seconds) || 0),
        0,
    );

    const minutes = Math.floor(value / 60);
    const remainingSeconds = value % 60;

    const formatted = `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
    const language = String(lang).toLowerCase().split('-')[0];
    const digits = language === 'fa' ? '۰۱۲۳۴۵۶۷۸۹' : language === 'ar' ? '٠١٢٣٤٥٦٧٨٩' : null;
    return digits ? formatted.replace(/\d/g, digit => digits[Number(digit)]) : formatted;
};

const formatNumber = (value, lang = 'fa') =>
    Number(value ?? 0).toLocaleString(lang);

const makeLocalStyles = colors =>
    StyleSheet.create({
        header: {
            minHeight: 56,
            paddingHorizontal: '5%',
        },

        headerButton: {
            width: 40,
            height: 40,
            backgroundColor: colors.optionSurface,
        },

        content: {
            paddingHorizontal: '5%',
            paddingBottom: 130,
        },

        coverArea: {
            height: COVER_PULSE_SIZE + 10,
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 4,
        },

        pulseContainer: {
            position: 'absolute',
            width: COVER_PULSE_SIZE,
            height: COVER_PULSE_SIZE,
            alignItems: 'center',
            justifyContent: 'center',
        },

        cover: {
            width: COVER_SIZE,
            height: COVER_SIZE,
            borderRadius: COVER_SIZE / 2,
            borderWidth: 4,
            borderColor: colors.surface,
            backgroundColor: colors.inputBackground,
        },

        coverPlayButton: {
            position: 'absolute',
            width: 64,
            height: 64,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
        },

        coverPlayIcon: {
            marginLeft: 3,
        },

        information: {
            alignItems: 'center',
            gap: 8,
        },

        title: {
            textAlign: 'center',
            lineHeight: 32,
        },

        shortDescription: {
            maxWidth: '90%',
            textAlign: 'center',
            lineHeight: 22,
        },

        stats: {
            gap: 20,
            marginTop: 5,
        },

        statItem: {
            gap: 5,
        },

        player: {
            marginTop: 22,
            paddingHorizontal: 14,
            paddingTop: 14,
            paddingBottom: 13,
            backgroundColor: colors.optionSurface,
        },

        controls: {
            justifyContent: 'center',
            gap: 28,
        },

        playButton: {
            width: 62,
            height: 62,
            backgroundColor: colors.primary,
        },

        sideControl: {
            width: 44,
            height: 44,
            backgroundColor: colors.optionSurface,
        },

        timeRow: {
            marginTop: 12,
        },

        slider: {
            width: '100%',
            height: 34,
            marginTop: 2,
        },

        description: {
            marginTop: 24,
            gap: 8,
            paddingBottom: 20,
        },

        descriptionTitle: {
            fontSize: 15,
        },

        descriptionText: {
            lineHeight: 25,
        },

        error: {
            textAlign: 'center',
            marginVertical: 15,
        },
    });
