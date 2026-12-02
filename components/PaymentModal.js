import { Modal, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native'
import React, { useEffect, useState } from 'react';
import Button from './Button';
import { themeColor0 } from '../theme/Color';
import { Ionicons } from '@expo/vector-icons';
import { useNewStyles } from '../styles/NewStyles';
import { useSelector } from 'react-redux';
import { formatPrice } from '../helpers/Common';
import { useAppTheme } from '../context/ThemeProvider';
import { useTranslation } from 'react-i18next';
import { getCryptoSettings } from '../services/cryptoPayments';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


const PaymentModal = ({ modal, setModal, payment, wallet, crypto }) => {
    const user = useSelector(state => state.user?.data);
    const { t } = useTranslation()
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';

    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const [cryptoEnabled, setCryptoEnabled] = useState(false);
    const hasCryptoActions = Boolean(crypto);
    useEffect(() => {
        if (!modal || !hasCryptoActions) return;
        let mounted = true;
        getCryptoSettings().then(data => { if (mounted) { setCryptoEnabled(Boolean(data?.enabled)); console.log(data) } })
            .catch(() => { if (mounted) setCryptoEnabled(false); });
        return () => { mounted = false; };
    }, [modal, hasCryptoActions]);
    const insets = useSafeAreaInsets();
    return (
        <Modal animationType='slide' visible={modal} transparent={true} onRequestClose={() => { setModal(false); }}>

            <TouchableWithoutFeedback onPress={() => { setModal(false); }}>
                <View style={{ height: '100%', width: '100%', backgroundColor: 'rgba(0,0,0,0.2)' }}>
                    <View style={[styles.modal, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
                        <Text style={[NewStyles.title, { textAlign: 'center' }]}>
                            {t("Payment")}
                        </Text>
                        <View style={[NewStyles.row, { gap: 10 }]}>
                            <View style={[{ backgroundColor: themeColor0.bgColor(0.3), paddingVertical: 7, paddingHorizontal: 8, borderRadius: 6 }, NewStyles.center]}>
                                <Ionicons name='wallet' color={themeColor0.bgColor(1)} size={25} />
                            </View>
                            <Text style={[NewStyles.title10]}>{t("Wallet Balance")}: {formatPrice(user?.wallet)} {t('currency unit')}</Text>
                        </View>
                        <View style={[NewStyles.rowWrapper, { width: '90%' }]}>

                            {!!wallet && <View style={{ width: payment ? '48%' : '100%', }}>
                                <Button onPress={wallet} title={t("Payment from wallet")} />
                            </View>}

                            {!!payment && <View style={{ width: wallet ? '48%' : '100%', }}>
                                <Button onPress={payment} customStyle={{ borderWidth: 1, borderColor: themeColor0.bgColor(1), backgroundColor: colors.surface, marginVertical: 0 }} textStyle={{ color: colors.primaryText }} title={t("Payment from gateway")} />
                            </View>}

                        </View>
                        {cryptoEnabled && crypto && (
                            <View style={{ width: '90%', gap: 8 }}>
                                <Button onPress={crypto} title={t("Pay directly with crypto")} customStyle={{ backgroundColor: themeColor0.bgColor(1), marginVertical: 0 }} textStyle={{ color: '#FFFFFF' }} />
                            </View>
                        )}
                    </View>
                </View>
            </TouchableWithoutFeedback>
        </Modal>
    )
}

export default PaymentModal

const styles = StyleSheet.create({

    price: {
        marginHorizontal: 5,
        paddingVertical: 5,
        paddingHorizontal: 15,
        alignItems: 'center',
        justifyContent: 'center',
        borderColor: '#544FA2',
        borderWidth: 1,
        borderRadius: 25
    }
    ,

    flatListItem: {
        height: 60,
        paddingHorizontal: 10,
        borderRadius: 20,
        backgroundColor: 'white',
        alignItems: 'center',
        justifyContent: 'center',

        elevation: 2,
        shadowColor: '#000',
        shadowRadius: 5,
        shadowOpacity: 0.3,
        shadowOffset: { x: 2, y: -2 },
        overflow: 'hidden',
    },

    flatListItemContainer: {
        flex: 1,
        backgroundColor: 'red',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        padding: 10,
        // flexWrap: 'nowrap',
    },

    btn1: {
        width: '48%',
        height: 50,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 8,
        borderColor: 'black',
        borderWidth: 1,
    },

    btn2: {
        width: '48%',
        height: 50,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 8,
        backgroundColor: 'black',

        elevation: 2,
        shadowColor: '#000',
        shadowRadius: 5,
        shadowOpacity: 0.3,
        shadowOffset: { x: 2, y: -2 },
        overflow: 'hidden',
    },

    modal: {
        minHeight: 250,
        paddingVertical: 24,
        gap: 14,
        width: '100%',
        backgroundColor: '#fff',
        alignItems: "center",
        justifyContent: 'space-evenly',
        position: 'absolute',
        bottom: 0,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,

        elevation: 10,
        shadowColor: '#000',
        shadowRadius: 5,
        shadowOpacity: 0.3,
        shadowOffset: { x: 0, y: 10 },
        overflow: 'hidden',
    },


})