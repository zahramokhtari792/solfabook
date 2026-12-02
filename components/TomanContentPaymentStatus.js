import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../helpers/Common';
import { useNewStyles } from '../styles/NewStyles';
import Button from './Button';

export default function TomanContentPaymentStatus({ checkout }) {
    const { t, i18n } = useTranslation();
    const NewStyles = useNewStyles(i18n.resolvedLanguage ?? i18n.language ?? 'en');
    if (!checkout.message && !checkout.pending) return null;
    return <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
        {!!checkout.message && <Text accessibilityLiveRegion="polite" style={[NewStyles.text10, { textAlign: 'center' }]}>{t(checkout.message)}</Text>}
        {!!checkout.pending && <Text style={[NewStyles.text10, { textAlign: 'center' }]}>{formatPrice(checkout.pending.amount_toman)} {t('currency unit')}</Text>}
        {!!checkout.pending && checkout.message !== 'Content payment requires support review.' &&
            <Button title={t('Continue content payment')} loading={checkout.loading} onPress={() => checkout.pay()} />}
        {!checkout.ready && !!checkout.message && <Button title={t('Try again')} onPress={checkout.retryRestore} />}
    </View>;
}
