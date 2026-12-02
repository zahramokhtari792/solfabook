import useTomanCheckout from './useTomanCheckout';

export default function useTomanWalletCheckout(token, userId, locale, onPaid) {
    return useTomanCheckout('wallet', token, userId, locale, onPaid);
}
