import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWalletPayment, getWalletPayment, refreshWalletPayment, isOrderId, isTomanCheckoutUrl, validTomanAmount, makeWalletRequestKey, walletPaymentOutcome, createSubscriptionPayment, getSubscriptionPayment, refreshSubscriptionPayment, validSubscriptionPurchase, subscriptionPaymentOutcome, createContentPayment, getContentPayment, refreshContentPayment, validContentPurchase, contentPaymentOutcome, sortedTrackIds } from '../services/tomanPayments';

const wallet = {
    purpose: 'wallet', pendingKey: 'Wallet payment is awaiting confirmation.',
    errorKey: 'Could not check wallet payment. Please try again.',
    create: createWalletPayment, get: getWalletPayment, refresh: refreshWalletPayment,
    valid: record => validTomanAmount(record?.amount_toman),
    fields: amount => ({ amount_toman: Number(amount) }),
    outcome: walletPaymentOutcome,
};
const subscription = {
    purpose: 'subscription', pendingKey: 'Subscription payment is awaiting confirmation.',
    errorKey: 'Could not check subscription payment. Please try again.',
    create: createSubscriptionPayment, get: getSubscriptionPayment, refresh: refreshSubscriptionPayment,
    valid: validSubscriptionPurchase,
    fields: purchase => ({ subscription_id: Number(purchase?.subscription_id), amount_toman: Number(purchase?.amount_toman) }),
    outcome: subscriptionPaymentOutcome,
};
const contentConfig = purpose => ({
    purpose, pendingKey: 'Content payment is awaiting confirmation.',
    errorKey: 'Could not check content payment. Please try again.',
    reviewKey: 'Content payment requires support review.',
    create: createContentPayment, get: getContentPayment, refresh: refreshContentPayment,
    valid: record => record?.purpose === purpose && validContentPurchase(record),
    fields: purchase => ({
        purpose, amount_toman: Number(purchase?.amount_toman),
        ...(purpose === 'file_purchase' ? { file_id: Number(purchase?.file_id) } : { track_ids: sortedTrackIds(purchase?.track_ids) }),
    }),
    outcome: contentPaymentOutcome,
});
const configs = { wallet, subscription, file_purchase: contentConfig('file_purchase'), album_cart: contentConfig('album_cart') };
const errorKey = (error, config) => {
    if (error?.response?.status === 503 && error?.response?.data?.code === 'gateway_unavailable') return 'Toman payment is currently unavailable.';
    if (error?.response?.status === 429) return 'Too many requests. Please try again shortly.';
    if (error?.response?.status === 401) return 'For accessing your account, please sign in first.';
    return config.errorKey;
};

