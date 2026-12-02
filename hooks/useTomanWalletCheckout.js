import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWalletPayment, getWalletPayment, refreshWalletPayment, isOrderId, isTomanGatewayUrl, validTomanAmount, makeWalletRequestKey, walletPaymentOutcome } from '../services/tomanPayments';

const pendingKey = 'Wallet payment is awaiting confirmation.';
const errorKey = error => {
    if (error?.response?.status === 503 && error?.response?.data?.code === 'gateway_unavailable') return 'Toman payment is currently unavailable.';
    if (error?.response?.status === 429) return 'Too many requests. Please try again shortly.';
    if (error?.response?.status === 401) return 'For accessing your account, please sign in first.';
    return 'Could not check wallet payment. Please try again.';
};

export default function useTomanWalletCheckout(token, userId, locale, onPaid) {
    const [restoreAttempt, setRestoreAttempt] = useState(0);
    const scope = useMemo(() => ({
        token, key: userId == null ? null : `toman-wallet-pending-v1:${userId}`,
        record: null, working: false, restored: false, disposed: false, lastReconcileAt: 0,
    }), [token, userId, restoreAttempt]);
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
        const outcome = walletPaymentOutcome(payment, record);
        if (outcome === 'paid' || outcome === 'failed') {
            if (!await save(null)) return null;
            publish({ message: outcome === 'paid' ? '' : 'The payment encountered an error.' });
            if (outcome === 'paid') paidRef.current?.(payment);
            return null;
        }
        const updated = { ...record, order_id: payment.order_id };
        if (!await save(updated)) return null;
        publish({ message: pendingKey });
        return payment;
    }, [active, publish, save]);

    const loadPayment = useCallback(async (record, reconcile) => {
        const payment = record.order_id
            ? await getWalletPayment(scope.token, record.order_id)
            : await createWalletPayment(scope.token, { amount_toman: record.amount_toman, request_key: record.request_key, locale: record.locale });
        const pending = await apply(payment, record);
        if (!active() || !pending || !reconcile || !['pending', 'verified', 'initiated'].includes(pending.status)) return pending;
        const refreshed = await refreshWalletPayment(scope.token, pending.order_id);
        return apply(refreshed, scope.record);
    }, [active, apply, scope]);

    const check = useCallback(async (reconcile = false) => {
        if (!active() || !scope.restored || scope.working || !scope.record || !scope.token) return;
        scope.working = true;
        if (reconcile) scope.lastReconcileAt = Date.now();
        try {
            await loadPayment(scope.record, reconcile);
        } catch (error) {
            publish({ message: errorKey(error) });
        } finally {
            scope.working = false;
        }
    }, [active, loadPayment, publish, scope]);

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
                    if (!isOrderId(stored.request_key) || !validTomanAmount(stored.amount_toman)
                        || (stored.order_id && !isOrderId(stored.order_id))) {
                        throw new Error('Invalid saved payment');
                    }
                    scope.record = { ...stored, amount_toman: Number(stored.amount_toman) };
                }
                scope.restored = true;
                publish({ ready: true, pending: scope.record, message: scope.record ? pendingKey : '' });
                await check(true);
            } catch {
                if (live) publish({ message: 'Could not check wallet payment. Please try again.' });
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
    }, [scope, active, publish, check]);

    const pay = useCallback(async amount => {
        if (!active() || !scope.restored || scope.working || !scope.key || !scope.token) return;
        scope.working = true;
        publish({ loading: true, message: '' });
        try {
            const existing = scope.record;
            if (!existing) {
                if (!validTomanAmount(amount)) return;
                const record = { request_key: makeWalletRequestKey(), amount_toman: Number(amount), locale: ['fa','en','ar','ckb','tr'].includes(locale) ? locale : 'fa' };
                if (!await save(record)) return;
            }
            const result = await loadPayment(scope.record, Boolean(existing?.order_id));
            if (!result || !active()) return;
            if (result.status === 'pending' && isTomanGatewayUrl(result.gateway_url)) {
                await Linking.openURL(result.gateway_url);
            } else {
                publish({ message: pendingKey });
            }
        } catch (error) {
            publish({ message: errorKey(error) });
        } finally {
            scope.working = false;
            publish({ loading: false });
        }
    }, [active, loadPayment, locale, publish, save, scope]);

    const visibleState = state.scope === scope ? state : { ready: false, loading: false, pending: null, message: '' };
    return { ...visibleState, pay, check, retryRestore: () => setRestoreAttempt(value => value + 1) };
}
