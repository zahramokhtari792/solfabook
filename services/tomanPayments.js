import axios from 'axios';
import { uri } from './URL';

const authorized = token => ({
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    timeout: 35000,
});

export const createWalletPayment = async (token, payload) =>
    (await axios.post(`${uri}/toman/wallet/payments`, payload, authorized(token))).data;

export const getWalletPayment = async (token, order) =>
    (await axios.get(`${uri}/toman/wallet/payments/${encodeURIComponent(order)}`, authorized(token))).data;

export const refreshWalletPayment = async (token, order) =>
    (await axios.post(`${uri}/toman/wallet/payments/${encodeURIComponent(order)}/refresh`, {}, authorized(token))).data;

// These helpers are deliberately independent of the UI for regression tests.
export const isOrderId = value => typeof value === 'string'
    && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export const isTomanGatewayUrl = value => typeof value === 'string'
    && /^https:\/\/(?:payment\.zarinpal\.com\/pg\/StartPay\/A|sandbox\.zarinpal\.com\/pg\/StartPay\/S)[a-zA-Z0-9]{35}$/.test(value);

export const isTomanCheckoutUrl = value => typeof value === 'string'
    && /^https:\/\/solfa-book\.com\/payments\/toman\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\?expires=\d+&signature=[0-9a-f]{64}$/.test(value);

export const normalizeTomanAmount = value => String(value ?? '')
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[,٬\s]/g, '');

export const validTomanAmount = amount => /^\d+$/.test(String(amount))
    && Number.isSafeInteger(Number(amount)) && Number(amount) >= 10000 && Number(amount) <= 100000000;

export const makeWalletRequestKey = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    // This is a non-secret idempotency identifier, not an authorization token.
    const n = Math.floor(Math.random() * 16);
    return (char === 'x' ? n : (n & 3) | 8).toString(16);
});

export const walletPaymentOutcome = (payment, record) => {
    if (!isOrderId(payment?.order_id) || Number(payment?.amount_toman) !== record.amount_toman
        || (record.order_id && payment.order_id !== record.order_id)) throw new Error('Invalid wallet payment response');
    if (payment.status === 'fulfilled' && payment.fulfilled === true) return 'paid';
    if (['failed', 'reversed', 'request_failed', 'request_unknown'].includes(payment.status)) return 'failed';
    return 'pending';
};


export const createSubscriptionPayment = async (token, payload) =>
    (await axios.post(`${uri}/toman/subscription/payments`, payload, authorized(token))).data;
export const getSubscriptionPayment = async (token, order) =>
    (await axios.get(`${uri}/toman/subscription/payments/${encodeURIComponent(order)}`, authorized(token))).data;
export const refreshSubscriptionPayment = async (token, order) =>
    (await axios.post(`${uri}/toman/subscription/payments/${encodeURIComponent(order)}/refresh`, {}, authorized(token))).data;

export const validSubscriptionPurchase = value => Number.isSafeInteger(Number(value?.subscription_id))
    && Number(value.subscription_id) > 0 && Number.isSafeInteger(Number(value?.amount_toman))
    && Number(value.amount_toman) > 0 && Number(value.amount_toman) <= 100000000;

export const subscriptionPaymentOutcome = (payment, record) => {
    if (!validSubscriptionPurchase(payment) || Number(payment.subscription_id) !== record.subscription_id) {
        throw new Error('Invalid subscription payment response');
    }
    const outcome = walletPaymentOutcome(payment, record);
    return payment.status === 'review' ? 'review' : outcome;
};


export const createContentPayment = async (token, payload) =>
    (await axios.post(`${uri}/toman/content/payments`, payload, authorized(token))).data;
export const getContentPayment = async (token, order) =>
    (await axios.get(`${uri}/toman/content/payments/${encodeURIComponent(order)}`, authorized(token))).data;
export const refreshContentPayment = async (token, order) =>
    (await axios.post(`${uri}/toman/content/payments/${encodeURIComponent(order)}/refresh`, {}, authorized(token))).data;

const validId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const validAmount = value => validId(value) && Number(value) <= 100000000;
export const sortedTrackIds = ids => Array.isArray(ids) ? ids.map(Number).sort((a,b) => a-b) : [];
export const validContentPurchase = value => validAmount(value?.amount_toman) && (
    value?.purpose === 'file_purchase' ? validId(value.file_id) :
    value?.purpose === 'album_cart' && Array.isArray(value.track_ids) && value.track_ids.length > 0
        && value.track_ids.length <= 200 && value.track_ids.every(validId)
        && new Set(value.track_ids.map(Number)).size === value.track_ids.length
);

export const contentPaymentOutcome = (payment, record) => {
    if (!validContentPurchase(payment) || payment.purpose !== record.purpose ||
        (record.purpose === 'file_purchase' ? Number(payment.file_id) !== record.file_id :
            JSON.stringify(sortedTrackIds(payment.track_ids)) !== JSON.stringify(sortedTrackIds(record.track_ids)))) {
        throw new Error('Invalid content payment response');
    }
    const result = walletPaymentOutcome(payment, record);
    return payment.status === 'review' ? 'review' : result;
};
