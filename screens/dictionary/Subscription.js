import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { SafeAreaView } from 'react-native-safe-area-context'
import makeStyles, { useNewStyles } from '../../styles/NewStyles'
import axios from 'axios'
import { uri } from '../../services/URL'
import { formatPrice, handleError, showToastOrAlert } from '../../helpers/Common'
import { useDispatch, useSelector } from 'react-redux'
import { fetchUser } from '../../slices/userSlice'
import SubscriptionItem from '../../components/SubscriptionItem'
import { useTranslation } from 'react-i18next'
import BlankScreen from '../../components/BlankScreen'
import { themeColor0, themeColor1 } from '../../theme/Color'
import { useLoginModal } from '../../context/LoginProvider'
import PaymentModal from '../../components/PaymentModal'
import Loader from '../../components/Loader'
import { useCryptoCheckout } from '../../hooks/useCryptoCheckout'
import useTomanCheckout from '../../hooks/useTomanCheckout';
import { validSubscriptionPurchase } from '../../services/tomanPayments';
import Button from '../../components/Button';
import RewardedAdPanel from '../../components/RewardedAdPanel';
import { useFocusEffect } from '@react-navigation/native'


const Subscription = ({ navigation }) => {
    const token = useSelector(state => state?.auth?.token);
    const user = useSelector(state => state?.user?.data);
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [subscriptionId, setSubscriptionId] = useState();
    const [paymentModal, setPaymentModal] = useState(false);
    const { showModal } = useLoginModal();
    const { payWithCrypto } = useCryptoCheckout(token, () => {
        setPaymentModal(false);
        dispatch(fetchUser(token));
        navigation.goBack();
    });

    const { t } = useTranslation()
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const dispatch = useDispatch()
    const selectedPlan = data.find(item => String(item.id) === String(subscriptionId));
    const purchase = { subscription_id: selectedPlan?.id, amount_toman: selectedPlan?.discounted_price ?? selectedPlan?.price };
    const canPayToman = validSubscriptionPurchase(purchase);
    const checkout = useTomanCheckout('subscription', token, user?.id, lang, () => {
        setPaymentModal(false);
        dispatch(fetchUser(token));
        showToastOrAlert(t('Subscription successfully purchased and activated.'));
        if (navigation.isFocused() && navigation.canGoBack()) navigation.goBack();
    });

    const pendingPlan = checkout.pending ? data.find(item => Number(item.id) === checkout.pending.subscription_id) : null;
    const requiresReview = checkout.message === 'Subscription payment requires support review.';

    const fetchData = async () => {
        try {
            const response = await axios.get(`${uri}/fetchSubscription`, { headers: { 'Accept-Language': lang } })
            setData(response?.data);

        } catch (error) {
            handleError(error)
        } finally {
            setRefreshing(false);
            setLoading(false);
        }
    };

    const subscriptionPayment = async () => {
        if (checkout.loading || !checkout.ready) return;
        setPaymentModal(false);
        await checkout.pay(purchase);
    };

    const subscriptionWalletPayment = () => {
        setPaymentModal(false)
        setLoading(true)
        axios.post(`${uri}/subscription_buy_wallet`, {
            subscriptionId: subscriptionId,
            amount_toman: Number(purchase.amount_toman),
        }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${token}` } })
            .then((res) => {
                showToastOrAlert(t(`${res?.data?.message}`))
                navigation.goBack()
            }).catch((error) => {
                handleError(error)
            })
            .finally(() => {
                setLoading(false)
                dispatch(fetchUser(token))
            })
    }
    useFocusEffect(useCallback(() => {
        if (token) {

            dispatch(fetchUser(token))
        }
    }, [token]))

    useEffect(() => {
        fetchData();

    }, [refreshing]);


    if (loading) {
        return (
            <Loader />
        )
    }
    return (
        <SafeAreaView style={NewStyles.container} edges={{top:"off", bottom:"additive"}}>
            <FlatList
                contentContainerStyle={[styles.contentContainerStyle, NewStyles.center, { gap: 10, paddingVertical: 10 }]}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl colors={[themeColor0.bgColor(1)]} progressBackgroundColor={themeColor1.bgColor(1)} refreshing={refreshing} onRefresh={() => { setRefreshing(true) }} />}
                ListHeaderComponent={<View>
                    <RewardedAdPanel onRewardGranted={() => token && dispatch(fetchUser(token))} />
                    {!!checkout.message && <Text style={[NewStyles.text10, { textAlign: 'center', paddingHorizontal: 16 }]} accessibilityLiveRegion="polite">{t(checkout.message)}</Text>}
                    {!!checkout.pending && <Text style={[NewStyles.text10, { textAlign: 'center', paddingHorizontal: 16 }]}>{pendingPlan?.title ? `${pendingPlan.title} — ` : ''}{formatPrice(checkout.pending.amount_toman)} {t('currency unit')}</Text>}
                    {!!checkout.pending && !requiresReview && <Button title={t('Continue subscription payment')} loading={checkout.loading} onPress={() => checkout.pay()} />}
                    {!checkout.ready && !!checkout.message && <Button title={t('Try again')} onPress={checkout.retryRestore} />}
                </View>}
                ListEmptyComponent={<BlankScreen />}
                data={data}


                keyExtractor={(item) => item?.id?.toString()}
                renderItem={({ item, index }) => (
                    <SubscriptionItem item={item} onPress={() => {
                        if (user && token) {
                            if (checkout.pending) { showToastOrAlert(t(requiresReview ? 'Subscription payment requires support review.' : 'Subscription payment is awaiting confirmation.')); return; }
                            if (!checkout.ready || checkout.loading) return;
                            if (user?.active_subscription == 1) {

                                showToastOrAlert(t('You have an active subscription and cannot purchase a new one.'))
                            } else {
                                setSubscriptionId(item?.id)
                                setPaymentModal(true);
                                // subscriptionPayment(item?.id)
                            }
                        } else {
                            showModal()
                        }
                    }} />
                )}
            />
            <View>
                <PaymentModal
                    modal={paymentModal}
                    setModal={setPaymentModal}
                    wallet={canPayToman ? subscriptionWalletPayment : undefined}
                    payment={canPayToman ? subscriptionPayment : undefined}
                    crypto={() => {
                        setPaymentModal(false);
                        payWithCrypto({ subscription_id: subscriptionId });
                    }}
                />
            </View>
        </SafeAreaView>
    )
}

export default Subscription

const styles = StyleSheet.create({})