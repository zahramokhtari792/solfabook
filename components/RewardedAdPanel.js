import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Video from 'react-native-video';
import axios from 'axios';
import * as Linking from 'expo-linking';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { fetchUser } from '../slices/userSlice';
import { langIsRTL } from '../styles/NewStyles';
import { useFocusEffect } from '@react-navigation/native';
import { useAppTheme } from '../context/ThemeProvider';
import { useLoginModal } from '../context/LoginProvider';
import { mainUri, uri } from '../services/URL';
import { formatDateTime } from '../helpers/Common';
import { useGlobalAudio } from '../providers/GlobalAudioProvider';
import { createRewardedProgress, retryRewardedRequest, rewardedErrorDetails, wait } from '../services/rewardedAdPlayback';

export default function RewardedAdPanel({ onRewardGranted }) {
    const { colors } = useAppTheme();
    const { t, i18n } = useTranslation();
    const dispatch = useDispatch();
    const fontFamily = langIsRTL(i18n.resolvedLanguage || i18n.language || 'en') ? 'VazirBold' : 'VazirThin';
    const { showModal } = useLoginModal();
    const token = useSelector(state => state.auth?.token);
    const { pausePlayback } = useGlobalAudio();
    const [status, setStatus] = useState(null);
    const statusRequestId = useRef(0);
    const [session, setSession] = useState(null);

    useEffect(() => {
        if (session) pausePlayback();
    }, [session?.id, pausePlayback]);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const activeSessionRef = useRef(null);
    const startingRef = useRef(false);
    const videoSource = useMemo(() => session ? { uri: session.advertisement.video_url } : null, [session]);
    const auth = { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, timeout: 15000 };
    const createSessionView = data => {
        const view = {
            ...data,
            id: data.session_id,
            auth,
            closed: false,
            completing: false,
            startedAt: Date.now(),
            duration: 0,
            position: 0,
            progress: null,
        };
        const active = () => activeSessionRef.current === view && !view.closed;
        view.progress = createRewardedProgress(second => retryRewardedRequest(() =>
            axios.post(`${uri}/rewarded-ads/${view.id}/heartbeat`, {
                session_token: view.session_token,
                position_seconds: second,
            }, view.auth), active), active);
        return view;
    };
    const reportError = (error, stage) => {
        const details = rewardedErrorDetails(error, stage);
        console.warn('[RewardedAds]', { stage: details.stage, status: details.status, reason: details.reason });
        setMessage(details.message);
        setErrorCode(details.status ? `${stage.toUpperCase()}-${details.status}` : null);
    };
    const [errorCode, setErrorCode] = useState(null);

    const loadStatus = useCallback(async () => {
        const requestId = ++statusRequestId.current;
        try {
            const response = token
                ? await axios.get(`${uri}/rewarded-ads/status`, {
                    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
                })
                : await axios.get(`${uri}/rewarded-ads/public`, {
                    headers: { Accept: 'application/json' },
                });
            if (requestId !== statusRequestId.current) return;
            setStatus(response.data);
        } catch (error) {
            if (requestId !== statusRequestId.current) return;
            setStatus(null);
            setMessage(previous => previous || "Could not load ad availability. Check your internet connection.");
        }
    }, [token]);

    useFocusEffect(useCallback(() => {
        if (session) return undefined;
        loadStatus();
        // A focused screen can remain mounted across midnight/cooldown expiry.
        // Refresh without making the user navigate away and back.
        const timer = setInterval(loadStatus, 60 * 1000);
        const appState = AppState.addEventListener('change', next => {
            if (next === 'active') loadStatus();
        });
        return () => {
            clearInterval(timer);
            appState.remove();
            statusRequestId.current += 1;
        };
    }, [loadStatus, session]));

    const endSession = (view, shouldCancel = true) => {
        if (!view || activeSessionRef.current !== view) return;
        activeSessionRef.current = null;
        view.closed = true;
        if (shouldCancel) {
            axios.post(`${uri}/rewarded-ads/${view.id}/cancel`, {
                session_token: view.session_token,
            }, view.auth).catch(() => {});
        }
        setSession(null);
        setBusy(false);
        loadStatus();
    };

    const cancelSession = () => {
        const view = activeSessionRef.current;
        // A completed view may already be committed by the server.
        if (view?.completing) return;
        endSession(view);
    };

    useEffect(() => {
        const sub = AppState.addEventListener('change', next => {
            const view = activeSessionRef.current;
            if (next !== 'active' && view && !view.completing) {
                setMessage(t("The ad sequence stopped. Start again and watch all videos to activate your free subscription."));
                endSession(view);
            }
        });
        return () => sub.remove();
    }, [session]);

    const start = async () => {
        if (!token || startingRef.current || activeSessionRef.current) return;
        startingRef.current = true;
        setBusy(true);
        setMessage('');
        setErrorCode(null);
        try {
            const { data } = await axios.post(`${uri}/rewarded-ads/start`, {}, auth);
            const view = createSessionView(data);
            activeSessionRef.current = view;
            setSession(view);
        } catch (error) {
            reportError(error, 'start');
            loadStatus();
        } finally {
            startingRef.current = false;
            setBusy(false);
        }
    };

    const onVideoLoad = ({ duration }, sessionId) => {
        const view = activeSessionRef.current;
        if (view?.id !== sessionId) return;
        if (Number.isFinite(duration) && duration > 0) view.duration = duration;
    };

    const sendHeartbeat = async ({ currentTime }, sessionId) => {
        const view = activeSessionRef.current;
        if (view?.id !== sessionId || view.completing || view.closed || !Number.isFinite(currentTime)) return;
        view.position = Math.max(view.position, currentTime);
        try {
            await view.progress.report(view.position);
        } catch (error) {
            if (activeSessionRef.current !== view || view.completing) return;
            reportError(error, 'heartbeat');
            endSession(view);
        }
    };

    const complete = async sessionId => {
        const view = activeSessionRef.current;
        if (view?.id !== sessionId || view.closed || view.completing) return;
        view.completing = true;
        setBusy(true);
        let confirmedByServer = false;
        let stage = 'heartbeat';
        try {
            const expected = Number(view.advertisement.duration_seconds);
            // onEnd is the native end-of-media event. Use actual loaded duration
            // rather than inventing the configured duration as playback progress.
            const actual = Math.max(view.duration, view.position);
            if (!(expected > 0) || !(actual > 0) || Math.abs(actual - expected) > 2) {
                setMessage("The advertisement duration does not match the video. Please contact support.");
                console.warn('[RewardedAds] duration mismatch', { advertisementId: view.advertisement.id, expected, actual });
                return;
            }
            const recorded = await view.progress.report(Math.floor(actual), true);
            if (!recorded || activeSessionRef.current !== view) return;
            stage = 'complete';
            // The server measures elapsed time and the admin duration is rounded
            // to seconds. Wait for the remaining fraction, not a second view.
            const remaining = expected * 1000 - (Date.now() - view.startedAt);
            if (remaining > 0 && remaining <= 3000) await wait(remaining + 250);
            const { data } = await retryRewardedRequest(() =>
                axios.post(`${uri}/rewarded-ads/${view.id}/complete`, {
                    session_token: view.session_token,
                }, view.auth), () => activeSessionRef.current === view && !view.closed);

            if (data?.next_ad) {
                // The server has committed this ad but has not granted access yet.
                // Keep the modal open and immediately continue with the next session.
                confirmedByServer = true;
                if (data.status) setStatus(data.status);
                const nextView = createSessionView(data.next_ad);
                nextView.progressInfo = data.progress;
                activeSessionRef.current = nextView;
                setSession(nextView);
                setBusy(false);
                setMessage(t("Video {{current}} of {{total}} completed. The next video is starting.", {
                    current: data.progress?.completed_ads || view.sequence_index || 1,
                    total: data.progress?.required_ads || view.required_ads || status?.required_ads_per_reward || 1,
                }));
                return;
            }

            if (data?.success !== true) throw new Error('Reward was not confirmed');
            confirmedByServer = true;
            setStatus(data.status);
            setMessage("Your free subscription is active with all features.");
            await dispatch(fetchUser(token));
            onRewardGranted?.();
        } catch (error) {
            if (!confirmedByServer && activeSessionRef.current === view) reportError(error, stage);
        } finally {
            endSession(view, !confirmedByServer);
        }
    };

    const handleVideoError = sessionId => {
        const view = activeSessionRef.current;
        if (view?.id !== sessionId || view.completing) return;
        setMessage("The video could not be played.");
        console.warn('[RewardedAds] video playback failed');
        endSession(view);
    };

    // While no viewing opportunity is available, hide the entire feature.
    // Keep an already-started video mounted until it finishes or is cancelled.
    const canShowOffer = !!status?.enabled && !!status?.has_available_ad
        && (!token || status?.can_watch === true);
    if (!session && !canShowOffer && !message) return null;

    const requiredAds = Math.max(1, Number(status?.required_ads_per_reward) || 1);
    const heading = requiredAds === 1
        ? t("Free subscription by watching a video")
        : t("Free subscription by watching {{count}} videos", { count: requiredAds });
    const description = requiredAds === 1
        ? t("Watch a complete video to activate a subscription with offline downloads and dictionary access for {{minutes}} minutes. Access and offline files expire when this period ends.", { minutes: status?.reward_minutes || 120 })
        : t("Watch all {{count}} complete videos to activate a subscription with offline downloads and dictionary access for {{minutes}} minutes. Access and offline files expire when this period ends.", { count: requiredAds, minutes: status?.reward_minutes || 120 });
    const actionLabel = !token
        ? t("Sign in and activate free subscription")
        : requiredAds === 1
            ? t("Watch a video and activate subscription")
            : t("Watch {{count}} videos and activate subscription", { count: requiredAds });
    const videoHint = busy
        ? t("Verifying advertisement viewing...")
        : requiredAds === 1
            ? t("Watch the entire video to activate your free subscription.")
            : t("Watch all videos to activate your free subscription.");

    return (
        <View style={[styles.panel, { backgroundColor: colors.optionSurface || colors.surface, borderColor: colors.border || '#ddd2c4' }]}>
            <Text style={[styles.heading, { color: colors.text, fontFamily }]}>{heading}</Text>
            <Text style={[styles.description, { color: colors.text, fontFamily }]}>
                {description}
            </Text>
            {!!status?.ad_access_expires_at && (
                <Text style={[styles.description, { color: colors.text, fontFamily }]}>{t("Subscription valid until: {{date}}", { date: formatDateTime(status.ad_access_expires_at) })}</Text>
            )}
            {!!status?.enabled && !token && (
                <Text style={[styles.message, { color: colors.text, fontFamily }]}>{t("Sign in first to activate your free subscription.")}</Text>
            )}
            {!!message && <Text accessibilityRole="alert" style={[styles.message, { color: colors.text, fontFamily }]}>{t(message)}{errorCode ? ` (${errorCode})` : ''}</Text>}
            {!!status?.enabled && ((!!token && status.can_watch) || (!token && status.has_available_ad)) && <Pressable accessibilityRole="button" onPress={!token ? showModal : start} disabled={busy}
                style={[styles.action, { backgroundColor: colors.primary || '#961D5A' }]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={[styles.actionText, { fontFamily }]}>{actionLabel}</Text>}
            </Pressable>}
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${mainUri}/advertise`)} style={styles.requestLink}>
                <Text style={[styles.requestText, { color: colors.text, fontFamily }]}>{t("Advertise your business")}</Text>
            </Pressable>
            <Modal visible={!!session} animationType="fade" onRequestClose={cancelSession} presentationStyle="fullScreen">
                <View style={styles.videoPage}>
                    {session && <>
                        <Text style={[styles.videoTitle, { fontFamily }]}>{session.advertisement?.title || t("Advertisement")}</Text>
                        <Text style={[styles.videoProgress, { fontFamily }]}>{t("Video {{current}} of {{total}}", { current: session.sequence_index || 1, total: session.required_ads || status?.required_ads_per_reward || 1 })}</Text>
                        <Video
                            key={session.id}
                            source={videoSource}
                            style={styles.video}
                            controls={false}
                            paused={false}
                            repeat={false}
                            resizeMode="contain"
                            progressUpdateInterval={1000}
                            onLoad={event => onVideoLoad(event, session.id)}
                            onProgress={event => sendHeartbeat(event, session.id)}
                            onEnd={() => complete(session.id)}
                            onError={() => handleVideoError(session.id)}
                        />
                        <Text style={[styles.videoHint, { fontFamily }]}>{videoHint}</Text>
                        <Pressable accessibilityRole="button" onPress={cancelSession} disabled={busy} style={styles.close}>
                            <Text style={[styles.closeText, { fontFamily }]}>{t("Exit without activating subscription")}</Text>
                        </Pressable>
                    </>}
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    panel: { alignSelf: 'stretch', marginHorizontal: 16, marginVertical: 18, padding: 18, borderRadius: 12, borderWidth: 1, gap: 12 },
    heading: { fontFamily: 'VazirBold', fontSize: 17, textAlign: 'center' },
    description: { fontFamily: 'VazirBold', fontSize: 14, lineHeight: 26, textAlign: 'center' },
    message: { fontFamily: 'VazirBold', fontSize: 14, lineHeight: 25, textAlign: 'center' },
    action: { minHeight: 46, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
    actionText: { color: '#fff', fontFamily: 'VazirBold', fontSize: 14 },
    requestLink: { paddingVertical: 8, alignItems: 'center' },
    requestText: { fontFamily: 'VazirBold', fontSize: 14, textAlign: 'center', textDecorationLine: 'underline' },
    videoPage: { flex: 1, justifyContent: 'center', alignItems: 'stretch', backgroundColor: '#000', paddingTop: 45, paddingBottom: 35 },
    videoTitle: { color: '#fff', fontFamily: 'VazirBold', textAlign: 'center', fontSize: 16, marginVertical: 12 },
    videoProgress: { color: '#fff', fontFamily: 'VazirBold', textAlign: 'center', fontSize: 13, marginBottom: 8 },
    video: { flex: 1, width: '100%' },
    videoHint: { color: '#fff', fontFamily: 'VazirBold', textAlign: 'center', fontSize: 13, padding: 10 },
    close: { alignSelf: 'center', borderRadius: 8, backgroundColor: '#333', padding: 12 },
    closeText: { fontFamily: 'VazirBold', fontSize: 14, color: '#fff' },
});
