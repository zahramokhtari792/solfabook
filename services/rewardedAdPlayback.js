// Keep progress requests ordered and isolated per viewing session.
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export function createRewardedProgress(send, isActive) {
    let last = -Infinity;
    let pending = null;
    return {
        async report(position, force = false) {
            const second = Math.max(0, Math.floor(Number(position) || 0));
            if (!isActive()) return false;
            if (pending) {
                if (!force) return true;
                await pending;
            }
            if (!isActive()) return false;
            if (second < last || (!force && second - last < 5)) return true;
            const task = Promise.resolve().then(() => send(second));
            pending = task;
            try {
                await task;
                last = Math.max(last, second);
                return isActive();
            } finally {
                if (pending === task) pending = null;
            }
        },
    };
}

export async function retryRewardedRequest(request, isActive = () => true) {
    for (let attempt = 0; ; attempt++) {
        if (!isActive()) throw new Error('Viewing session closed');
        try { return await request(); }
        catch (error) {
            const status = error?.response?.status;
            if (attempt >= 1 || (status && status < 500) || !isActive()) throw error;
            await wait(600);
        }
    }
}

// Never log credentials, request headers, session tokens or raw Axios errors.
export function rewardedErrorDetails(error, stage) {
    const status = error?.response?.status;
    const data = error?.response?.data;
    const messages = Object.values(data?.errors || {}).flat().filter(value => typeof value === 'string');
    if (typeof data?.message === 'string') messages.push(data.message);
    const known = [
        ['Invalid playback progress.', 'Invalid playback progress.'],
        ['Please watch the advertisement to its end.', 'Please watch the advertisement to its end.'],
        ['Advertising session expired.', 'Advertising session expired.'],
        ['Invalid advertising session.', 'Invalid advertising session.'],
        ['Daily or cooldown reward limit reached.', 'Daily or cooldown reward limit reached.'],
        ['Advertisement is no longer available.', 'Advertisement is no longer available.'],
        ['Advertising reward is not available yet.', 'Advertising reward is not available yet.'],
    ];
    const reason = known.find(([value]) => messages.some(message => message.includes(value)))?.[1];
    const message = status === 429 ? 'Too many requests. Please try again shortly.'
        : reason || (status === 401 || status === 403 ? 'Your advertising session could not be authenticated.'
        : !status && error?.code ? 'Could not load ad availability. Check your internet connection.'
        : stage === 'heartbeat' ? 'Could not record playback progress. Please try again.'
        : stage === 'start' ? 'The advertisement cannot be started right now. Please try again.'
        : 'The server could not confirm the complete view. Please try again.');
    return { stage, status: status || null, reason: reason || null, message };
}
