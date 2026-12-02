import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useOfflineDownloadState } from '../hooks/useOfflineDownloads';

export default function OfflineDownloadControl({ downloadKey, downloaded, onPress, onCancel, disabled, color, size = 22, style }) {
    const { t } = useTranslation();
    const state = useOfflineDownloadState(downloadKey);
    const busy = state.status === 'downloading';
    const complete = !busy && !!downloaded;
    const failed = !complete && state.status === 'error';
    const label = busy ? `${t('Downloading')} ${state.percent}%` : complete ? t('Downloaded') : failed ? t('Download failed') : t('Download');
    return (
        <TouchableOpacity
            style={[{ minWidth: 30, alignItems: 'center', justifyContent: 'center' }, style]}
            disabled={disabled || complete || (busy && !onCancel)}
            onPress={busy ? onCancel : onPress}
            accessibilityRole="button"
            accessibilityLabel={busy && onCancel ? `${label} · ${t('Cancel download')}` : label}
        >
            {busy ? (
                <Text numberOfLines={1} style={{ color, fontSize: 11, fontFamily: 'VazirThin', textAlign: 'center' }}>{state.percent}%</Text>
            ) : (
                <Ionicons name={complete ? 'checkmark-circle' : failed ? 'refresh-outline' : 'download-outline'} size={size} color={color} />
            )}
        </TouchableOpacity>
    );
}
