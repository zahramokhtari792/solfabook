import { useCallback, useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { createCryptoPayment, getCryptoPaymentStatus } from '../services/cryptoPayments';
import { showToastOrAlert } from '../helpers/Common';

/**
 * Paymento owns the checkout screen. Only the backend's verified order status
 * can confirm success. Returning from the browser is never considered payment.
 */
const checkoutErrorKeys = {
    'پرداخت کریپتویی هنوز فعال نشده است.': 'Crypto payment unavailable',
    'شما در حال حاضر اشتراک فعال دارید.': 'You have an active subscription and cannot purchase a new one.',
    'سبد خرید آلبوم خالی است.': 'Your cart is empty.',
    'برای یکی از ترک‌های سبد خرید قیمت تتری تعیین نشده است.': 'Crypto payment price missing',
    'یکی از ترک‌های سبد خرید قبلاً خریداری شده است.': 'Crypto payment already purchased',
    'این فایل فقط از مسیر اشتراک قابل دریافت است.': 'Subscribe to receive the file.',
    'این فایل قبلاً خریداری شده است.': 'Crypto payment already purchased',
    'قیمت تتری این مورد توسط مدیر سایت تعیین نشده است.': 'Crypto payment price missing',
};

const checkoutErrorKey = (error) => {
    const status = error?.response?.status;
    const message = error?.response?.data?.message;
    if (status === 401) return 'Crypto payment login required';
    if (status === 503) return 'Crypto payment unavailable';
    if (typeof message === 'string' && Object.prototype.hasOwnProperty.call(checkoutErrorKeys, message)) {
        return checkoutErrorKeys[message];
    }
    return 'Crypto payment could not start';
};

export const useCryptoCheckout = (token, onPaid) => {
    const { t } = useTranslation();
    const orderRef = useRef(null);
    const paidRef = useRef(onPaid);
    paidRef.current = onPaid;

    const checkPending = useCallback(async () => {
        const orderId = orderRef.current;
        if (!orderId || !token) return;
        try {
            const status = await getCryptoPaymentStatus(token, orderId);
            if (status?.status === 'paid' && status?.fulfilled === true) {
                orderRef.current = null;
                showToastOrAlert(t('Crypto payment confirmed'));
                paidRef.current?.();
            } else if (['expired', 'cancelled', 'rejected', 'failed', 'review'].includes(status?.status)) {
                orderRef.current = null;
                showToastOrAlert(status?.status === 'review'
                    ? t('Crypto payment review')
                    : t('Crypto payment failed'));
            }
        } catch (error) {
            // Network errors must not be treated as canceled/paid payments.
            console.warn('Unable to refresh Paymento status', error?.message);
        }
    }, [token, t]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') checkPending();
        });
        // Also check while the app remains in the foreground on web.
        const timer = setInterval(checkPending, 8000);
        return () => { subscription.remove(); clearInterval(timer); };
    }, [checkPending]);

    const payWithCrypto = useCallback(async (purchase) => {
        if (!token) return;
        try {
            const payload = typeof purchase === 'object' && purchase !== null
                ? purchase
                : { file_id: purchase };
            const payment = await createCryptoPayment(token, payload);
            orderRef.current = payment.order_id;
            await Linking.openURL(payment.gateway_url);
            showToastOrAlert(t('Crypto payment pending'));
        } catch (error) {
            showToastOrAlert(t(checkoutErrorKey(error)));
        }
    }, [token, t]);

    return { payWithCrypto, checkPending };
};
