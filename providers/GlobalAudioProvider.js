import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { resolveDlUrl } from '../services/URL';
import { registerPodcastPlay } from '../services/radioApi';

const GlobalAudioContext = createContext(null);

const makeClientUuid = () => {
    const random = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
    return random() + random() + '-' + random() + '-' + random() + '-' + random() + '-' + random() + random() + random();
};

export const GlobalAudioProvider = ({ children }) => {
    const playerRef = useRef(null);
    const podcastRef = useRef(null);
    const clientUuidRef = useRef(makeClientUuid());
    const [currentPodcast, setCurrentPodcast] = useState(null);
    const [status, setStatus] = useState({
        playing: false,
        isBuffering: false,
        isLoaded: false,
        currentTime: 0,
        duration: 0,
        didJustFinish: false,
        error: null,
    });
    const [playbackTransition, setPlaybackTransition] = useState(null);

    useEffect(() => {
        const player = createAudioPlayer(null, { updateInterval: 500 });
        playerRef.current = player;

        const subscription = player.addListener('playbackStatusUpdate', nextStatus => {
            setStatus(nextStatus);
        });

        setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: 'doNotMix',
        }).catch(error => console.warn('Unable to configure podcast audio:', error));

        return () => {
            subscription.remove();
            player.remove();
            playerRef.current = null;
        };
    }, []);

    const playPodcast = useCallback((podcast, options = {}) => {
        const player = playerRef.current;
        const audioUrl = resolveDlUrl(podcast?.audio_url);
        if (!player || !podcast?.id || !audioUrl) return;

        const previousId = podcastRef.current?.id;
        const nextPodcast = { ...podcast };
        podcastRef.current = nextPodcast;
        setCurrentPodcast(nextPodcast);

        player.pause();
        player.replace(audioUrl);
        const startAt = Math.max(0, Number(options.startAt) || 0);
        if (startAt > 0) player.seekTo(startAt);
        player.play();

        if (String(previousId) !== String(podcast.id)) {
            registerPodcastPlay({
                podcastId: podcast.id,
                clientUuid: clientUuidRef.current,
            }).catch(error => console.warn('Unable to register podcast play:', error));

            if (options.transition) {
                setPlaybackTransition({
                    ...options.transition,
                    toPodcastId: podcast.id,
                    nonce: Date.now(),
                });
            }
        }
    }, []);

    const togglePlayback = useCallback(() => {
        const player = playerRef.current;
        if (!player || !podcastRef.current) return;
        if (player.playing) player.pause();
        else player.play();
    }, []);

    const seekTo = useCallback(seconds => {
        const player = playerRef.current;
        if (!player) return;
        const target = Math.max(0, Math.min(Number(seconds) || 0, Number(player.duration) || Number(seconds) || 0));
        player.seekTo(target);
    }, []);

    const closePlayer = useCallback(() => {
        playerRef.current?.pause();
        podcastRef.current = null;
        setCurrentPodcast(null);
        setStatus({
            playing: false,
            isBuffering: false,
            isLoaded: false,
            currentTime: 0,
            duration: 0,
            didJustFinish: false,
            error: null,
        });
    }, []);

    const updateCurrentPodcast = useCallback(updater => {
        setCurrentPodcast(current => {
            const next = typeof updater === 'function' ? updater(current) : updater;
            podcastRef.current = next;
            return next;
        });
    }, []);

    const isCurrentPodcast = useCallback(id => (
        !!podcastRef.current?.id && String(podcastRef.current.id) === String(id)
    ), []);

    const value = useMemo(() => ({
        currentPodcast,
        paused: !status.playing,
        buffering: !!status.isBuffering,
        loaded: !!status.isLoaded,
        currentTime: Number(status.currentTime) || 0,
        duration: Number(status.duration) || 0,
        playbackTransition,
        playPodcast,
        togglePlayback,
        seekTo,
        closePlayer,
        isCurrentPodcast,
        updateCurrentPodcast,
    }), [currentPodcast, status, playbackTransition, playPodcast, togglePlayback, seekTo, closePlayer, isCurrentPodcast, updateCurrentPodcast]);

    return <GlobalAudioContext.Provider value={value}>{children}</GlobalAudioContext.Provider>;
};

export const useGlobalAudio = () => {
    const context = useContext(GlobalAudioContext);
    if (!context) throw new Error('useGlobalAudio must be used inside GlobalAudioProvider');
    return context;
};
