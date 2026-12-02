import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Button from './Button';
import { useAppTheme } from '../context/ThemeProvider';
import { themeColor0 } from '../theme/Color';
import { getCryptoSettings } from '../services/cryptoPayments';

export default function UsdtPurchaseButton({ price, onPress }) {
    const { t } = useTranslation();
    const { colors, themeMode } = useAppTheme();
    const amount = Number(price);
    const hasPrice = Number.isFinite(amount) && amount > 0;
    const [enabled, setEnabled] = useState(false);
    const [loading, setLoading] = useState(false);
    const busy = useRef(false);

    useFocusEffect(useCallback(() => {
        let active = true;
        setEnabled(false);
        if (hasPrice) {
            getCryptoSettings()
                .then(settings => { if (active) setEnabled(settings?.enabled === true); })
                .catch(() => { if (active) setEnabled(false); });
        }
        return () => { active = false; };
    }, [hasPrice]));

    if (!hasPrice || !enabled) return null;

    const handlePress = async () => {
        if (busy.current) return;
        busy.current = true;
        setLoading(true);
        try {
            await onPress();
        } finally {
            busy.current = false;
            setLoading(false);
        }
    };

    return (
        <Button
            title={t('Buy with USDT') + ' | ' + amount.toFixed(2) + ' USDT'}
            onPress={handlePress}
            loading={loading}
            customStyle={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: themeColor0.bgColor(1),
                marginTop: 0,
                marginBottom: 10,
            }}
            textStyle={{ color: themeMode === 'dark' ? colors.text : themeColor0.bgColor(1) }}
        />
    );
}
