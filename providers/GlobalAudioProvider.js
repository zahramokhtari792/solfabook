import React, {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useRef,
    useState,
    useEffect,
} from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Video from 'react-native-video';
import { resolveDlUrl } from '../services/URL';
import { registerPodcastPlay } from '../services/radioApi';

const GlobalAudioContext = createContext(null);

const INITIAL_STATUS = {
    playing: false,
    isBuffering: false,
    isLoaded: false,
    currentTime: 0,
    duration: 0,
    didJustFinish: false,
    error: null,
    rate: 1,
};

function reconcilePodcastPlayback(current, event) {
    if (typeof event?.isPlaying !== 'boolean') return current;
    // A temporary buffering/seek transition is not a user pause.
    if (!event.isPlaying && (!current.isLoaded || current.isBuffering || event.isSeeking)) {
        return current;
    }
    if (current.playing === event.isPlaying) return current;
    return {
        ...current,
        playing: event.isPlaying,
        didJustFinish: event.isPlaying ? false : current.didJustFinish,
    };
}

const makeClientUuid = () => {
    const random = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
    return random() + random() + '-' + random() + '-' + random() + '-' + random() + '-' + random() + random() + random();
};

export const GlobalAudioProvider = ({ children }) => {
    // There is exactly one native audio engine for every app audio source.
    const engineRef = useRef(null);
    const currentMediaRef = useRef(null);
    const currentPodcastRef = useRef(null);
    const sourceRef = useRef(null);
    const pendingSeekRef = useRef(null);
    const ownerCallbacksRef = useRef(new Map());
    const clientUuidRef = useRef(makeClientUuid());

    const [source, setSource] = useState(null);
    const [currentMedia, setCurrentMedia] = useState(null);
    const [currentPodcast, setCurrentPodcast] = useState(null);
    const [playbackStatus, setPlaybackStatus] = useState(INITIAL_STATUS);
    const [playbackTransition, setPlaybackTransition] = useState(null);

    const updateCurrentMedia = useCallback(nextMedia => {
        currentMediaRef.current = nextMedia;
        setCurrentMedia(nextMedia);
    }, []);

    const updateSource = useCallback(nextSource => {
        sourceRef.current = nextSource;
        setSource(nextSource);
    }, []);

    const notifyOwnerInactive = useCallback(ownerId => {
        if (!ownerId) return;
        ownerCallbacksRef.current.get(ownerId)?.();
    }, []);

    // Purchased/library audio is foreground-only. Podcasts are the only
    // audio source allowed to continue when the app moves to the background.
    useEffect(() => {
        const subscription = AppState.addEventListener('change', nextAppState => {
            if (nextAppState !== 'background') return;

            const media = currentMediaRef.current;
            if (media?.type !== 'library') return;

            setPlaybackStatus(current => {
                if (!current.playing) return current;
                return {
                    ...current,
                    playing: false,
                    isBuffering: false,
                };
            });
            notifyOwnerInactive(media.ownerId);
        });

        return () => subscription.remove();
    }, [notifyOwnerInactive]);

    const notifyLibraryOwners = useCallback(exceptOwnerId => {
        ownerCallbacksRef.current.forEach((callback, ownerId) => {
            if (ownerId !== exceptOwnerId) callback?.();
        });
    }, []);

    const playPodcast = useCallback((podcast, options = {}) => {
        const audioUrl = resolveDlUrl(podcast?.audio_url);
        if (!podcast?.id || !audioUrl) return false;

        const previousId = currentPodcastRef.current?.id;
        const nextPodcast = { ...podcast };
        const nextMedia = {
            type: 'podcast',
            id: nextPodcast.id,
            title: nextPodcast.title || '',
            podcast: nextPodcast,
            ownerId: null,
            maxDurationSeconds: null,
        };

        notifyLibraryOwners();
        currentPodcastRef.current = nextPodcast;
        updateCurrentMedia(nextMedia);
        setCurrentPodcast(nextPodcast);
        updateSource({ uri: audioUrl });
        pendingSeekRef.current = Math.max(0, Number(options.startAt) || 0);
        setPlaybackStatus({
            ...INITIAL_STATUS,
            playing: true,
            isBuffering: true,
            currentTime: pendingSeekRef.current,
        });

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
            } else {
                setPlaybackTransition(null);
            }
        } else if (!options.transition) {
            setPlaybackTransition(null);
        }

        return true;
    }, [notifyLibraryOwners, updateCurrentMedia, updateSource]);

    const playLibraryTrack = useCallback(({
        ownerId,
        track,
        sourceUri,
        maxDurationSeconds,
        rate = 1,
        artworkUri,
    }) => {
        const normalizedSource = String(sourceUri || '').trim();
        if (!ownerId || !normalizedSource) return false;

        const previousMedia = currentMediaRef.current;
        const normalizedRate = Number(rate) > 0 ? Number(rate) : 1;
        const nextMedia = {
            type: 'library',
            ownerId,
            id: track?.id ?? track?.file_gallery_id ?? normalizedSource,
            title: track?.title || '',
            track,
            artworkUri: artworkUri || track?.image_url || track?.image_path || track?.cover_image_path || null,
            maxDurationSeconds: Number(maxDurationSeconds) > 0 ? Number(maxDurationSeconds) : null,
        };
        const sameTrack = previousMedia?.type === 'library'
            && previousMedia.ownerId === ownerId
            && String(previousMedia.id ?? '') === String(nextMedia.id ?? '')
            && sourceRef.current?.uri === normalizedSource;

        notifyLibraryOwners(ownerId);
        currentPodcastRef.current = null;
        setCurrentPodcast(null);
        setPlaybackTransition(null);
        updateCurrentMedia(nextMedia);

        if (!sameTrack) {
            updateSource({ uri: normalizedSource });
            pendingSeekRef.current = null;
            setPlaybackStatus({
                ...INITIAL_STATUS,
                playing: true,
                isBuffering: true,
                rate: normalizedRate,
            });
        } else {
            if (playbackStatus.didJustFinish) {
                engineRef.current?.seek(0);
            }
            setPlaybackStatus(current => ({
                ...current,
                playing: true,
                currentTime: current.didJustFinish ? 0 : current.currentTime,
                didJustFinish: false,
                error: null,
                rate: normalizedRate,
            }));
        }

        return true;
    }, [notifyLibraryOwners, playbackStatus.didJustFinish, updateCurrentMedia, updateSource]);

    const prepareLibraryTrack = useCallback(({
        ownerId,
        track,
        sourceUri,
        maxDurationSeconds,
        rate = 1,
        artworkUri,
    }) => {
        const normalizedSource = String(sourceUri || '').trim();
        if (!ownerId || !normalizedSource) return false;

        const previousMedia = currentMediaRef.current;
        if (previousMedia?.type === 'podcast') return false;
        if (previousMedia?.type === 'library' && previousMedia.ownerId !== ownerId) return false;

        const normalizedRate = Number(rate) > 0 ? Number(rate) : 1;
        const nextMedia = {
            type: 'library',
            ownerId,
            id: track?.id ?? track?.file_gallery_id ?? normalizedSource,
            title: track?.title || '',
            track,
            artworkUri: artworkUri || track?.image_url || track?.image_path || track?.cover_image_path || null,
            maxDurationSeconds: Number(maxDurationSeconds) > 0 ? Number(maxDurationSeconds) : null,
        };
        const sameTrack = previousMedia?.type === 'library'
            && previousMedia.ownerId === ownerId
            && String(previousMedia.id ?? '') === String(nextMedia.id ?? '')
            && sourceRef.current?.uri === normalizedSource;

        currentPodcastRef.current = null;
        setCurrentPodcast(null);
        updateCurrentMedia(nextMedia);

        if (!sameTrack) {
            updateSource({ uri: normalizedSource });
            pendingSeekRef.current = null;
            setPlaybackStatus({
                ...INITIAL_STATUS,
                rate: normalizedRate,
            });
        } else {
            setPlaybackStatus(current => ({
                ...current,
                rate: normalizedRate,
            }));
        }

        return true;
    }, [updateCurrentMedia, updateSource]);

    const pausePlayback = useCallback(ownerId => {
        const media = currentMediaRef.current;
        if (!media || (ownerId && media.ownerId !== ownerId)) return false;

        setPlaybackStatus(current => ({
            ...current,
            playing: false,
        }));
        notifyOwnerInactive(media.ownerId);
        return true;
    }, [notifyOwnerInactive]);

    const resumePlayback = useCallback(ownerId => {
        const media = currentMediaRef.current;
        if (!media || (ownerId && media.ownerId !== ownerId)) return false;

        if (playbackStatus.didJustFinish) {
            engineRef.current?.seek(0);
        }
        setPlaybackStatus(current => ({
            ...current,
            playing: true,
            currentTime: current.didJustFinish ? 0 : current.currentTime,
            didJustFinish: false,
            error: null,
        }));
        return true;
    }, [playbackStatus.didJustFinish]);

    const togglePlayback = useCallback(() => {
        const media = currentMediaRef.current;
        if (!media) return;

        if (!playbackStatus.playing && playbackStatus.didJustFinish) {
            engineRef.current?.seek(0);
        }
        if (playbackStatus.playing) {
            notifyOwnerInactive(media.ownerId);
        }
        setPlaybackStatus(current => ({
            ...current,
            playing: !current.playing,
            currentTime: !current.playing && current.didJustFinish ? 0 : current.currentTime,
            didJustFinish: false,
            error: null,
        }));
    }, [notifyOwnerInactive, playbackStatus.didJustFinish, playbackStatus.playing]);

    const seekTo = useCallback(seconds => {
        const media = currentMediaRef.current;
        if (!media) return;

        const duration = Number(playbackStatus.duration) || 0;
        const limit = Number(media.maxDurationSeconds) || 0;
        const max = limit > 0 ? Math.min(duration || limit, limit) : duration;
        const requested = Math.max(0, Number(seconds) || 0);
        const target = max > 0 ? Math.min(requested, max) : requested;

        if (!playbackStatus.isLoaded) {
            pendingSeekRef.current = target;
        } else {
            engineRef.current?.seek(target);
        }

        setPlaybackStatus(current => ({
            ...current,
            currentTime: target,
            didJustFinish: false,
        }));
    }, [playbackStatus.duration, playbackStatus.isLoaded]);

    const setPlaybackRate = useCallback((rate, ownerId) => {
        if (ownerId && currentMediaRef.current?.ownerId !== ownerId) return;
        const normalizedRate = Number(rate) > 0 ? Number(rate) : 1;
        setPlaybackStatus(current => ({
            ...current,
            rate: normalizedRate,
        }));
    }, []);

    const stopPlayback = useCallback(ownerId => {
        const media = currentMediaRef.current;
        if (ownerId && media?.ownerId !== ownerId) return false;

        notifyOwnerInactive(media?.ownerId);
        currentPodcastRef.current = null;
        pendingSeekRef.current = null;
        updateCurrentMedia(null);
        setCurrentPodcast(null);
        setPlaybackTransition(null);
        updateSource(null);
        setPlaybackStatus(INITIAL_STATUS);
        return true;
    }, [notifyOwnerInactive, updateCurrentMedia, updateSource]);

    const closePlayer = useCallback(() => {
        stopPlayback();
    }, [stopPlayback]);

    const registerLibraryOwner = useCallback((ownerId, onInactive) => {
        if (!ownerId) return () => {};
        ownerCallbacksRef.current.set(ownerId, onInactive);

        return () => {
            ownerCallbacksRef.current.delete(ownerId);
            if (
                currentMediaRef.current?.type === 'library'
                && currentMediaRef.current.ownerId === ownerId
            ) {
                currentPodcastRef.current = null;
                pendingSeekRef.current = null;
                updateCurrentMedia(null);
                setCurrentPodcast(null);
                setPlaybackTransition(null);
                updateSource(null);
                setPlaybackStatus(INITIAL_STATUS);
            }
        };
    }, [updateCurrentMedia, updateSource]);

    const isCurrentPodcast = useCallback(id => (
        !!currentPodcastRef.current?.id
        && String(currentPodcastRef.current.id) === String(id)
    ), []);

    const updateCurrentPodcast = useCallback(updater => {
        const next = typeof updater === 'function'
            ? updater(currentPodcastRef.current)
            : updater;
        currentPodcastRef.current = next;
        setCurrentPodcast(next);

        if (currentMediaRef.current?.type === 'podcast' && next) {
            updateCurrentMedia({
                ...currentMediaRef.current,
                id: next.id,
                title: next.title || '',
                podcast: next,
            });
        }
    }, [updateCurrentMedia]);

    const handleLoad = useCallback(meta => {
        const media = currentMediaRef.current;
        const rawDuration = Math.max(0, Number(meta?.duration) || 0);
        const limit = Number(media?.maxDurationSeconds) || 0;
        const duration = limit > 0 ? Math.min(rawDuration, limit) : rawDuration;

        setPlaybackStatus(current => ({
            ...current,
            duration,
            isLoaded: true,
            isBuffering: false,
            error: null,
        }));

        if (pendingSeekRef.current !== null) {
            const target = Math.max(0, Math.min(pendingSeekRef.current, duration || pendingSeekRef.current));
            pendingSeekRef.current = null;
            engineRef.current?.seek(target);
            setPlaybackStatus(current => ({
                ...current,
                currentTime: target,
            }));
        }
    }, []);

    const handleProgress = useCallback(progress => {
        const currentTime = Math.max(0, Number(progress?.currentTime) || 0);
        const media = currentMediaRef.current;
        const limit = Number(media?.maxDurationSeconds) || 0;

        if (limit > 0 && currentTime >= limit) {
            engineRef.current?.seek(limit);
            setPlaybackStatus(current => ({
                ...current,
                currentTime: limit,
                playing: false,
                isBuffering: false,
            }));
            notifyOwnerInactive(media?.ownerId);
            return;
        }

        setPlaybackStatus(current => ({
            ...current,
            currentTime,
            didJustFinish: false,
        }));
    }, [notifyOwnerInactive]);

    // Native media-session commands (lock screen, notification and headset)
    // can change playback without going through togglePlayback().
    const handlePodcastPlaybackStateChanged = useCallback((event, eventSource) => {
        if (currentMediaRef.current?.type !== 'podcast' || sourceRef.current !== eventSource) return;
        setPlaybackStatus(current => reconcilePodcastPlayback(current, event));
    }, []);

    const handleBuffer = useCallback(buffer => {
        setPlaybackStatus(current => ({
            ...current,
            isBuffering: !!buffer?.isBuffering,
        }));
    }, []);

    const handleEnd = useCallback(() => {
        const media = currentMediaRef.current;
        setPlaybackStatus(current => ({
            ...current,
            playing: false,
            isBuffering: false,
            didJustFinish: true,
        }));
        notifyOwnerInactive(media?.ownerId);
    }, [notifyOwnerInactive]);

    const handleError = useCallback(error => {
        const media = currentMediaRef.current;
        setPlaybackStatus(current => ({
            ...current,
            playing: false,
            isBuffering: false,
            isLoaded: false,
            error: error?.errorString
                || error?.error?.localizedDescription
                || error?.error?.code
                || 'Audio playback failed',
        }));
        notifyOwnerInactive(media?.ownerId);
        console.warn('Audio playback failed:', error);
    }, [notifyOwnerInactive]);

    const handleSeek = useCallback(event => {
        const currentTime = Number(event?.currentTime);
        if (!Number.isFinite(currentTime)) return;
        setPlaybackStatus(current => ({
            ...current,
            currentTime: Math.max(0, currentTime),
        }));
    }, []);

    const value = useMemo(() => ({
        currentPodcast,
        currentMedia,
        playbackStatus,
        paused: !playbackStatus.playing,
        buffering: !!playbackStatus.isBuffering,
        loaded: !!playbackStatus.isLoaded,
        currentTime: Number(playbackStatus.currentTime) || 0,
        duration: Number(playbackStatus.duration) || 0,
        playbackTransition,
        playPodcast,
        playLibraryTrack,
        prepareLibraryTrack,
        togglePlayback,
        pausePlayback,
        resumePlayback,
        seekTo,
        setPlaybackRate,
        stopPlayback,
        closePlayer,
        registerLibraryOwner,
        isCurrentPodcast,
        updateCurrentPodcast,
    }), [
        currentPodcast,
        currentMedia,
        playbackStatus,
        playbackTransition,
        playPodcast,
        playLibraryTrack,
        prepareLibraryTrack,
        togglePlayback,
        pausePlayback,
        resumePlayback,
        seekTo,
        setPlaybackRate,
        stopPlayback,
        closePlayer,
        registerLibraryOwner,
        isCurrentPodcast,
        updateCurrentPodcast,
    ]);

    const engineKey = currentMedia && source?.uri
        ? currentMedia.type + ':' + source.uri
        : null;

    return (
        <GlobalAudioContext.Provider value={value}>
            <View pointerEvents="none" accessible={false} style={styles.engineHost}>
                {source?.uri ? (
                    <Video
                        key={engineKey}
                        ref={engineRef}
                        source={{
                            ...source,
                            metadata: currentMedia ? {
                                title: currentMedia.title || currentPodcast?.title || 'Solfabook',
                                artist: currentMedia.type === 'podcast'
                                    ? (currentPodcast?.presenter?.name || currentPodcast?.author?.name || 'Solfacast')
                                    : (currentMedia.track?.artist || currentMedia.track?.author?.name || currentMedia.track?.author || currentMedia.track?.publisher_name || 'Solfabook'),
                                subtitle: currentMedia.type === 'podcast'
                                    ? (currentPodcast?.series?.title || 'Solfacast')
                                    : (currentMedia.track?.album_title || currentMedia.track?.collection_title || undefined),
                                imageUri: currentMedia.type === 'podcast'
                                    ? (resolveDlUrl(currentPodcast?.image_url) || undefined)
                                    : (resolveDlUrl(currentMedia.artworkUri || currentMedia.track?.image_url || currentMedia.track?.image_path || currentMedia.track?.cover_image_path) || undefined),
                            } : undefined,
                        }}
                        style={styles.engine}
                        audioOnly
                        paused={!playbackStatus.playing}
                        rate={playbackStatus.rate}
                        playInBackground={currentMedia?.type === 'podcast'}
                        playWhenInactive={currentMedia?.type === 'podcast'}
                        showNotificationControls={currentMedia?.type === 'podcast'}
                        ignoreSilentSwitch="ignore"
                        progressUpdateInterval={250}
                        onLoad={handleLoad}
                        onProgress={handleProgress}
                        onPlaybackStateChanged={currentMedia?.type === 'podcast'
                            ? event => handlePodcastPlaybackStateChanged(event, source)
                            : undefined}
                        onBuffer={handleBuffer}
                        onEnd={handleEnd}
                        onError={handleError}
                        onSeek={handleSeek}
                    />
                ) : null}
            </View>
            {children}
        </GlobalAudioContext.Provider>
    );
};

export const useGlobalAudio = () => {
    const context = useContext(GlobalAudioContext);
    if (!context) throw new Error('useGlobalAudio must be used inside GlobalAudioProvider');
    return context;
};

const styles = StyleSheet.create({
    engineHost: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 1,
        height: 1,
        opacity: 0,
        overflow: 'hidden',
    },
    engine: {
        width: 1,
        height: 1,
    },
});