export default function useTomanCheckout(purpose, token, userId, locale, onPaid, fileId = null) {
    const config = configs[purpose];
    const pendingKey = config.pendingKey;
    const reviewKey = config.reviewKey || 'Subscription payment requires support review.';
    const [restoreAttempt, setRestoreAttempt] = useState(0);
    const scope = useMemo(() => ({
        token, key: userId == null || (purpose === 'file_purchase' && !fileId) ? null : `toman-${purpose}-pending-v1:${userId}${purpose === 'file_purchase' ? ':' + fileId : ''}`,
        record: null, working: false, restored: false, disposed: false, lastReconcileAt: 0,
    }), [purpose, token, userId, restoreAttempt, fileId]);
    const currentScope = useRef(scope);
    currentScope.current = scope;
    const paidRef = useRef(onPaid);
    paidRef.current = onPaid;
    const [state, setState] = useState({ scope: null, ready: false, loading: false, pending: null, message: '' });

    const active = useCallback(() => currentScope.current === scope && !scope.disposed, [scope]);
    const publish = useCallback(patch => {
        if (active()) setState(previous => ({
            ...(previous.scope === scope ? previous : { ready: false, loading: false, pending: null, message: '' }),
            ...patch, scope,
        }));
    }, [active, scope]);

    const save = useCallback(async record => {
        if (!active()) return false;
        // The request key must be durable before starting an external payment.
        if (record) await AsyncStorage.setItem(scope.key, JSON.stringify(record));
        else await AsyncStorage.removeItem(scope.key);
        if (!active()) return false;
        scope.record = record;
        publish({ pending: record });
        return true;
    }, [active, publish, scope]);

    const apply = useCallback(async (payment, record) => {
        if (!active()) return null;
        const outcome = config.outcome(payment, record);
        if (outcome === 'paid' || outcome === 'failed') {
            if (!await save(null)) return null;
            publish({ message: outcome === 'paid' ? '' : 'The payment encountered an error.' });
            if (outcome === 'paid') paidRef.current?.(payment);
            return null;
        }
        const updated = { ...record, order_id: payment.order_id };
        if (!await save(updated)) return null;
        publish({ message: outcome === 'review' ? reviewKey : pendingKey });
        return payment;
    }, [active, publish, save, config, pendingKey, reviewKey]);

    const loadPayment = useCallback(async (record, reconcile) => {
        let payment;
        try {
            const payload = { amount_toman: record.amount_toman, request_key: record.request_key, locale: record.locale };
            if (purpose === 'subscription') payload.subscription_id = record.subscription_id;
            if (purpose === 'file_purchase') Object.assign(payload, { purpose, file_id: record.file_id });
            if (purpose === 'album_cart') Object.assign(payload, { purpose, track_ids: record.track_ids });
            payment = record.order_id
                ? await config.get(scope.token, record.order_id)
                : await config.create(scope.token, payload);
        } catch (error) {
            if (purpose === 'wallet' || record.order_id || error?.response?.status !== 409) throw error;
            const data = error.response.data;
            if (data?.code === 'subscription_payment_pending' && isOrderId(data.payment?.order_id)
                && validSubscriptionPurchase(data.payment)) {
                // Resume the authenticated account's earlier checkout, not a second order.
                const previous = { ...record, order_id: data.payment.order_id,
                    subscription_id: Number(data.payment.subscription_id), amount_toman: Number(data.payment.amount_toman) };
                if (!await save(previous)) return null;
                // Do not open a different plan's gateway without an explicit resume.
                await apply(data.payment, previous);
                return null;
            }
            if (data?.code === 'content_payment_pending' && isOrderId(data.payment?.order_id)
                && config.valid(data.payment)) {
                const previous = { ...record, order_id: data.payment.order_id, ...config.fields(data.payment) };
                if (purpose === 'file_purchase' && previous.file_id !== record.file_id) throw new Error('Wrong file order');
                if (purpose === 'album_cart' && JSON.stringify(previous.track_ids) !== JSON.stringify(record.track_ids)) throw new Error('Wrong cart order');
                if (!await save(previous)) return null;
                await apply(data.payment, previous);
                return null;
            }
            const known = {
                content_payment_pending: 'An overlapping content payment is pending. Check the original order.',
                content_price_changed: 'Content price or cart changed. Refresh and try again.',
                content_cart_changed: 'Content price or cart changed. Refresh and try again.',
                content_already_owned: 'You have already purchased this file.',
                content_unavailable: 'This content is not available for Toman payment.',
                active_subscription: 'You have an active subscription and cannot purchase a new one.',
                subscription_price_changed: 'Subscription price changed. Refresh the plans and try again.',
                request_mismatch: 'The payment encountered an error.',
            };
            if (!known[data?.code]) throw error;
            if (await save(null)) publish({ message: known[data.code] });
            return null;
        }
        const pending = await apply(payment, record);
        if (!active() || !pending || !reconcile || !['pending', 'verified', 'initiated'].includes(pending.status)) return pending;
        const refreshed = await config.refresh(scope.token, pending.order_id);
        return apply(refreshed, scope.record);
    }, [active, apply, scope, config, purpose, save, publish]);

    const check = useCallback(async (reconcile = false) => {
        if (!active() || !scope.restored || scope.working || !scope.record || !scope.token) return;
        scope.working = true;
        if (reconcile) scope.lastReconcileAt = Date.now();
        try {
            await loadPayment(scope.record, reconcile);
        } catch (error) {
            publish({ message: errorKey(error, config) });
        } finally {
            scope.working = false;
        }
    }, [active, loadPayment, publish, scope, config]);

    useEffect(() => {
        scope.disposed = false;
        publish({ ready: false, pending: null, message: '', loading: false });
        let live = true;
        const restore = async () => {
            if (!scope.token || !scope.key) {
                scope.restored = true;
                publish({ ready: true });
                return;
            }
            try {
                const raw = await AsyncStorage.getItem(scope.key);
                const stored = raw ? JSON.parse(raw) : null;
                if (!live || !active()) return;
                if (stored) {
                    if (!isOrderId(stored.request_key) || !config.valid(stored)
                        || (stored.order_id && !isOrderId(stored.order_id))) {
                        throw new Error('Invalid saved payment');
                    }
                    scope.record = { ...stored, amount_toman: Number(stored.amount_toman) };
                    if (purpose === 'subscription') scope.record.subscription_id = Number(stored.subscription_id);
                    if (purpose === 'file_purchase' || purpose === 'album_cart') {
                        Object.assign(scope.record, config.fields(stored));
                        if (purpose === 'file_purchase' && scope.record.file_id !== Number(fileId)) throw new Error('Wrong saved file');
                    }
                }
                scope.restored = true;
                publish({ ready: true, pending: scope.record, message: scope.record ? pendingKey : '' });
                await check(true);
            } catch {
                if (live) publish({ message: config.errorKey });
            }
        };
        restore();
        const app = AppState.addEventListener('change', next => {
            if (next === 'active') check(true);
        });
        // A deep link merely triggers an authenticated status check.
        const link = Linking.addEventListener('url', event => {
            if (typeof event.url === 'string' && /[?&]toman_order=/.test(event.url)) check(true);
        });
        const timer = setInterval(() => {
            if (AppState.currentState === 'active' || AppState.currentState == null) {
                check(Date.now() - scope.lastReconcileAt >= 30000);
            }
        }, 10000);
        return () => {
            live = false;
            scope.disposed = true;
            app.remove();
            link.remove();
            clearInterval(timer);
        };
    }, [scope, active, publish, check, config, pendingKey, purpose, fileId]);

    const pay = useCallback(async amount => {
        if (!active() || !scope.restored || scope.working || !scope.key || !scope.token) return;
        scope.working = true;
        publish({ loading: true, message: '' });
        try {
            const existing = scope.record;
            if (!existing) {
                const fields = config.fields(amount);
                if (!config.valid(fields) || (purpose === 'file_purchase' && fields.file_id !== Number(fileId))) return;
                const record = { request_key: makeWalletRequestKey(), ...fields, locale: ['fa','en','ar','ckb','tr'].includes(locale) ? locale : 'fa' };
                if (!await save(record)) return;
            }
            const result = await loadPayment(scope.record, Boolean(existing?.order_id));
            if (!result || !active()) return;
            if (result.status === 'pending' && isTomanCheckoutUrl(result.checkout_url)) {
                await Linking.openURL(result.checkout_url);
            } else {
                publish({ message: result.status === 'review' ? reviewKey : pendingKey });
            }
        } catch (error) {
            publish({ message: errorKey(error, config) });
        } finally {
            scope.working = false;
            publish({ loading: false });
        }
    }, [active, loadPayment, locale, publish, save, scope, config, pendingKey, reviewKey, purpose, fileId]);

    const visibleState = state.scope === scope ? state : { ready: false, loading: false, pending: null, message: '' };
    return { ...visibleState, pay, check, retryRestore: () => setRestoreAttempt(value => value + 1) };
}
